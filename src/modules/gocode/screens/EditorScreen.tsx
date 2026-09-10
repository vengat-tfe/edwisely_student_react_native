// Editor — write code + Run (submission_type 1) / Submit (2) against the judge.
// Also serves read-only "My code" (a past submission's source). The
// language_id/compiler_id trap (both = se_language_id) is encoded in buildBody.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Loader,
  SymbolBar,
  Touchable,
  type CaretDirection,
  type CodeMirrorEditorHandle,
} from '@core/components';
import { showConfirm, showToast } from '@core/utils';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { BottomSheet } from '../BottomSheet';
import { DescriptionDrawer, openDescription } from '../DescriptionDrawer';
import { Chip, Diff, Eyebrow, SearchBox } from '../components';
import { DarkCodeEditor } from '../DarkCode';
import { EditorResultPane, type ResultSubTab } from '../EditorResult';
import { Icon } from '../Icons';
import { SUBMISSION_TYPE, highlightLanguage, langMeta } from '../constants';
import { useQuestionDetails, useSubmissionHistory, useSubmitQuestion } from '../hooks/useGoCode';
import { markEditorStarted, selectGoCodeState, setDraft, setLanguage } from '../store/slice';
import { FONTS, ST, T, TONE } from '../theme';
import type { GoCodeLanguage, GoCodeStackParamList, RunResult } from '../types';
import {
  buildSubmitBody,
  normalizeSmartPunctuation,
  runVerdict,
  starterCode,
  stripEmoji,
} from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'Editor'>;
/** GC_035 — the editor's two top tabs, mirroring the coding-assessment test screen. */
type EditorTab = 'code' | 'result';

// GC_042 — this module's palette for the shared symbol strip (@core/components takes its
// colours as tokens, so the prototype's exact values stay here).
const SYMBOL_COLORS = {
  surface: T.surface,
  surfaceAlt: T.surfaceAlt,
  line: T.line,
  ink: T.ink,
  muted: T.muted,
};
// GC_015 — the API sends the literal string "None" where there is no source; treat that (and
// blank) as empty rather than showing the word "None". This is for a PAST SUBMISSION's source
// in read-only "My code" only — an editor template goes through `starterCode`, which adds the
// per-language stub fallback this has no business doing.
const cleanSource = (s: string | null | undefined): string =>
  s && s.trim().toLowerCase() !== 'none' ? s : '';

export const EditorScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const dispatch = useAppDispatch();
  const readOnly = Boolean(params.readOnly);

  const details = useQuestionDetails(params.categoryLevelId, params.questionId);
  const draftsByLanguage = useAppSelector(selectGoCodeState).draftByQuestion[params.questionId];
  const selectedSe = useAppSelector(selectGoCodeState).languageByQuestion[params.questionId];
  const startedAt = useAppSelector(selectGoCodeState).editorStartedAt[params.questionId];
  const submit = useSubmitQuestion(params.categoryLevelId, params.questionId);
  // GC_045 — fetched HERE, on reaching the editor, not inside the Result tab: the source it
  // restores has to be in hand before the first paint, and the Submissions list would otherwise
  // only start loading when the student opened that tab. Same TanStack key either way, so the
  // Result pane reuses this cache rather than issuing a second request.
  const history = useSubmissionHistory(params.categoryLevelId, params.questionId);
  const historyItems = history.data;

  // GC_043 — the caret lives INSIDE the editor now. CodeMirror owns the document and the
  // selection together, so the transient-controlled-selection dance the old RN editor needed
  // (applySel / selRef, and the iOS phantom-{0,0} wrap glitch behind it) is gone: the symbol bar
  // asks the editor to splice or to move, through this handle.
  const editorRef = useRef<CodeMirrorEditorHandle | null>(null);
  // GC_037 — the live text, buffered OUTSIDE React so typing never re-renders this screen.
  // Seeded from the draft and re-seeded whenever the draft changes for a reason other than
  // typing (template, language switch, Reset, toolbar insert).
  const liveCodeRef = useRef('');
  // Holds the current `flush` so the unmount effect can call it without re-subscribing.
  const flushRef = useRef<() => string>(() => '');
  // GC_049 — the last draft value adopted into `liveCodeRef`; see the adoption site below.
  const adoptedRef = useRef<string | null>(null);
  // GC_037 — typing never writes to Redux, so the draft is committed when the screen goes
  // away: leaving the editor and coming back must show what was typed.
  useEffect(() => () => void flushRef.current(), []);
  const [pending, setPending] = useState<'run' | 'submit' | 'custom' | null>(null);
  const [showLang, setShowLang] = useState(false);
  const [showDesc, setShowDesc] = useState(false);
  const [langQuery, setLangQuery] = useState('');
  // GC_035 — Code / Result tabs. Run switches to Result and the output lands there
  // (previously it pushed the separate RunOutput screen).
  const [tab, setTab] = useState<EditorTab>('code');
  const [subTab, setSubTab] = useState<ResultSubTab>('result');
  // Run results are held HERE, not read back from the slice, because a sample run and a
  // custom-input run are both submission_type 1 and would overwrite each other in the
  // slice's single per-question slot — the Test Result and Custom sub-tabs must keep
  // showing their own output.
  const [sampleRun, setSampleRun] = useState<RunResult | null>(null);
  const [customRun, setCustomRun] = useState<{ input: string; result: RunResult } | null>(null);
  const [customInput, setCustomInput] = useState('');
  // GC_051 — the code+input the last custom run consumed. STATE, not a ref: the button's
  // disabled prop is rendered from it. Cleared on the first keystroke that changes the code
  // (see onChangeCode) — that is one re-render when editing resumes, not one per keystroke.
  const [lastCustomRun, setLastCustomRun] = useState<{ input: string; code: string } | null>(null);
  // GC_016 — measured keyboard height, tracked on BOTH platforms: iOS overlays the keyboard,
  // and on Android (edge-to-edge, SDK 53) the window no longer resizes for it, so
  // `adjustResize` is a no-op. Everything above the keyboard — editor, symbol bar AND the
  // Run/Submit bar — is lifted by it.
  const [kb, setKb] = useState(0);
  // ISS_016 — whether the editor is empty, tracked as STATE off the LIVE buffer (see
  // onChangeCode + the adoption block). Previously derived from the draft, which trails typing
  // until a flush (GC_037) — so clearing the editor left Run/Submit/Custom enabled until a tab
  // switch forced a flush. Updated only on the empty↔non-empty flip, so typing still doesn't
  // re-render per keystroke. Starts true (nothing seeded yet).
  const [isEmpty, setIsEmpty] = useState(true);
  // Tracks which question we last seeded, so a NEW question always re-seeds even
  // if this screen instance is reused (#21 — previous challenge code persisting).
  const seededFor = useRef<number | null>(null);

  useEffect(() => {
    // iOS fires Will* in step with its animation; Android only fires Did* reliably.
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    // easeInEaseOut so the bar/editor slide with the keyboard instead of snapping
    // (matches CodingAssessmentTestScreen's keyboard handling).
    const show = Keyboard.addListener(showEvt, (e) => {
      LayoutAnimation.easeInEaseOut();
      setKb(e.endCoordinates?.height ?? 0);
    });
    const hide = Keyboard.addListener(hideEvt, () => {
      LayoutAnimation.easeInEaseOut();
      setKb(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // GC_023 — while a Run/Submit is in flight, LOCK the whole screen so a stray tap or
  // swipe can't leave (and silently log) a submission mid-process. `busy` gates the back
  // gesture + every control below. We block both the native edge-swipe (gestureEnabled)
  // and any programmatic/hardware back (beforeRemove) until the request settles.
  const busy = pending !== null;
  useEffect(() => {
    // GC_015 — the iOS swipe-back gesture is disabled app-wide; keep it off here too.
    // (`busy` still blocks hardware/programmatic back via the beforeRemove effect below.)
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);
  useEffect(() => {
    return navigation.addListener('beforeRemove', (e) => {
      // Only intercept user-initiated back (Android hardware / gesture); our own
      // programmatic reset on submit success is a RESET, so it passes through.
      if (e.data.action.type !== 'GO_BACK' && e.data.action.type !== 'POP') return;
      // GC_023 — block back entirely while a run/submit is in flight.
      if (busy) {
        e.preventDefault();
        return;
      }
      // ISS_011 — the Result tab is a sub-view of the editor, not a separate screen, so a
      // back from it returns to the Code tab instead of leaving the editor (the top-bar
      // arrow does the same via handleBack). Flush first so nothing typed is lost.
      if (tab === 'result') {
        e.preventDefault();
        flushRef.current();
        setTab('code');
      }
    });
  }, [navigation, busy, tab]);

  const d = details.data;
  // GC_015 — default to the language of the last submission (its id is an se_language_id),
  // falling back to the first enabled language. Once the student picks one, that wins.
  const preferredSe =
    selectedSe ?? d?.last_submitted_language_id ?? d?.languages[0]?.se_language_id;
  const language: GoCodeLanguage | undefined =
    d?.languages.find((l) => l.se_language_id === preferredSe) ?? d?.languages[0];
  // GC_015 — read-only "My code" shows the file/language of the SUBMISSION (its compiler_id
  // is an se_language_id), not the current editor language, so a Java submission no longer
  // reads as `solution.c`. Falls back to the editor language when not viewing a submission.
  const viewLanguage =
    readOnly && params.sourceCompilerId != null
      ? d?.languages.find((l) => l.se_language_id === params.sourceCompilerId)
      : undefined;
  const fileLanguage = viewLanguage ?? language;
  // GC_039 — the draft of the language CURRENTLY selected. Every other language's work stays
  // in the store untouched, so switching back restores it.
  const seLanguageId = language?.se_language_id;
  const draft = seLanguageId != null ? draftsByLanguage?.[seLanguageId] : undefined;

  /**
   * GC_045 — what a language should OPEN on, from the student's own submission history:
   * their newest real Submit in that language, or failing that their newest run. Reopening a
   * question to find your accepted solution replaced by a blank stub is what this fixes.
   *
   * Sorted explicitly rather than trusting the response order, and a Submit outranks a run
   * however recent the run is — a scratch run must not bury the work that was submitted.
   * Returns undefined when that language has nothing, which is what leaves the template in place.
   */
  const submittedSourceFor = useCallback(
    (seId: number): string | undefined => {
      const rows = (historyItems ?? [])
        .filter((h) => h.compiler_id === seId && (h.source ?? '').trim().length > 0)
        .sort((a, b) => b.submission_timestamp.localeCompare(a.submission_timestamp));
      const submit = rows.find((h) => h.submission_type === SUBMISSION_TYPE.Submit);
      return (submit ?? rows[0])?.source;
    },
    [historyItems],
  );

  // ── Restore the last submission once history ARRIVES (GC_045) ─────────────────────────────
  // The seed effect below runs the moment details load, which is BEFORE
  // getQuestionSubmissionHistory answers — so on a cold open it seeds the template, and its
  // own `draft === undefined` guard then stops it ever revisiting the decision. That is why
  // reopening a question still showed the stub even though the student had submitted.
  //
  // So the restore is retried here when the history lands. It NEVER clobbers work: it acts only
  // while both the draft and the live buffer are still the untouched template (typing lives in
  // `liveCodeRef` and does not reach Redux until a flush, so checking the draft alone would
  // overwrite anything typed in the second before history arrived). Once per question+language,
  // so a deliberate Reset is never undone.
  const restoredFromHistory = useRef(new Set<string>());
  useEffect(() => {
    if (readOnly || !d || seLanguageId == null || historyItems === undefined) return;
    const key = `${params.questionId}-${seLanguageId}`;
    if (restoredFromHistory.current.has(key)) return;
    const submitted = submittedSourceFor(seLanguageId);
    if (!submitted) return;
    restoredFromHistory.current.add(key);
    const template = starterCode(language);
    const live = liveCodeRef.current;
    const untouched =
      (draft === undefined || draft === template) && (live === '' || live === template);
    if (!untouched) return;
    liveCodeRef.current = submitted;
    dispatch(setDraft({ questionId: params.questionId, seLanguageId, source: submitted }));
  }, [
    readOnly,
    d,
    draft,
    dispatch,
    historyItems,
    language,
    params.questionId,
    seLanguageId,
    submittedSourceFor,
  ]);

  // Seed the editor draft + start timer once details load, and again for any language opened
  // for the FIRST time (editable mode only).
  useEffect(() => {
    if (readOnly || !d || seLanguageId == null) return;
    const firstMount = seededFor.current !== params.questionId;
    seededFor.current = params.questionId;
    if (firstMount) dispatch(markEditorStarted({ questionId: params.questionId, at: Date.now() }));
    // GC_036/GC_045 — an editor opens on, in order: the student's own last submission in this
    // language, else the language's PREDEFINED TEMPLATE (`starterCode` prefers the question's
    // own `boiler_plate` and falls back to the module stub when it is "None"), so it is never
    // a blank file.
    //
    // GC_039 — `draft === undefined` now means "this LANGUAGE has never been opened", which is
    // what seeds a freshly-picked language with its own template. A language that already has
    // a draft keeps it, so switching away and back is lossless. `params.fresh` (Start coding /
    // Try again) still re-seeds, but only the language being shown.
    if (draft === undefined || (firstMount && params.fresh)) {
      dispatch(
        setDraft({
          questionId: params.questionId,
          seLanguageId,
          source: submittedSourceFor(seLanguageId) ?? starterCode(language),
        }),
      );
    }
  }, [
    readOnly,
    d,
    draft,
    dispatch,
    params.questionId,
    params.fresh,
    language,
    seLanguageId,
    submittedSourceFor,
  ]);

  if (details.isLoading || !d) {
    return (
      <View style={styles.fill}>
        <Loader color={TONE.solid} />
      </View>
    );
  }

  const code = readOnly ? cleanSource(params.source ?? d.last_submitted_source) : (draft ?? '');
  // GC_037 — the editor holds the live text, so the draft trails it between flushes; an
  // EXTERNAL change to the draft (template seed, language switch, Reset, restored submission)
  // has to be adopted into `liveCodeRef`, which is what Run/Submit/Reset read.
  //
  // ⚠️ GC_049 — adopt only when `code` ITSELF changes, tracked here. This used to compare
  // `code !== liveCodeRef.current` on every render, which silently DISCARDED everything typed
  // since the last flush: mid-typing those two always differ (typing never reaches Redux), so
  // any unrelated re-render — the keyboard opening, the submission-history query resolving —
  // reset the buffer to the stale draft. The judge then received the starter template no matter
  // what the student had written. The old comment claimed typing never re-renders this screen;
  // that stopped being true once the editor moved into a WebView and this screen gained more
  // state, and the assumption was never re-checked.
  if (!readOnly && code !== adoptedRef.current) {
    adoptedRef.current = code;
    liveCodeRef.current = code;
    // ISS_016 — sync the empty flag whenever the editor is (re)seeded externally (template,
    // language switch, Reset, restored submission). Typing is handled in onChangeCode instead;
    // `code` (the draft) doesn't change on a keystroke, so this branch never fires while typing.
    const seededEmpty = code.trim().length === 0;
    if (seededEmpty !== isEmpty) setIsEmpty(seededEmpty);
  }
  // GC_003/GC_004 — with no code there is nothing to reset, run, or submit; disable those
  // controls so we never hit the "missing required parameters source" server error. `isEmpty`
  // is now state driven by the LIVE buffer (see the useState above), so it disables the instant
  // the editor is cleared — it no longer lags a flush behind (ISS_016).

  // GC_037 — every keystroke lands HERE, not in Redux. The editor owns the live text (its
  // input and its highlighted layer share one state, which is what keeps the caret glued to
  // the glyphs); writing each keystroke to Redux would re-render this screen and the editor
  // underneath it, re-highlighting the whole file twice per character. Redux is written at
  // the points that actually need the text — Run, Submit, Reset, language switch, unmount —
  // via `flush()`. Same pattern as CodingAssessmentTestScreen's `liveCodeRef`.
  const onChangeCode = (raw: string): void => {
    // GC_032 — drop emoji (the compiler stores them as "?"); GC_016 — normalise iOS smart
    // quotes/dashes to ASCII so the code compiles the same as it does on Android. The editor
    // is uncontrolled while typing, so a stripped character can't be pulled back out of it
    // mid-keystroke; `buildSubmitBody` normalises again before anything reaches the judge.
    liveCodeRef.current = normalizeSmartPunctuation(stripEmoji(raw));
    // ISS_016 — reflect emptiness immediately so Run/Submit/Custom/Reset disable the moment the
    // editor is cleared (not only after a tab switch flushes the draft). The functional update
    // returns the SAME value when emptiness hasn't flipped, so React bails out and typing still
    // doesn't re-render per keystroke (GC_037) — only the empty↔non-empty crossing does.
    const empty = liveCodeRef.current.trim().length === 0;
    setIsEmpty((prev) => (prev === empty ? prev : empty));
    // Editing the code makes a re-run meaningful again. Guarded so this fires ONCE, on the
    // first keystroke after a custom run — typing must not re-render this screen (GC_037).
    if (lastCustomRun !== null && lastCustomRun.code !== liveCodeRef.current) {
      setLastCustomRun(null);
    }
  };

  /** Push the editor's live text into Redux, under the language it was written in (GC_039). */
  const flush = (): string => {
    const v = liveCodeRef.current;
    if (v !== draft && seLanguageId != null) {
      dispatch(setDraft({ questionId: params.questionId, seLanguageId, source: v }));
    }
    return v;
  };
  // Keep the freshest flush available to the unmount effect below without re-running it.
  flushRef.current = flush;

  // ISS_011 — top-bar back. On the Result tab it returns to Code (Result is a sub-view of
  // the editor); on the Code tab it leaves the editor as before. Mirrors the beforeRemove
  // handler above, which covers Android hardware/gesture back.
  const handleBack = (): void => {
    if (tab === 'result') {
      flush();
      setTab('code');
      return;
    }
    navigation.goBack();
  };

  /**
   * GC_046 — the ONLY correct way to close this keyboard. `Keyboard.dismiss()` blurs a focused
   * native TextInput; the caret now lives in a contenteditable INSIDE a WebView, which RN cannot
   * reach — so on its own it did nothing and the keyboard stayed up (the symbol bar's chevron
   * appeared dead, and the language picker opened with the keyboard still behind it).
   * `editorRef.blur()` drops focus in the page, which is what actually retracts it.
   *
   * The slide is already smooth: the keyboardWillHide/DidHide listeners above run
   * LayoutAnimation.easeInEaseOut, so the panel and the bars ease down with it.
   */
  const dismissKeyboard = (): void => {
    Keyboard.dismiss();
    editorRef.current?.blur();
  };

  /** Symbol-bar token — spliced at the caret inside the page. */
  const insert = (token: string): void => editorRef.current?.insert(token);

  // GC_024 — the arrow keys move the caret instead of inserting arrow glyphs. The arithmetic
  // (line/column, clamping to the document) is CodeMirror's now, measured against the text it
  // actually holds, so it can no longer disagree with a draft that is a flush behind.
  const moveCaret = (dir: CaretDirection): void => {
    const map = { '←': 'left', '→': 'right', '↑': 'up', '↓': 'down' } as const;
    editorRef.current?.moveCaret(map[dir]);
  };

  // GC_025 — reset the editor (confirm first so a mis-tap can't wipe real work). GC_036 —
  // it restores the language's PREDEFINED TEMPLATE, matching the coding-assessment test
  // screen; blanking it would leave no way back to the stub. Falls back to an empty editor
  // for a question that ships no starter code.
  const resetCode = (): void => {
    const starter = starterCode(language);
    showConfirm({
      title: 'Reset code?',
      message: starter
        ? 'This replaces everything in the editor with the starter template.'
        : 'This clears everything currently in the editor.',
      confirmText: 'Reset',
      cancelText: 'Cancel',
      destructive: true,
      onConfirm: () => {
        liveCodeRef.current = starter;
        // Resets only the CURRENT language — the others keep their own drafts (GC_039).
        if (seLanguageId != null) {
          dispatch(setDraft({ questionId: params.questionId, seLanguageId, source: starter }));
        }
        // Pushed straight into the editor: typing never reaches Redux, so the draft may already
        // equal `starter` and a prop-driven re-seed would not fire.
        editorRef.current?.setValue(starter);
      },
    });
  };

  const timeSpent = (): number =>
    startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;

  // GC_035 — Run executes against the SAMPLE input and the output lands in the Result tab
  // (Test Result), instead of pushing the separate RunOutput screen. Switch tabs up front so
  // the student watches the "Running…" state rather than a frozen editor.
  const run = (): void => {
    // GC_037 — commit the editor's live text before it is read or sent.
    const source = flush();
    if (!source.trim()) {
      showToast('Write some code before running.');
      return;
    }
    setPending('run');
    setTab('result');
    setSubTab('result');
    dismissKeyboard();
    submit.mutate(
      buildSubmitBody({
        submissionType: SUBMISSION_TYPE.Run,
        inputData: d.sample_input ?? '',
        source,
        details: d,
        language,
        categoryLevelId: params.categoryLevelId,
        questionId: params.questionId,
        timeSpent: timeSpent(),
      }),
      {
        onSuccess: (res) => setSampleRun(res as RunResult),
        onSettled: () => setPending(null),
      },
    );
  };

  // Same run endpoint, the student's own `input_data` — the evaluation cases stay hidden.
  const runCustom = (): void => {
    const input = customInput;
    const source = flush();
    if (!source.trim()) {
      showToast('Write some code before running.');
      return;
    }
    setPending('custom');
    setLastCustomRun({ input: input.trim(), code: source });
    dismissKeyboard();
    submit.mutate(
      buildSubmitBody({
        submissionType: SUBMISSION_TYPE.Run,
        inputData: input,
        source,
        details: d,
        language,
        categoryLevelId: params.categoryLevelId,
        questionId: params.questionId,
        timeSpent: timeSpent(),
      }),
      {
        onSuccess: (res) => setCustomRun({ input, result: res as RunResult }),
        onSettled: () => setPending(null),
      },
    );
  };
  const doSubmit = (): void => {
    const source = flush();
    if (!source.trim()) {
      showToast('Write some code before submitting.');
      return;
    }
    setPending('submit');
    dismissKeyboard();
    submit.mutate(
      buildSubmitBody({
        submissionType: SUBMISSION_TYPE.Submit,
        inputData: '',
        source,
        details: d,
        language,
        categoryLevelId: params.categoryLevelId,
        questionId: params.questionId,
        timeSpent: timeSpent(),
      }),
      {
        onSuccess: () =>
          // GC_021/022 — collapse the editor stack: land SubmitSuccess on top of just
          // [Home, TrackDetail] so back from the result (6→2) goes to the track, and
          // "Next problem" (replace) leaves [Home, TrackDetail, ProblemDetail] (3→2).
          navigation.reset({
            index: 2,
            routes: [
              { name: 'GoCodeHome' },
              { name: 'TrackDetail', params: { categoryLevelId: params.categoryLevelId } },
              {
                name: 'SubmitSuccess',
                params: {
                  categoryLevelId: params.categoryLevelId,
                  questionId: params.questionId,
                },
              },
            ],
          }),
        onSettled: () => setPending(null),
      },
    );
  };

  // GC_039 — switching language is now LOSSLESS: each language keeps its own draft, so the
  // work in the language being left is saved and the one being opened comes back exactly as it
  // was (or on its own starter template the first time). That is why there is no longer a
  // destructive "Switching language replaces your current code" confirm — it would be untrue,
  // and it stood between the student and a one-tap switch.
  const switchLanguage = (l: GoCodeLanguage): void => {
    // GC_002 — compare against the language actually SHOWN (preferredSe), not just an
    // explicit pick / languages[0]. Otherwise, when the editor is preselected to the
    // last-submitted language (e.g. Java) and the student taps a different first-listed
    // language (e.g. C), it read as "same language" and did nothing.
    if (l.se_language_id === preferredSe) {
      setShowLang(false);
      return;
    }
    // Save what's in the editor UNDER THE LANGUAGE IT WAS WRITTEN IN before switching away —
    // typing only lives in `liveCodeRef` (GC_037), so without this the outgoing language would
    // keep whatever the draft last held.
    flush();
    // The incoming language's own draft, or its template if it has never been opened. Seeding
    // it here (rather than leaving it to the seed effect) means the editor's `value` prop is
    // already correct on the very next render — no frame showing the previous language's code.
    const next =
      draftsByLanguage?.[l.se_language_id] ??
      submittedSourceFor(l.se_language_id) ??
      starterCode(l);
    liveCodeRef.current = next;
    dispatch(setLanguage({ questionId: params.questionId, seLanguageId: l.se_language_id }));
    dispatch(
      setDraft({ questionId: params.questionId, seLanguageId: l.se_language_id, source: next }),
    );
    // GC_002 — drop the keyboard so it isn't left up over the closing sheet.
    dismissKeyboard();
    setShowLang(false);
  };

  const renderLangOption = (l: GoCodeLanguage): JSX.Element => {
    const lm = langMeta(l.language);
    const on = preferredSe === l.se_language_id;
    return (
      <Touchable
        key={l.question_language_id}
        accessibilityLabel={l.language}
        onPress={() => switchLanguage(l)}
        style={[
          styles.langOpt,
          { borderColor: on ? TONE.solid : T.line, backgroundColor: on ? TONE.soft : T.surface },
        ]}
      >
        <Text style={styles.langOptEmoji}>{lm.emoji}</Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.langOptName}>{l.language}</Text>
        </View>
        {on ? (
          <View style={styles.langCheck}>
            <Icon.check size={12} color="#fff" />
          </View>
        ) : (
          <Icon.chevronRight size={16} color={T.mutedSoft} />
        )}
      </Touchable>
    );
  };

  // Language picker search + Popular/All split (#10). The API returns only the
  // question's enabled languages, so grouping only kicks in when there are many.
  const langNorm = langQuery.trim().toLowerCase();
  const langList = d.languages.filter((l) => l.language.toLowerCase().includes(langNorm));
  const langGrouped = !langNorm && langList.length > 5;
  const multiLang = d.languages.length > 1;

  // #6 — a By-language entry fixes the language; hide the switcher even if the
  // question happens to expose more than one.
  const canSwitch = multiLang && !params.lockLanguage;
  const meta = langMeta(fileLanguage?.language ?? '');
  // How far the keyboard occludes the bottom of the screen. Android (edge-to-edge) reports
  // the keyboard height WITHOUT the bottom system inset, so add it back there. The whole tab
  // panel is shrunk by it, so the Run/Submit bar (the panel's last child) and the editor
  // above it both stay clear of the keyboard.
  const kbLift = kb > 0 ? kb + (Platform.OS === 'android' ? insets.bottom : 0) : 0;
  // GC_035 — a dot on the Result tab once a run has landed: green when the output matched
  // the sample output, amber otherwise.
  const runDot = !readOnly && sampleRun && !busy ? runVerdict(sampleRun, d.sample_output) : null;

  return (
    <View style={styles.fill}>
      {/* GC_038 — the status-bar strip takes the NAVBAR's colour, not the page's: the top inset
          is padding on the header itself (T.surface) rather than on the root (T.bg), which is
          what made the strip read as a slightly different shade. Same approach as this module's
          PageHeader (`paddingTop: 14 + topInset`). */}
      <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
        <Touchable
          accessibilityLabel="Back"
          disabled={busy}
          onPress={handleBack}
          style={[styles.backBtn, busy && styles.controlDisabled]}
        >
          <Icon.chevronLeft size={16} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {readOnly ? 'My code' : d.title}
          </Text>
          <Text style={styles.topSub}>
            {d.difficulty} · {fileLanguage?.language ?? 'Code'}
          </Text>
        </View>
        {readOnly ? (
          <Chip
            bg={params.accepted === false ? ST.dangerSoft : ST.successSoft}
            color={params.accepted === false ? ST.danger : ST.success}
            mono
          >
            {params.accepted === false ? 'Attempted' : 'Accepted'}
          </Chip>
        ) : null}
        {/* GC_014 — open the question description in a side drawer without leaving the editor. */}
        <Touchable
          accessibilityLabel="Show description"
          disabled={busy}
          onPress={() => openDescription(() => setShowDesc(true))}
          style={[styles.descBtn, busy && styles.controlDisabled]}
        >
          <Icon.docs size={15} color={T.muted} />
          <Text style={styles.descBtnText}>Description</Text>
        </Touchable>
      </View>

      {/* GC_035 — Code | Result tabs, transcribed from the coding-assessment test screen's
          tab bar (that screen's third tab, Problem, has no counterpart here: GoCode opens the
          description in a drawer). Read-only "My code" has nothing to run, so no tabs. */}
      {/* GC_046 — tapping the chrome closes the keyboard. Deliberately NOT wrapped around the
          editor: a touch responder over it swallows the drag and the editor stops scrolling
          (GC_044). The tab row and the language row are the chrome the student can actually
          reach while typing; the symbol bar's chevron covers the rest. */}
      {!readOnly ? (
        <TouchableWithoutFeedback onPress={dismissKeyboard} accessible={false}>
          <View style={styles.tabs}>
            {(['code', 'result'] as EditorTab[]).map((k) => {
              const on = tab === k;
              const label = k === 'code' ? 'Code' : 'Result';
              const TabIcon = k === 'code' ? Icon.code : Icon.terminal;
              return (
                <Touchable
                  key={k}
                  accessibilityLabel={label}
                  onPress={() => {
                    // GC_037 — leaving the Code tab UNMOUNTS the editor (one tab renders at a
                    // time), and it re-seeds from the draft when it comes back. Typing only
                    // writes `liveCodeRef`, so without this flush a visit to Result reset the
                    // editor to whatever the draft last held — the reported bug. Same flush the
                    // coding-assessment test screen does on its tab switch.
                    if (tab === 'code') flush();
                    setTab(k);
                  }}
                  style={[styles.tabBtn, on && styles.tabBtnOn]}
                >
                  <TabIcon size={14} color={on ? T.ink : T.muted} />
                  <Text style={[styles.tabTx, on && styles.tabTxOn]}>{label}</Text>
                  {k === 'result' && runDot ? (
                    <View
                      style={[
                        styles.tabDot,
                        { backgroundColor: runDot.matches ? ST.success : ST.warning },
                      ]}
                    />
                  ) : null}
                </Touchable>
              );
            })}
          </View>
        </TouchableWithoutFeedback>
      ) : null}

      {/* Tab content. `paddingBottom: kbLift` is what keeps everything above the keyboard —
          plain RN Keyboard events, NOT keyboard-controller's KeyboardAvoidingView, whose
          useResizeMode() flips windowSoftInputMode globally and corrupts this screen's
          BottomSheet modals (same reasoning as CodingAssessmentTestScreen). */}
      <View style={[styles.tabContent, { paddingBottom: kbLift }]}>
        {tab === 'result' && !readOnly ? (
          <EditorResultPane
            details={d}
            categoryLevelId={params.categoryLevelId}
            questionId={params.questionId}
            subTab={subTab}
            running={pending === 'run' ? 'run' : pending === 'custom' ? 'custom' : null}
            sampleRun={sampleRun}
            customRun={customRun}
            customInput={customInput}
            codeEmpty={isEmpty}
            // Compared against the LIVE buffer: typing never reaches the draft, so a draft
            // comparison would keep the button disabled after the student edited their code.
            customAlreadyRun={
              lastCustomRun !== null &&
              lastCustomRun.input === customInput.trim() &&
              lastCustomRun.code === liveCodeRef.current
            }
            bottomInset={insets.bottom}
            onChangeSubTab={setSubTab}
            onChangeCustomInput={setCustomInput}
            onRunCustom={runCustom}
            onUseExample={() => setCustomInput(d.sample_input ?? '')}
          />
        ) : (
          <>
            <View style={styles.editorArea}>
              {/* GC_007 — a tap on the chrome dismisses the keyboard.
                  GC_044 — this used to wrap the EDITOR too, and that is what made the editor
                  unscrollable: TouchableWithoutFeedback installs a touch responder on the view
                  it wraps, so it claimed the drag before the WebView ever saw it and CodeMirror
                  could not pan. Scoped to the language row, which is all GC_007 needed — and the
                  symbol bar's chevron dismisses the keyboard from over the editor itself. */}
              <TouchableWithoutFeedback onPress={dismissKeyboard} accessible={false}>
                <View style={styles.langRow}>
                  <View style={styles.langLeft}>
                    <Touchable
                      accessibilityLabel="Choose language"
                      disabled={readOnly || !canSwitch || busy}
                      onPress={() => {
                        // GC_002 — drop the keyboard before the picker opens so it isn't left
                        // up behind the sheet / the Switch alert that follows.
                        dismissKeyboard();
                        setLangQuery('');
                        setShowLang(true);
                      }}
                      style={[styles.langPill, busy && styles.controlDisabled]}
                    >
                      <Text style={styles.langEmoji}>{meta.emoji}</Text>
                      {/* GC_015 — language name only, no version; read-only shows the submission's. */}
                      <Text style={styles.langName}>{fileLanguage?.language ?? 'Language'}</Text>
                      {!readOnly && canSwitch ? (
                        <Icon.chevronDown size={12} color={T.mutedSoft} />
                      ) : null}
                    </Touchable>
                    {/* GC_025 — Reset lives in the bottom action bar now (icon-only, left
                          of Run/Submit), matching the coding-assessment test screen. */}
                  </View>
                  <View style={styles.langRight}>
                    {/* GC_033 — only the difficulty chip here; no running timer and no
                          "submitted ago" stamp (the relative time never auto-updated). */}
                    <Diff d={d.difficulty} />
                  </View>
                </View>
              </TouchableWithoutFeedback>

              {/* OUTSIDE the touchable above — the editor owns its own gestures. */}
              <View style={styles.editorWrap}>
                <DarkCodeEditor
                  code={code}
                  // GC_036 — colour the code for the language actually shown (read-only
                  // shows the submission's language, not the editor's).
                  language={highlightLanguage(fileLanguage?.language)}
                  readOnly={readOnly}
                  locked={busy}
                  editorRef={editorRef}
                  onPasteBlocked={() => showToast('Pasting is disabled — type your code')}
                  onChangeCode={onChangeCode}
                />
              </View>
            </View>

            {/* Action bar — the LAST child of the tab panel (not an absolute overlay), so the
                panel's keyboard `paddingBottom` lifts it. Geometry transcribed from the
                coding-assessment test screen (`codeStyles.acts`): icon-only Reset, then an
                equal-width outlined Run and filled Submit. */}
            {!readOnly ? (
              <View
                style={[styles.footer, { paddingBottom: kbLift > 0 ? 10 : insets.bottom + 10 }]}
              >
                {/* GC_025 — Reset clears the editor (moved here from the language row). */}
                <Touchable
                  accessibilityLabel="Reset code"
                  disabled={busy || isEmpty}
                  onPress={resetCode}
                  style={[styles.resetIconBtn, (busy || isEmpty) && styles.controlDisabled]}
                >
                  <Icon.refresh size={15} color={T.muted} />
                </Touchable>
                <Touchable
                  accessibilityLabel="Run"
                  onPress={run}
                  disabled={pending !== null || isEmpty}
                  style={[styles.runBtn, (pending !== null || isEmpty) && styles.btnDim]}
                >
                  <Icon.play size={14} color={T.ink} />
                  <Text style={styles.runText}>{pending === 'run' ? 'Running…' : 'Run'}</Text>
                </Touchable>
                <Touchable
                  accessibilityLabel="Submit"
                  onPress={doSubmit}
                  disabled={pending !== null || isEmpty}
                  style={[styles.submitBtn, (pending !== null || isEmpty) && styles.btnDim]}
                >
                  <Icon.check size={14} color="#fff" />
                  <Text style={styles.submitText}>
                    {pending === 'submit' ? 'Submitting…' : 'Submit'}
                  </Text>
                </Touchable>
              </View>
            ) : null}
            {/* GC_042 — the shared symbol strip (@core/components), directly on top of the
                keyboard and below the action bar, exactly as on the coding-assessment test
                screen. It replaces the always-visible CodeToolbar: same Tab key, the symbols
                grouped into two-tap tiles, and the ← → ↑ ↓ caret keys as their own tile
                (`onMoveCaret`), so nothing this module had is lost. */}
            {!readOnly && kb > 0 ? (
              <SymbolBar
                colors={SYMBOL_COLORS}
                onKey={insert}
                onMoveCaret={moveCaret}
                onHideKeyboard={dismissKeyboard}
              />
            ) : null}
            {readOnly ? (
              // Read-only "My code" — the past submission's result strip (#28).
              <View style={{ paddingBottom: insets.bottom + 16 }}>
                {params.totalTests != null && params.totalTests > 0 ? (
                  <View style={styles.consoleWrap}>
                    <View style={styles.resultCard}>
                      <View style={styles.resultLeft}>
                        {params.accepted !== false ? (
                          <Icon.check size={14} color={ST.success} />
                        ) : (
                          <Icon.x size={13} color={ST.danger} />
                        )}
                        <Text
                          style={[
                            styles.resultLabel,
                            { color: params.accepted !== false ? ST.success : ST.danger },
                          ]}
                        >
                          {params.accepted !== false ? 'ACCEPTED' : 'NOT ACCEPTED'} ·{' '}
                          {params.passedTests ?? 0} / {params.totalTests} TESTS PASSED
                        </Text>
                      </View>
                      <Text style={styles.resultMetrics}>
                        {params.runtimeMs ?? 0}MS · {params.memoryKb ?? 0}KB
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </View>

      <BottomSheet
        visible={showLang}
        title="Choose language"
        subtitle="Search and pick — same problem, your syntax."
        onClose={() => setShowLang(false)}
        bottomInset={insets.bottom}
      >
        <View style={styles.langSearch}>
          <SearchBox value={langQuery} onChange={setLangQuery} placeholder="Search languages…" />
        </View>
        <ScrollView
          // GC_018 — static height (~3 rows) with internal scroll, so the sheet keeps
          // a stable size and the search box + first options stay above the keyboard.
          style={styles.langScroll}
          contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18, gap: 8 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {langList.length === 0 ? (
            <Text style={styles.langEmpty}>No languages match “{langQuery}”.</Text>
          ) : langGrouped ? (
            <>
              <Eyebrow style={styles.langGroupHead}>Popular</Eyebrow>
              {langList.slice(0, 5).map(renderLangOption)}
              <Eyebrow style={styles.langGroupHead}>All languages</Eyebrow>
              {langList.slice(5).map(renderLangOption)}
            </>
          ) : (
            langList.map(renderLangOption)
          )}
        </ScrollView>
      </BottomSheet>

      <DescriptionDrawer visible={showDesc} details={d} onClose={() => setShowDesc(false)} />
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  // GC_023 — dim a control while a run/submit is in flight (it's also `disabled`).
  controlDisabled: { opacity: 0.4 },
  // The Code tab's panel: language row + editor + symbol bar. flex:1 so it fills the space
  // above the action bar, which is the tab panel's last child.
  editorArea: { flex: 1 },
  // GC_035 — Code | Result tabs. Transcribed from CodingAssessmentTestScreen
  // `testStyles.tabs/tabBtn/…`, with TONE.solid for the active underline.
  tabs: {
    flexDirection: 'row',
    backgroundColor: T.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnOn: { backgroundColor: T.surface, borderBottomColor: TONE.solid },
  tabTx: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  tabTxOn: { color: T.ink },
  tabDot: { width: 7, height: 7, borderRadius: 4 },
  // The active tab's panel. `paddingBottom` is set inline to the keyboard's occluded height,
  // so everything inside (including the action bar) stays above the keyboard.
  tabContent: { flex: 1, overflow: 'hidden' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  topSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  descBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
  },
  descBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.muted },
  langLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Icon-only Reset in the action bar — transcribed from the coding-assessment test
  // screen's `codeStyles.iconBtn` (38×42, radius 10, hairline border).
  resetIconBtn: {
    width: 38,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  langEmoji: { fontSize: 15 },
  langName: { fontFamily: FONTS.serif, fontSize: 13.5, color: T.ink },
  langRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  editorWrap: { flex: 1, paddingHorizontal: 14 },
  // GC_016 — screen-coloured strip (not the dark editor / odd tint) so the bar reads as
  // part of the page when it sits directly above the keyboard.
  toolbarWrap: { paddingHorizontal: 14, paddingVertical: 10, backgroundColor: T.bg },
  consoleWrap: { paddingHorizontal: 14, paddingTop: 10 },
  // Action bar geometry copied from the coding-assessment test screen's `codeStyles.acts`
  // (gap 8, 13px horizontal, surface fill + hairline top border) so both screens' bottom
  // bars read identically. `paddingBottom` is inline (safe-area inset, dropped while the
  // keyboard is up because the panel already pads for it).
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingTop: 10,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  // Outlined/neutral Run — was a tinted TONE.soft pill; the reference uses a plain white
  // ghost button with ink text so Submit is the only coloured action.
  runBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  runText: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  // Filled Submit — equal width to Run (the old PrimaryButton was flex 1.4 and 46 tall).
  submitBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: TONE.solid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  submitText: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: '#fff' },
  btnDim: { opacity: 0.6 },
  langOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 11,
    borderRadius: 11,
    borderWidth: 1,
  },
  langOptEmoji: { fontSize: 20, width: 28, textAlign: 'center' },
  langOptName: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  langCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: TONE.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // ISS_005 — keep the search box a fixed size so only the list below it absorbs the shrink.
  langSearch: { paddingHorizontal: 18, paddingBottom: 8, flexShrink: 0 },
  // ISS_005 — the list now SHRINKS to whatever height the sheet has (capped at ~220), instead
  // of a fixed 200. With the keyboard up the sheet shrinks above it; a fixed-height scroller
  // overflowed the sheet's `overflow: hidden` and clipped the lower rows so they could never be
  // scrolled to. `flexShrink: 1` lets the list give up space and scroll all rows internally;
  // the `maxHeight` keeps it compact when the keyboard is down (was GC_018's fixed 200).
  langScroll: { flexShrink: 1, maxHeight: 220 },
  langGroupHead: { marginTop: 8, marginBottom: 2 },
  langEmpty: { fontSize: 13, color: T.muted, paddingVertical: 16, textAlign: 'center' },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  resultLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  resultLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, letterSpacing: 0.4 },
  resultMetrics: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
});
