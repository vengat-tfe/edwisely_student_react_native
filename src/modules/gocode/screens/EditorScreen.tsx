// Editor — write code + Run (submission_type 1) / Submit (2) against the judge.
// Also serves read-only "My code" (a past submission's source). The
// language_id/compiler_id trap (both = se_language_id) is encoded in buildBody.
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import type { LayoutChangeEvent, TextInput } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { showConfirm, showToast } from '@core/utils';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { BottomSheet } from '../BottomSheet';
import { DescriptionDrawer, openDescription } from '../DescriptionDrawer';
import { Chip, Diff, Eyebrow, PrimaryButton, SearchBox } from '../components';
import { CodeToolbar, DarkCodeEditor, type Selection } from '../DarkCode';
import { Icon } from '../Icons';
import { SUBMISSION_TYPE, langMeta } from '../constants';
import { useQuestionDetails, useSubmitQuestion } from '../hooks/useGoCode';
import { markEditorStarted, selectGoCodeState, setDraft, setLanguage } from '../store/slice';
import { FONTS, ST, T, TONE } from '../theme';
import type { GoCodeLanguage, GoCodeStackParamList } from '../types';
import { buildSubmitBody, normalizeSmartPunctuation, stripEmoji } from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'Editor'>;

const PAIRS: Record<string, number> = { '{}': 1, '[]': 1, '()': 1 };
// GC_024 — the ← → ↑ ↓ toolbar keys move the caret; every other key inserts its text.
const ARROW_KEYS = ['←', '→', '↑', '↓'] as const;
// GC_015 — a question with no starter code sends the literal string "None" as its
// boiler_plate; treat that (and blank) as an empty editor rather than seeding "None".
const cleanSource = (s: string | null | undefined): string =>
  s && s.trim().toLowerCase() !== 'none' ? s : '';
const fileExt = (lang: string): string => {
  const map: Record<string, string> = {
    Python: 'py',
    JavaScript: 'js',
    TypeScript: 'ts',
    Java: 'java',
    'C++': 'cpp',
    C: 'c',
    Go: 'go',
    Rust: 'rs',
  };
  return map[lang] ?? 'txt';
};

export const EditorScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const dispatch = useAppDispatch();
  const readOnly = Boolean(params.readOnly);

  const details = useQuestionDetails(params.categoryLevelId, params.questionId);
  const draft = useAppSelector(selectGoCodeState).draftByQuestion[params.questionId];
  const selectedSe = useAppSelector(selectGoCodeState).languageByQuestion[params.questionId];
  const startedAt = useAppSelector(selectGoCodeState).editorStartedAt[params.questionId];
  const submit = useSubmitQuestion(params.categoryLevelId, params.questionId);

  // Caret handling (GC_019): the editor's TextInput selection is CONTROLLED only
  // transiently — when we move the caret programmatically (toolbar token / arrow keys /
  // reset) — and left UNCONTROLLED during normal typing. A permanently-controlled selection
  // on a multiline input makes iOS emit a phantom {0,0} on every value-grow (each soft-wrap)
  // and native-scroll the editor to the top (the wrap glitch). `applySel` is that transient
  // controlled value (undefined most of the time); `selRef` always holds the live caret so
  // insert()/moveCaret() can splice at the right place without a controlled selection.
  const [applySel, setApplySel] = useState<Selection | undefined>(undefined);
  const selRef = useRef<Selection>({ start: 0, end: 0 });
  const onSelectionChange = (s: Selection): void => {
    selRef.current = s;
    // Release programmatic control once the native input reports its own selection.
    setApplySel((cur) => (cur ? undefined : cur));
  };
  const setCaret = (start: number, end = start): void => {
    selRef.current = { start, end };
    setApplySel({ start, end });
  };
  // Bumped when a paste is rejected (#13) to force the controlled editor to
  // restore the previous, un-pasted code even though `draft` didn't change.
  const [, setPasteTick] = useState(0);
  // GC_016 — handle to the native TextInput. On a rejected paste we revert the native text
  // imperatively (setNativeProps) so the pasted content never stays visible on Android
  // (the controlled `value` alone didn't reliably repaint when it was unchanged).
  const inputRef = useRef<TextInput | null>(null);
  const [pending, setPending] = useState<'run' | 'submit' | null>(null);
  const [showLang, setShowLang] = useState(false);
  const [showDesc, setShowDesc] = useState(false);
  const [langQuery, setLangQuery] = useState('');
  // GC_016 — how far to lift the editor + symbol bar so the bar sits flush above the
  // keyboard, WITHOUT dragging the console/Run/Submit bar up with it. We track the
  // keyboard height and lift by it on BOTH platforms: iOS overlays the keyboard, and
  // on Android (edge-to-edge, SDK 53) the window no longer resizes for the keyboard, so
  // `adjustResize` is a no-op and the bar would otherwise stay hidden behind it.
  // `barH` is the measured height of the pinned bottom bar.
  const [kb, setKb] = useState(0);
  const [barH, setBarH] = useState(0);
  // Tracks which question we last seeded, so a NEW question always re-seeds even
  // if this screen instance is reused (#21 — previous challenge code persisting).
  const seededFor = useRef<number | null>(null);
  // The language the student tapped in the picker, awaiting the sheet's close animation
  // before we raise the "Switch language?" confirm (see confirmPendingLanguage).
  const pendingLangRef = useRef<GoCodeLanguage | null>(null);

  useEffect(() => {
    // iOS fires Will* in step with its animation; Android only fires Did* reliably.
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setKb(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(hideEvt, () => setKb(0));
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
    if (!busy) return;
    // Block user-initiated back (Android hardware) while in flight, but let our own
    // programmatic reset on submit success through.
    return navigation.addListener('beforeRemove', (e) => {
      if (e.data.action.type === 'GO_BACK' || e.data.action.type === 'POP') e.preventDefault();
    });
  }, [navigation, busy]);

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

  // Seed the editor draft + start timer once details load (editable mode only).
  useEffect(() => {
    if (readOnly || !d || seededFor.current === params.questionId) return;
    seededFor.current = params.questionId;
    dispatch(markEditorStarted({ questionId: params.questionId, at: Date.now() }));
    // GC_007 — Start coding / Try again (fresh) always open a BLANK editor: clear any
    // persisted draft and seed nothing. A non-fresh mount with no draft also starts blank —
    // boilerplate / "None" / last-submitted code are never preloaded into the editor (the
    // last submission is still viewable via read-only "My code").
    if (params.fresh || draft === undefined) {
      dispatch(setDraft({ questionId: params.questionId, source: '' }));
    }
  }, [readOnly, d, draft, dispatch, params.questionId, params.fresh]);

  if (details.isLoading || !d) {
    return (
      <View style={styles.fill}>
        <Loader color={TONE.solid} />
      </View>
    );
  }

  const code = readOnly ? cleanSource(params.source ?? d.last_submitted_source) : (draft ?? '');
  // GC_003/GC_004 — with no code there is nothing to reset, run, or submit; disable those
  // controls so we never hit the "missing required parameters source" server error.
  const isEmpty = code.trim().length === 0;

  const onChangeCode = (raw: string): void => {
    // GC_032 — drop emoji (compiler stores them as "?"); GC_016 — normalise iOS smart
    // quotes/dashes to ASCII so the code compiles the same as it does on Android.
    const v = normalizeSmartPunctuation(stripEmoji(raw));
    // #13 anti-cheat: block paste. `contextMenuHidden` is unreliable on Android
    // multiline inputs (long-press / the "paste" bubble still fire), so also reject
    // a paste here. A pasted code snippet is multi-line, or a long run of characters
    // inserted at once; real typing arrives a few chars at a time on one line — and
    // Android's IME composing region legitimately reports multi-char deltas per
    // keystroke, so a plain "grew by >1" check wrongly blocks normal typing. Gate on
    // "added a newline" or "added a long run" instead. Toolbar tokens go through
    // `insert()` (setDraft directly), so they're unaffected. Bumping `setPasteTick`
    // forces the controlled TextInput to restore the previous code on a reject.
    const added = v.length - code.length;
    // A paste inserts a whole run AT ONCE (added > 1); real typing commits ONE character per
    // keystroke here because autoComplete/autoCorrect/spellCheck are all off — so there is no
    // Android composing/suggestion region and no iOS smart substitution to report multi-char
    // deltas. Blocking any >1 growth is what catches a SHORT single-line snippet tapped from
    // the keyboard's Clipboard panel (Gboard on Android, the iOS clipboard) — the case the
    // old newline/≥12 heuristic let through. The app CANNOT hide the keyboard's own Clipboard
    // panel (that's the keyboard, not us); this guarantees a tapped entry never lands.
    // Trade-offs: Android glide/SWIPE typing commits a whole word at once and is also blocked
    // (acceptable for a code field — code isn't swipe-typed). A single-CHARACTER clipboard
    // item is indistinguishable from a keystroke by length and is NOT blocked (harmless).
    const isPaste = added > 1;
    if (isPaste) {
      showToast('Pasting is disabled — type your code');
      // GC_016 — immediately revert the native input to the previous code so the pasted
      // text never remains on screen (Android showed it because the unchanged controlled
      // `value` didn't force a repaint). `setPasteTick` stays as a belt-and-braces re-render.
      inputRef.current?.setNativeProps({ text: code });
      setPasteTick((n) => n + 1);
      return;
    }
    dispatch(setDraft({ questionId: params.questionId, source: v }));
    // Emoji was dropped and the cleaned text matches what's already stored, so the
    // controlled value prop won't change — force the native input to restore it.
    if (v !== raw && v === code) setPasteTick((n) => n + 1);
  };

  const insert = (token: string): void => {
    const before = code.slice(0, selRef.current.start);
    const after = code.slice(selRef.current.end);
    const next = before + token + after;
    dispatch(setDraft({ questionId: params.questionId, source: next }));
    const caret = selRef.current.start + (PAIRS[token] ?? token.length);
    setCaret(caret);
  };

  // GC_024 — move the caret with the arrow keys instead of inserting arrow glyphs.
  const moveCaret = (dir: '←' | '→' | '↑' | '↓'): void => {
    const pos = selRef.current.start;
    if (dir === '←') return setCaret(Math.max(0, pos - 1));
    if (dir === '→') return setCaret(Math.min(code.length, pos + 1));
    // Up/down: keep the same column on the adjacent line.
    const lines = code.split('\n');
    let row = 0;
    let acc = 0;
    for (let i = 0; i < lines.length; i++) {
      const len = (lines[i] ?? '').length;
      if (pos <= acc + len) {
        row = i;
        break;
      }
      acc += len + 1;
    }
    const col = pos - acc;
    const target = dir === '↑' ? row - 1 : row + 1;
    if (target < 0 || target >= lines.length) return;
    let start = 0;
    for (let i = 0; i < target; i++) start += (lines[i] ?? '').length + 1;
    const next = start + Math.min(col, (lines[target] ?? '').length);
    setCaret(next);
  };

  // Toolbar key → caret move for arrows, insert for everything else (GC_024).
  const onKey = (k: string): void => {
    if ((ARROW_KEYS as readonly string[]).includes(k)) return moveCaret(k as '←' | '→' | '↑' | '↓');
    insert(k);
  };

  // GC_025 — clear the editor (confirm first so a mis-tap can't wipe real work).
  const resetCode = (): void => {
    showConfirm({
      title: 'Reset code?',
      message: 'This clears everything currently in the editor.',
      confirmText: 'Reset',
      cancelText: 'Cancel',
      destructive: true,
      onConfirm: () => {
        dispatch(setDraft({ questionId: params.questionId, source: '' }));
        setCaret(0);
        setPasteTick((n) => n + 1);
      },
    });
  };

  const timeSpent = (): number =>
    startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;

  const run = (): void => {
    setPending('run');
    submit.mutate(
      buildSubmitBody({
        submissionType: SUBMISSION_TYPE.Run,
        inputData: d.sample_input ?? '',
        source: code,
        details: d,
        language,
        categoryLevelId: params.categoryLevelId,
        questionId: params.questionId,
        timeSpent: timeSpent(),
      }),
      {
        onSuccess: () =>
          navigation.navigate('RunOutput', {
            categoryLevelId: params.categoryLevelId,
            questionId: params.questionId,
          }),
        onSettled: () => setPending(null),
      },
    );
  };
  const doSubmit = (): void => {
    setPending('submit');
    submit.mutate(
      buildSubmitBody({
        submissionType: SUBMISSION_TYPE.Submit,
        inputData: '',
        source: code,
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

  // Switching language reloads that language's starter code (#16); confirm first
  // if the user has unsaved edits so we don't silently discard their work.
  const switchLanguage = (l: GoCodeLanguage): void => {
    // GC_002 — compare against the language actually SHOWN (preferredSe), not just an
    // explicit pick / languages[0]. Otherwise, when the editor is preselected to the
    // last-submitted language (e.g. Java) and the student taps a different first-listed
    // language (e.g. C), it read as "same language" and skipped the Switch alert.
    if (l.se_language_id === preferredSe) {
      setShowLang(false);
      return;
    }
    // Confirm on EVERY language change — switching always replaces the editor with the new
    // language's starter code, so the student should never lose work without a heads-up.
    // Stash the pick and close the sheet; the confirm is raised from the sheet's onClosed
    // (confirmPendingLanguage) so it lands ON TOP of the dismissed native Modal
    // deterministically — no setTimeout race (the old approach missed on slower devices).
    pendingLangRef.current = l;
    setShowLang(false);
  };

  // Raised once the language sheet has fully closed. Acts only on a real language pick
  // (pendingLangRef) — a plain X / backdrop dismiss leaves it null and does nothing.
  const confirmPendingLanguage = (): void => {
    const l = pendingLangRef.current;
    pendingLangRef.current = null;
    if (!l) return;
    // GC_002 — make sure the editor keyboard is down so the "Switch language?" alert
    // isn't shown over an open keyboard (and the background editor can't be typed into).
    Keyboard.dismiss();
    // GC_003 — normalise the literal "None" (and blank) boilerplate to an empty editor here
    // too, so switching to such a language shows a clean editor instead of the text "None".
    const starter = cleanSource(l.boiler_plate);
    const apply = (): void => {
      dispatch(setLanguage({ questionId: params.questionId, seLanguageId: l.se_language_id }));
      dispatch(setDraft({ questionId: params.questionId, source: starter }));
    };
    // The new language may ship no starter code (empty / "None") — say plainly the editor
    // will be cleared instead of promising starter code we won't deliver.
    const hasStarter = starter.length > 0;
    showConfirm({
      title: 'Switch language?',
      message: hasStarter
        ? 'Switching language replaces your current code with the starter code for the new language.'
        : `Switching language clears your current code so you can start fresh in ${l.language}.`,
      confirmText: 'Switch',
      cancelText: 'Cancel',
      destructive: true,
      onConfirm: apply,
    });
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
  // GC_024 — Java's judged class/file is Main, so show Main.java (not solution.java).
  const fileName =
    fileLanguage?.language === 'Java'
      ? 'Main.java'
      : `solution.${fileExt(fileLanguage?.language ?? '')}`;
  // Reserve the bottom bar's height normally; when the keyboard is up, lift by its
  // height so the symbol bar sits flush above it while the bottom bar hides behind it.
  // Android (edge-to-edge) reports the keyboard height WITHOUT the bottom system inset,
  // so the bar landed half-behind the keyboard — add the inset back there.
  const lift = kb > 0 ? kb + (Platform.OS === 'android' ? insets.bottom : 0) : barH;

  return (
    <View style={[styles.fill, { paddingTop: insets.top }]}>
      {/* GC_016 — editor + symbol bar lift above the keyboard (marginBottom = lift), and
          NOTHING else does. GC_007 — a tap on any non-input area dismisses the keyboard. */}
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View style={[styles.editorArea, { marginBottom: lift }]}>
          <View style={styles.topBar}>
            <Touchable
              accessibilityLabel="Back"
              disabled={busy}
              onPress={() => navigation.goBack()}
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

          <View style={styles.langRow}>
            <View style={styles.langLeft}>
              <Touchable
                accessibilityLabel="Choose language"
                disabled={readOnly || !canSwitch || busy}
                onPress={() => {
                  // GC_002 — drop the keyboard before the picker opens so it isn't left
                  // up behind the sheet / the Switch alert that follows.
                  Keyboard.dismiss();
                  setLangQuery('');
                  setShowLang(true);
                }}
                style={[styles.langPill, busy && styles.controlDisabled]}
              >
                <Text style={styles.langEmoji}>{meta.emoji}</Text>
                {/* GC_015 — language name only, no version; read-only shows the submission's. */}
                <Text style={styles.langName}>{fileLanguage?.language ?? 'Language'}</Text>
                {!readOnly && canSwitch ? <Icon.chevronDown size={12} color={T.mutedSoft} /> : null}
              </Touchable>
              {/* GC_025 — Reset clears the editor. */}
              {!readOnly ? (
                <Touchable
                  accessibilityLabel="Reset code"
                  disabled={busy || isEmpty}
                  onPress={resetCode}
                  style={[styles.resetBtn, (busy || isEmpty) && styles.controlDisabled]}
                >
                  <Icon.refresh size={13} color={T.muted} />
                  <Text style={styles.resetText}>Reset</Text>
                </Touchable>
              ) : null}
            </View>
            <View style={styles.langRight}>
              {/* GC_033 — only the difficulty chip here; no running timer and no
                  "submitted ago" stamp (the relative time never auto-updated anyway). */}
              <Diff d={d.difficulty} />
            </View>
          </View>

          <View style={styles.editorWrap}>
            <DarkCodeEditor
              code={code}
              readOnly={readOnly}
              locked={busy}
              fileName={fileName}
              footer={readOnly ? 'READ-ONLY' : 'SAVED'}
              selection={applySel}
              inputRef={inputRef}
              onChangeCode={onChangeCode}
              onSelectionChange={onSelectionChange}
            />
          </View>

          {!readOnly ? (
            <View style={styles.toolbarWrap}>
              <CodeToolbar onKey={onKey} disabled={busy} />
            </View>
          ) : null}
        </View>
      </TouchableWithoutFeedback>

      {/* Pinned bottom bar — console + Run/Submit (or the read-only result). It never
          moves with the keyboard: on iOS the keyboard covers it; on Android it sits just
          above the keyboard (adjustResize). `lift` reserves its height above (GC_016). */}
      <View
        style={styles.bottomBar}
        onLayout={(e: LayoutChangeEvent) => setBarH(e.nativeEvent.layout.height)}
      >
        {!readOnly ? (
          <>
            <View style={styles.consoleWrap}>
              <View style={styles.consoleCard}>
                <View style={styles.consoleLeft}>
                  <Icon.docs size={14} color={T.muted} />
                  <Text style={styles.consoleLabel}>CONSOLE</Text>
                </View>
                <Text style={styles.consoleStatus}>{pending === 'run' ? 'RUNNING…' : 'READY'}</Text>
              </View>
            </View>
            <View style={[styles.footer, { paddingBottom: insets.bottom + 14 }]}>
              <Touchable
                accessibilityLabel="Run"
                onPress={run}
                disabled={pending !== null || isEmpty}
                style={[styles.runBtn, { opacity: pending !== null || isEmpty ? 0.6 : 1 }]}
              >
                <Icon.play size={13} color={TONE.solid} />
                <Text style={styles.runText}>{pending === 'run' ? 'Running…' : 'Run'}</Text>
              </Touchable>
              <PrimaryButton
                label={pending === 'submit' ? 'Submitting…' : 'Submit'}
                leftIcon="check"
                onPress={doSubmit}
                disabled={pending !== null || isEmpty}
                loading={pending === 'submit'}
                height={46}
                style={{ flex: 1.4 }}
              />
            </View>
          </>
        ) : (
          <>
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
            <View style={{ height: insets.bottom + 16 }} />
          </>
        )}
      </View>

      <BottomSheet
        visible={showLang}
        title="Choose language"
        subtitle="Search and pick — same problem, your syntax."
        onClose={() => setShowLang(false)}
        onClosed={confirmPendingLanguage}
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
  // The editor + symbol bar. flex:1 fills above the pinned bottom bar; marginBottom
  // (set inline) reserves the bar's height and, on iOS, lifts clear of the keyboard.
  editorArea: { flex: 1 },
  // Console + Run/Submit, pinned to the bottom of the screen (never rides the keyboard).
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: T.bg },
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
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  resetText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.muted },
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
  consoleCard: {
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
  consoleLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  consoleLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.muted, letterSpacing: 0.5 },
  consoleStatus: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 12 },
  runBtn: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TONE.solid,
    backgroundColor: TONE.soft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  runText: { fontFamily: FONTS.sansBold, fontSize: 14, color: TONE.ink },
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
  langSearch: { paddingHorizontal: 18, paddingBottom: 8 },
  // ~3 language rows visible; the rest scroll internally (GC_018).
  langScroll: { height: 200 },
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
