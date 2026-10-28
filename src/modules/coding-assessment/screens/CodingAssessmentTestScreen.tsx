// The in-app coding test: timed editor, run/submit, problem navigation.
// All mutable test state (codes, results, langs, timer) lives in Redux.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Keyboard,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
// Used only for its imperative dismiss() (resolves after keyboardDidHide) before
// opening a bottom-sheet Modal — NOT its KeyboardAvoidingView, which toggles the
// Activity's windowSoftInputMode globally and corrupted every <Modal> sheet's size
// on this screen once the editor's keyboard had shown at least once.
import { KeyboardController } from 'react-native-keyboard-controller';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { ExamSessionGuard, useExamSession, type LockdownLostReason } from 'react-native-exam-guard';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';

import {
  CodeMirrorEditor,
  EmptyState,
  ExamCallOverlay,
  GuidedAccessExamMarker,
  GuidedAccessGuide,
  Loader,
  Screen,
  SymbolBar,
  Touchable,
  type CodeMirrorEditorHandle,
  type CodeMirrorLanguage,
  type CodeMirrorTheme,
  type ExamCallPhase,
  type FacultyEndedVariant,
} from '@core/components';
import { useTranslation } from '@core/i18n';
import { useRealtimeSubscription } from '@core/realtime';
import { logger, showConfirm, showToast } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import { Icon } from '../components/icons';
import { codingAssessmentKeys, useCodingAssessmentDetail } from '../hooks/useCodingAssessment';
import { useCodingProctor, type ProctorReporter } from '../hooks/useCodingProctor';
import {
  JUDGE0_LANGUAGES,
  PROCTOR_AUTO_SUBMIT,
  PROCTOR_MONITORING_STARTED,
  PROCTOR_PASTE_ATTEMPTED,
  PROCTOR_TAB_HIDDEN,
  VIOLATION_PROCTOR,
  codingAssessmentApi,
  mapSubmitResult,
  type TestSubmissionType,
} from '../services/codingAssessmentApi';
import { runCodeAndAwaitResult } from '../services/judge0Execution';
import {
  addSubmission,
  clearSession,
  extendTimer,
  hydrateSubmissions,
  selectCodingAssessmentState,
  setCode,
  setCustomInput,
  setLang,
  restoreSubmitted,
  setResult,
  setRunning,
  setSubmissions,
  tick,
} from '../store/slice';
import { T, FONTS, diffColor, diffBg, formatTime } from '../theme';
import type {
  CodingAssessmentStackParamList,
  Language,
  Problem,
  ResultSubTab,
  SubmissionRecord,
  TestTab,
} from '../types';

type Props = NativeStackScreenProps<CodingAssessmentStackParamList, 'CodingAssessmentTest'>;

// ─── helpers ────────────────────────────────────────────────────────────────

// ─── sub-components (defined outside to avoid remounting on parent re-render) ─

// Split by what each test's own proctoring_config can turn off — matches getTestDetails'
// disable_tab_switch flag / open-book mode (see ExamBanner below). Violations with
// no corresponding config flag (back button, screenshot, screen record) are always watched.
const TAB_SWITCH_VIOLATIONS = new Set([
  'APP_BACKGROUNDED',
  'HOME_BUTTON_PRESSED',
  'RECENT_APPS_PRESSED',
  'SPLIT_SCREEN_DETECTED',
]);
const COPY_PASTE_VIOLATIONS = new Set(['AI_CLIPBOARD_CONTENT']);
const ALWAYS_WATCHED_VIOLATIONS = new Set([
  'BACK_BUTTON_PRESSED',
  'SCREENSHOT_TAKEN',
  'SCREEN_RECORD_STARTED',
]);

const VIOLATION_MESSAGES: Record<string, string> = {
  APP_BACKGROUNDED: 'Warning: Leaving the exam screen is not allowed.',
  BACK_BUTTON_PRESSED: 'Warning: Back navigation is disabled during the exam.',
  HOME_BUTTON_PRESSED: 'Warning: Home button press has been recorded.',
  RECENT_APPS_PRESSED: 'Warning: App switching is not allowed during the exam.',
  AI_CLIPBOARD_CONTENT: 'Warning: Copy/paste has been detected and blocked.',
  SPLIT_SCREEN_DETECTED: 'Warning: Full screen mode is required during the exam.',
  SCREENSHOT_TAKEN: 'Warning: Screenshot attempt has been recorded.',
  SCREEN_RECORD_STARTED: 'Warning: Screen recording detected and blocked.',
};

interface ExamBannerProps {
  testId: number;
  problemId: number;
  getTimeSpent: () => number;
  // From getTestDetails' proctoring_config — a test can turn either of these off
  // (e.g. an open-book test disables tab-switch detection entirely).
  disableTabSwitch?: boolean;
  /** Paste is allowed (open book only) — the copy/paste warning is then not raised. */
  allowCopyPaste?: boolean;
  /** recordProctorAction reporter (see useCodingProctor). Every SDK violation is logged
   *  through it — not just the banner-worthy ones. */
  report: ProctorReporter;
  /** Counts a tab-switch violation against the test's `tab_switch_threshold` (and auto-submits
   *  past it). Returns false when it was NOT a new switch — a second violation of the SAME
   *  away-period (one Home press raises APP_BACKGROUNDED + HOME_BUTTON_PRESSED), or the test has
   *  already ended — in which case nothing is logged, tracked or shown for it. */
  onTabSwitch: (type: string) => boolean;
  /** True once the attempt has ended (submit / leave / auto-submit / faculty end). */
  isEnded: () => boolean;
  /** Status-bar height. The banner is absolutely positioned, so it ignores the SafeAreaView's
   *  padding — without this it sat under the status bar, which comes back after the phone is
   *  locked and unlocked, and the warning was cut off. */
  topInset: number;
}

const ExamBanner = ({
  testId,
  problemId,
  getTimeSpent,
  disableTabSwitch,
  allowCopyPaste,
  report,
  onTabSwitch,
  isEnded,
  topInset,
}: ExamBannerProps) => {
  const { violations } = useExamSession();
  const [message, setMessage] = useState('');
  // Parked well above the screen (the banner can wrap to two lines and sits below the inset).
  const slideY = useRef(new Animated.Value(-240)).current;
  const lastViolId = useRef('');
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Kiosk-prompt grace (Android): the exam-guard kiosk raises the system "Screen pinning → Got it"
  // prompt on entry AND on each return after the student unpinned to leave — each briefly
  // backgrounds the app → a self-inflicted APP_BACKGROUNDED. Ignore tab-switch violations during a
  // short window so that prompt isn't tracked (trackActivity → backend counts it toward the
  // tab-switch threshold → auto-submit). Genuine switches outside the window still count. iOS has
  // no prompt → armed from the start.
  const armed = useRef(Platform.OS !== 'android');
  const graceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disarmGrace = useCallback((ms: number) => {
    if (Platform.OS !== 'android') return;
    armed.current = false;
    if (graceTimer.current) clearTimeout(graceTimer.current);
    graceTimer.current = setTimeout(() => {
      armed.current = true;
    }, ms);
  }, []);
  useEffect(() => {
    disarmGrace(3000); // initial kiosk-engage pin prompt
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') disarmGrace(2500); // return re-pin prompt
    });
    return () => {
      sub.remove();
      if (graceTimer.current) clearTimeout(graceTimer.current);
    };
  }, [disarmGrace]);

  // How many of the session's violations have been handled. Every NEW violation is processed —
  // not just the newest one: returning from another app raises several at once (backgrounded +
  // unpinned + a 3 s detector poll), and looking only at the last one silently dropped the tab
  // switch among them, so it was never counted toward the limit (Objective handles each one).
  const handledCount = useRef(0);
  useEffect(() => {
    if (violations.length < handledCount.current) handledCount.current = 0; // log was reset
    const fresh = violations.slice(handledCount.current);
    handledCount.current = violations.length;
    let banner: string | null = null;
    for (const latest of fresh) {
      if (!latest || latest.id === lastViolId.current) continue;
      const isTabSwitch = TAB_SWITCH_VIOLATIONS.has(latest.type);
      const isCopyPaste = COPY_PASTE_VIOLATIONS.has(latest.type);
      if (isTabSwitch && disableTabSwitch) continue;
      if (isCopyPaste && allowCopyPaste) continue;
      lastViolId.current = latest.id;
      // The attempt is over (we're navigating away) — nothing more to log or count.
      if (isEnded()) return;
      // Phone calls are handled entirely by the screen's onCallStateChange (which tells a ringing
      // call from an ANSWERED one) — same as objective, so the generic violation would double-log.
      if (latest.type === 'PHONE_CALL_DETECTED') continue;
      // Kiosk pin-prompt grace: don't treat the self-inflicted APP_BACKGROUNDED as a tab switch.
      if (isTabSwitch && !armed.current) continue;
      // ONE count per away-period, not one per violation: a single Home press raises several
      // away-family violations, which used to be tracked as several tab switches. A duplicate is
      // dropped here entirely — no proctor row, no trackActivity, no banner.
      if (isTabSwitch && !onTabSwitch(latest.type)) continue;

      // recordProctorAction — logged for EVERY violation the SDK raises, mapped onto the
      // backend's proctoring_events catalog, not only the three families the banner watches.
      // `null` in the map means the event is reported elsewhere (the away family → the
      // screen's own AppState listener).
      const proctorReport = VIOLATION_PROCTOR[latest.type];
      if (proctorReport) report(proctorReport);

      // Everything below is the on-screen warning + activity tracking, which stay scoped to the
      // violations this test is actually configured to police.
      if (!isTabSwitch && !isCopyPaste && !ALWAYS_WATCHED_VIOLATIONS.has(latest.type)) continue;
      banner = VIOLATION_MESSAGES[latest.type] ?? 'Warning: Violation detected.';

      // API 3: fire-and-forget activity tracking — action_type 2 is "switched tabs" on the
      // faculty monitor, so it goes up ONLY for a real app switch. Back, screenshot, screen
      // recording and clipboard used to send it too, so faculty saw them as tab switches; they
      // are logged above under their own names instead (as in the Objective/Subjective exams).
      if (isTabSwitch) {
        codingAssessmentApi
          .trackActivity({ testId, problemId, actionType: 2, timeSpent: getTimeSpent() })
          .catch(() => {});
      }
    }
    if (banner == null) return;
    setMessage(banner);

    Animated.spring(slideY, {
      toValue: 0,
      useNativeDriver: true,
      tension: 120,
      friction: 9,
    }).start();

    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => {
      Animated.timing(slideY, {
        toValue: -240,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }, 4000);
  }, [
    violations,
    slideY,
    testId,
    problemId,
    getTimeSpent,
    disableTabSwitch,
    allowCopyPaste,
    report,
    onTabSwitch,
    isEnded,
  ]);

  return (
    <Animated.View
      style={[bannerStyles.wrap, { top: topInset, transform: [{ translateY: slideY }] }]}
      pointerEvents="none"
    >
      <Icon name="shield" size={14} color="#FCD34D" />
      <Text style={bannerStyles.tx}>{message}</Text>
    </Animated.View>
  );
};

interface ProblemPaneProps {
  pi: number;
  problem: {
    title: string;
    difficulty: string;
    topic: string;
    acceptance?: string;
    marks: number;
    statement: string;
    examples?: { in: string; out: string; note?: string }[];
    constraints?: string[];
    hint?: string;
  };
  hintOpen: boolean;
  onToggleHint: () => void;
}

const RichInline = ({ text }: { text: string }) => {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <Text key={i} style={{ fontFamily: FONTS.sansBold }}>
              {part.slice(2, -2)}
            </Text>
          );
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <Text
              key={i}
              style={{
                fontFamily: FONTS.mono,
                backgroundColor: T.surfaceAlt,
                color: T.primaryInk,
                fontSize: 12.5,
              }}
            >
              {part.slice(1, -1)}
            </Text>
          );
        }
        return <Text key={i}>{part}</Text>;
      })}
    </>
  );
};

const ProblemPane = ({ pi, problem, hintOpen, onToggleHint }: ProblemPaneProps) => {
  const paragraphs = problem.statement.split('\n\n');
  return (
    <ScrollView contentContainerStyle={paneStyles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={paneStyles.probTitle}>
        {pi + 1}. {problem.title}
      </Text>
      <View style={paneStyles.tagRow}>
        <View style={[paneStyles.diffPill, { backgroundColor: diffBg(problem.difficulty) }]}>
          <Text style={[paneStyles.diffTx, { color: diffColor(problem.difficulty) }]}>
            {problem.difficulty}
          </Text>
        </View>
        <Text style={paneStyles.topicTx}>{problem.topic}</Text>
        {problem.acceptance ? (
          <Text style={paneStyles.topicTx}>· Acc. {problem.acceptance}</Text>
        ) : null}
        <Text style={paneStyles.ptsTx}>{problem.marks} pts</Text>
      </View>
      <View style={{ marginBottom: 4 }}>
        {paragraphs.map((para, i) => (
          <View key={i} style={{ marginBottom: 9 }}>
            <Text style={paneStyles.stmtTx}>
              <RichInline text={para} />
            </Text>
          </View>
        ))}
      </View>
      {(problem.examples ?? []).length > 0 && <Text style={paneStyles.sectionLabel}>EXAMPLES</Text>}
      {(problem.examples ?? []).map((ex, i) => (
        <View key={i} style={paneStyles.exRow}>
          <Text style={paneStyles.exKey}>Example {i + 1}</Text>
          <Text style={paneStyles.exLine}>
            <Text style={paneStyles.exK}>Input: </Text>
            {ex.in}
          </Text>
          <Text style={paneStyles.exLine}>
            <Text style={paneStyles.exK}>Output: </Text>
            {ex.out}
          </Text>
          {ex.note ? (
            <Text style={paneStyles.exNote}>
              <RichInline text={ex.note} />
            </Text>
          ) : null}
        </View>
      ))}
      {(problem.constraints ?? []).length > 0 && (
        <Text style={[paneStyles.sectionLabel, { marginTop: 14 }]}>CONSTRAINTS</Text>
      )}
      <View style={{ gap: 6, marginBottom: 16 }}>
        {(problem.constraints ?? []).map((c, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <View style={paneStyles.bullet} />
            <Text style={paneStyles.constraintTx}>
              <RichInline text={c} />
            </Text>
          </View>
        ))}
      </View>
      {problem.hint ? (
        <>
          <Touchable onPress={onToggleHint} style={paneStyles.hintBtn}>
            <Icon name="bulb" size={15} color={T.warning} />
            <Text style={paneStyles.hintBtnTx}>{hintOpen ? 'Hide hint' : 'Show hint'}</Text>
            <Icon name={hintOpen ? 'chevD' : 'chevR'} size={15} color={T.mutedSoft} />
          </Touchable>
          {hintOpen && (
            <View style={paneStyles.hintBox}>
              <Text style={paneStyles.hintTx}>{problem.hint}</Text>
            </View>
          )}
        </>
      ) : null}
    </ScrollView>
  );
};

// SGC-14 — this module's palette for the shared symbol strip (the core component takes its
// colours as tokens so each module keeps its own prototype-exact values).
const SYMBOL_COLORS = {
  surface: T.surface,
  surfaceAlt: T.surfaceAlt,
  line: T.line,
  ink: T.ink,
  muted: T.muted,
};

/** Our language labels → the CodeMirror page's language ids (it maps `c` onto lang-cpp). */
/** This module's editor palette, handed to the shared (theme-agnostic) CodeMirror component. */
const EDITOR_THEME: CodeMirrorTheme = {
  background: T.editorBg,
  text: T.editorInk,
  gutter: 'rgba(255,255,255,0.03)',
  lineNumber: '#5d5870',
  caret: T.editorInk,
  selection: 'rgba(154,106,168,0.35)',
  muted: T.editorMuted,
  accent: T.primary,
};

const LANG_TO_CODEMIRROR: Record<Language, CodeMirrorLanguage> = {
  JavaScript: 'javascript',
  Python: 'python',
  Java: 'java',
  'C++': 'cpp',
  C: 'c',
};

interface CodePaneProps {
  code: string;
  langs: Language[];
  selectedLang: Language;
  running: boolean;
  onChangeCode: (code: string) => void;
  onChangeLang: (lang: Language) => void;
  onReset: () => void;
  onRun: () => void;
  onSubmit: () => void;
  // Paste is blocked in EVERY mode except open book (same rule as subjective) — an open-book
  // test genuinely allows pasting in reference material, not just stops flagging it.
  allowCopyPaste?: boolean;
  /** The device clipboard, for the editor's short-paste check (see the screen's clipboard cache). */
  clipboardText: string;
  /** A paste the editor blocked — stable identity (memo). */
  onPasteBlocked: () => void;
  /** SGC-14 — the symbol strip only exists while there's a keyboard to sit above. */
  keyboardUp: boolean;
}

// Wrapped in memo() so the parent's per-second countdown re-render (and any other
// parent render) does NOT re-render the CodeEditor. The editor's TextInput is
// controlled by the library's internal state; an external re-render mid-typing
// re-commits `value` and races the native keystroke buffer → caret jump / garbled
// text. All props below are value-stable while typing (code is only synced to Redux
// on Run/Submit, callbacks are stable), so memo skips the re-render.
const CodePane = memo(function CodePane({
  code,
  langs,
  selectedLang,
  running,
  onChangeCode,
  onChangeLang,
  onReset,
  onRun,
  onSubmit,
  allowCopyPaste,
  clipboardText,
  onPasteBlocked,
  keyboardUp,
}: CodePaneProps) {
  const [showResetTip, setShowResetTip] = useState(false);
  // The editor owns its document and caret, so it is driven imperatively through this handle
  // rather than by value/selection props.
  const cmRef = useRef<CodeMirrorEditorHandle>(null);

  // The parent replaced the source (Reset, a language switch, or a flush of this very text).
  useEffect(() => {
    cmRef.current?.setValue(code);
  }, [code]);

  /** The symbol bar splices at the caret INSIDE the page — CodeMirror owns both. */
  const insert = (token: string): void => cmRef.current?.insert(token);

  /**
   * SGC-28 — the ONLY way to close this keyboard. `Keyboard.dismiss()` blurs a focused native
   * TextInput; the caret lives in a contenteditable INSIDE a WebView, which RN cannot reach, so
   * on its own it does nothing. `cmRef.blur()` drops focus in the page, which is what actually
   * retracts it. The slide is already smooth — the screen's keyboard listeners run
   * LayoutAnimation.easeInEaseOut, so the panel and bars ease down with it.
   */
  const dismissKeyboard = (): void => {
    Keyboard.dismiss();
    cmRef.current?.blur();
  };

  return (
    <View style={codeStyles.pane}>
      {/* SGC-28 — tapping the chrome closes the keyboard. Deliberately NOT wrapped around the
          editor: a touch responder over it swallows the drag and the editor stops scrolling
          (the same mistake GoCode had to undo — GC_044). */}
      <TouchableWithoutFeedback onPress={dismissKeyboard} accessible={false}>
        <View style={codeStyles.langRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={codeStyles.langScroll}
            contentContainerStyle={codeStyles.langScrollContent}
          >
            {langs.map((l) => (
              <Touchable
                key={l}
                onPress={() => onChangeLang(l)}
                style={[codeStyles.langChip, selectedLang === l && codeStyles.langChipOn]}
              >
                <Text
                  style={[codeStyles.langChipTx, selectedLang === l && codeStyles.langChipTxOn]}
                >
                  {l}
                </Text>
              </Touchable>
            ))}
          </ScrollView>
        </View>
      </TouchableWithoutFeedback>
      {/* SGC-15 — the editor is inset from the screen edges and rounded, instead of running
          full-bleed into them (geometry from GoCode's `editorWrap` + `DarkCode`'s panel, so
          both editors sit in the page the same way). `overflow: 'hidden'` is what makes the
          radius clip the editor's own dark background and gutter. */}
      <View style={codeStyles.edPad}>
        <View style={codeStyles.edPanel}>
          <CodeMirrorEditor
            ref={cmRef}
            // Seeds the document once; every later change is pushed over the bridge (the `code`
            // effect above), so the page is never rebuilt mid-test.
            initialValue={code}
            language={LANG_TO_CODEMIRROR[selectedLang] ?? 'javascript'}
            theme={EDITOR_THEME}
            allowPaste={!!allowCopyPaste}
            clipboardText={allowCopyPaste ? undefined : clipboardText}
            fontSize={13}
            lineHeight={20}
            onChange={onChangeCode}
            onPasteBlocked={allowCopyPaste ? undefined : onPasteBlocked}
          />
        </View>
      </View>
      <View style={codeStyles.acts}>
        <View>
          <Pressable
            onPress={() => {
              onReset();
              // Pushed explicitly, not left to the `code` effect: typing never reaches Redux
              // (liveCodeRef), so after "type then Reset" the prop is ALREADY the starter and
              // the effect wouldn't fire — the typed text would survive its own reset.
              cmRef.current?.setValue(code);
            }}
            onLongPress={() => setShowResetTip(true)}
            onPressOut={() => setShowResetTip(false)}
            style={({ pressed }) => [codeStyles.iconBtn, pressed && { opacity: 0.6 }]}
          >
            <Icon name="refresh" size={15} color={T.muted} />
          </Pressable>
          {showResetTip && (
            <View style={codeStyles.tooltip} pointerEvents="none">
              <Text style={codeStyles.tooltipTx}>Reset</Text>
            </View>
          )}
        </View>
        <Touchable
          onPress={onRun}
          disabled={running}
          style={[codeStyles.ghostBtn, running && codeStyles.btnDim]}
        >
          <Icon name="play" size={14} color={T.ink} />
          <Text style={codeStyles.ghostBtnTx}>Run</Text>
        </Touchable>
        <Touchable
          onPress={onSubmit}
          disabled={running}
          style={[codeStyles.primaryBtn, running && codeStyles.btnDim]}
        >
          <Icon name="check" size={14} color="#fff" />
          <Text style={codeStyles.primaryBtnTx}>Submit</Text>
        </Touchable>
      </View>
      {/* SGC-14 — sits BELOW the action bar so it lands directly on top of the keyboard, the
          way editor keyboards do it. Unmounted with the keyboard, so nothing eats height
          while the student is reading. */}
      {keyboardUp ? (
        <SymbolBar
          colors={SYMBOL_COLORS}
          onKey={insert}
          // BOTH, because which one does the work depends on which editor is mounted:
          // Keyboard.dismiss() blurs a native TextInput (the RN editor) and cannot touch a
          // contenteditable inside a WebView, so the CodeMirror path needs its own blur — which
          // is why this button did nothing once the editor moved into a WebView. Calling both is
          // safe: `cmRef` is null on the RN path, and dismiss() is a no-op with nothing focused.
          onHideKeyboard={dismissKeyboard}
        />
      ) : null}
    </View>
  );
});

interface ResultPaneProps {
  pi: number;
  problem: {
    tests: { in: string; exp: string }[];
    hiddenCount?: number;
    examples: { in: string; out: string }[];
  };
  session: {
    results: (import('../types').ProblemResult | null)[];
    submissions: import('../types').SubmissionRecord[][];
    customInputs: string[];
    runningMode: 'run' | 'submit' | 'custom' | null;
  };
  caseTab: ResultSubTab;
  openSubId: string | null;
  onChangeCaseTab: (t: ResultSubTab) => void;
  onChangeCustomInput: (v: string) => void;
  onRunCustom: () => void;
  /** true ⇒ this exact code+input pair has already been run; re-running would return nothing. */
  customAlreadyRun: boolean;
  onUseExample: () => void;
  onToggleSub: (id: string) => void;
}

const TestResultSection = ({
  pi,
  problem,
  session,
}: {
  pi: number;
  problem: ResultPaneProps['problem'];
  session: ResultPaneProps['session'];
}) => {
  const r = session.results[pi];
  const sampleTests = problem.tests;
  const sampleCount = sampleTests.length;
  const ranArr = r?.ran ?? [];
  const ranTotal = ranArr.length;

  if (!session.runningMode && (!r || (!r.submitted && ranTotal === 0))) {
    return (
      <Text style={resStyles.emptyTx}>
        Run your code against the {sampleCount} sample test{sampleCount !== 1 ? 's' : ''}, or Submit
        to run the full test suite. Results show here.
      </Text>
    );
  }

  if (session.runningMode === 'submit') {
    return (
      <View style={tcStyles.submitLoadingBox}>
        <ActivityIndicator size="large" color={T.primary} />
        <Text style={tcStyles.loadingTx}>Submitting the code, please wait…</Text>
      </View>
    );
  }

  // Map Sphere Engine testcase number → result (falls back to positional index)
  const ranByNum = new Map<number, (typeof ranArr)[0]>();
  ranArr.forEach((entry, i) => ranByNum.set(entry.num ?? i, entry));

  const samplePassed = Array.from({ length: sampleCount }, (_, i) => ranByNum.get(i)).filter(
    (e) => e?.pass,
  ).length;

  const total = r?.submitted ? r.total : sampleCount;
  const passed = r?.submitted ? r.passed : session.runningMode === 'run' ? 0 : samplePassed;
  const ok = !session.runningMode && total > 0 && passed === total;
  const statusColor = session.runningMode
    ? T.primaryInk
    : ok
      ? T.success
      : passed > 0
        ? T.warning
        : T.danger;

  const getTestStatus = (i: number): 'loading' | 'pass' | 'fail' | 'idle' => {
    if (session.runningMode === 'run') return 'loading';
    if (!r) return 'idle';
    const entry = ranByNum.get(i);
    if (entry !== undefined) return entry.pass ? 'pass' : 'fail';
    return 'idle';
  };

  return (
    <View>
      {session.runningMode === 'run' ? (
        <Text style={[resStyles.resultHeading, { color: T.primaryInk }]}>Running tests…</Text>
      ) : (
        r && (
          <Text style={[resStyles.resultHeading, { color: statusColor }]}>
            {r.submitted
              ? ok
                ? 'Accepted · '
                : passed > 0
                  ? 'Partially correct · '
                  : 'Not accepted · '
              : ''}
            {passed}/{total} tests passed
          </Text>
        )
      )}

      <View style={{ marginTop: 10, marginBottom: 4 }}>
        {!session.runningMode && r?.submitted ? (
          // Submit mode: compact icon grid for all test cases
          <View style={tcStyles.gridWrap}>
            {[...ranArr]
              .sort((a, b) => (a.num ?? 0) - (b.num ?? 0))
              .map((entry, i) => (
                <View
                  key={i}
                  style={[
                    tcStyles.gridCell,
                    { backgroundColor: entry.pass ? T.successSoft : T.dangerSoft },
                  ]}
                >
                  <Icon
                    name={entry.pass ? 'check' : 'x'}
                    size={10}
                    color={entry.pass ? T.success : T.danger}
                    strokeWidth={2.8}
                  />
                </View>
              ))}
          </View>
        ) : (
          // Run mode: bordered cards with In/Expected per sample test
          <View style={{ gap: 8 }}>
            {sampleTests.map((tc, i) => {
              const status = getTestStatus(i);
              const bg =
                status === 'pass' ? T.successSoft : status === 'fail' ? T.dangerSoft : T.surfaceAlt;
              const border = status === 'pass' ? T.success : status === 'fail' ? T.danger : T.line;
              return (
                <View
                  key={i}
                  style={[tcStyles.tcRow, { backgroundColor: bg, borderColor: border }]}
                >
                  <View style={tcStyles.tcStatusBox}>
                    {status === 'loading' && <ActivityIndicator size="small" color={T.primary} />}
                    {status === 'pass' && (
                      <Icon name="check" size={11} color={T.success} strokeWidth={2.6} />
                    )}
                    {status === 'fail' && (
                      <Icon name="x" size={11} color={T.danger} strokeWidth={2.6} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={tcStyles.tcLabel}>Test case {i + 1}</Text>
                    <Text style={tcStyles.tcDetail}>
                      <Text style={tcStyles.tcKey}>In: </Text>
                      {tc.in}
                    </Text>
                    <Text style={tcStyles.tcDetail}>
                      <Text style={tcStyles.tcKey}>Expected: </Text>
                      {tc.exp}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {!session.runningMode && r && (
        <>
          <Text style={[resStyles.passedNote, { marginTop: 4 }]}>
            {r.verdict ? `${r.verdict} · ` : ''}
            {passed} passed · {total - passed} failed
          </Text>
          {/* Compiler / runtime output. Without this a compile error showed as a bare
              "0 passed · N failed" with no way to see what was actually wrong. */}
          {r.errorMessage ? (
            <ScrollView horizontal style={resStyles.errorBox}>
              <Text style={resStyles.errorText}>{r.errorMessage.trim()}</Text>
            </ScrollView>
          ) : null}
          {r.submitted && r.runtimeMs != null && (
            <View style={resStyles.metaRow}>
              <View>
                <Text style={resStyles.metaLabel}>RUNTIME</Text>
                <Text style={resStyles.metaValue}>{r.runtimeMs} ms</Text>
              </View>
              <View>
                <Text style={resStyles.metaLabel}>MEMORY</Text>
                <Text style={resStyles.metaValue}>{r.memMb} MB</Text>
              </View>
            </View>
          )}
          {!r.submitted && (
            <Text style={resStyles.hiddenNote}>
              These are the sample tests only. Tap Submit to run the full hidden suite.
            </Text>
          )}
        </>
      )}
    </View>
  );
};

/** Lines shown before the submitted-code block is clamped and offers to expand. */
const COLLAPSED_CODE_LINES = 10;
const CODE_LINE_H = 17;
const CODE_PAD_V = 11;

/**
 * One submission's source. Long files are clamped to COLLAPSED_CODE_LINES with a "View full
 * code" footer INSIDE the panel, because a submission of any real length was silently cut off
 * at the block's fixed height with nothing to say more existed — the student could not read
 * back what they had actually submitted.
 *
 * Own component, so the expanded flag lives per submission and expanding one row can't
 * re-render the whole result pane.
 */
const SubmittedCode = memo(function SubmittedCode({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  const lines = useMemo(() => code.split(/\r?\n/u).length, [code]);
  const expandable = lines > COLLAPSED_CODE_LINES;

  return (
    <View style={resStyles.codePanel}>
      <ScrollView
        horizontal
        // Clamped to whole lines rather than a round pixel height, so the cut never lands
        // mid-glyph. Uncapped once open: the result pane scrolls, so it can grow freely.
        style={expandable && !open ? resStyles.codeClamped : undefined}
        contentContainerStyle={{ paddingHorizontal: 12 }}
      >
        <Text style={resStyles.codeBlockTx}>{code}</Text>
      </ScrollView>
      {expandable ? (
        <Touchable onPress={() => setOpen((v) => !v)} style={resStyles.codeMore}>
          <Text style={resStyles.codeMoreTx}>
            {open ? 'Show less' : `View full code · ${lines} lines`}
          </Text>
        </Touchable>
      ) : null}
    </View>
  );
});

const ResultPane = ({
  pi,
  problem,
  session,
  caseTab,
  openSubId,
  onChangeCaseTab,
  onChangeCustomInput,
  onRunCustom,
  customAlreadyRun,
  onUseExample,
  onToggleSub,
}: ResultPaneProps) => {
  const subs = session.submissions[pi] ?? [];
  const customInput = session.customInputs[pi] ?? '';
  const r = session.results[pi];
  const cu = r?.custom;

  return (
    <View style={{ flex: 1 }}>
      <View style={resStyles.subTabs}>
        {(['result', 'custom', 'subs'] as ResultSubTab[]).map((k) => {
          const label =
            k === 'result'
              ? 'Test Result'
              : k === 'custom'
                ? 'Custom'
                : `Submissions${subs.length ? ` (${subs.length})` : ''}`;
          const hasDot = k === 'result' && r?.submitted;
          return (
            <Touchable
              key={k}
              onPress={() => onChangeCaseTab(k)}
              style={[resStyles.subTab, caseTab === k && resStyles.subTabOn]}
            >
              <Text style={[resStyles.subTabTx, caseTab === k && resStyles.subTabTxOn]}>
                {label}
              </Text>
              {hasDot && (
                <View
                  style={[
                    resStyles.dot,
                    {
                      backgroundColor:
                        (r?.total ?? 0) > 0 && r?.passed === r?.total ? T.success : T.warning,
                    },
                  ]}
                />
              )}
            </Touchable>
          );
        })}
      </View>
      <ScrollView contentContainerStyle={{ padding: 13 }} showsVerticalScrollIndicator={false}>
        {caseTab === 'result' && <TestResultSection pi={pi} problem={problem} session={session} />}
        {caseTab === 'custom' && (
          <View>
            <View style={resStyles.customLabelRow}>
              <Text style={resStyles.sectionLabel}>CUSTOM INPUT</Text>
              <Touchable onPress={onUseExample}>
                <Text style={resStyles.useExTx}>Use example</Text>
              </Touchable>
            </View>
            <TextInput
              value={customInput}
              onChangeText={onChangeCustomInput}
              multiline
              style={resStyles.customTA}
              placeholder={`e.g. ${problem.examples[0]?.in ?? 'your input'}`}
              placeholderTextColor={T.mutedSoft}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Touchable
              onPress={onRunCustom}
              // Blocked while a run is in flight, with no input, and — SGC-26 — when this exact
              // code+input pair was ALREADY run: the backend de-duplicates an identical
              // submission, so it comes back with no output and the OUTPUT box just went blank,
              // wiping the result the student was looking at. Editing either the input or the
              // code re-enables it.
              disabled={!!session.runningMode || !customInput.trim() || customAlreadyRun}
              style={[
                resStyles.runCustomBtn,
                (!!session.runningMode || !customInput.trim() || customAlreadyRun) &&
                  resStyles.btnDim,
              ]}
            >
              <Icon name="play" size={13} color="#fff" />
              <Text style={resStyles.runCustomTx}>Run with this input</Text>
            </Touchable>
            <Text style={resStyles.customNote}>
              Test your code on your own input — the evaluation test cases stay hidden.
            </Text>
            {cu && (
              <View style={{ marginTop: 14 }}>
                <Text style={resStyles.sectionLabel}>INPUT</Text>
                <View style={resStyles.outBox}>
                  <Text style={resStyles.outTx}>{cu.input}</Text>
                </View>
                <Text style={[resStyles.sectionLabel, { marginTop: 11 }]}>OUTPUT</Text>
                {cu.needsCode ? (
                  <Text style={{ fontSize: 12.5, color: T.warning, fontFamily: FONTS.mono }}>
                    Write your solution in the editor first, then run.
                  </Text>
                ) : (
                  <View style={resStyles.outBox}>
                    <Text style={resStyles.outTx}>{cu.output ?? ''}</Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}
        {caseTab === 'subs' && (
          <View>
            {subs.length === 0 ? (
              <View style={resStyles.noSubsCenter}>
                <View style={resStyles.noSubsIcon}>
                  <Icon name="doc" size={20} color={T.mutedSoft} />
                </View>
                <Text style={resStyles.noSubsTitle}>No submissions yet</Text>
                <Text style={resStyles.noSubsBody}>
                  Use Submit to run the full suite. Every attempt is recorded here.
                </Text>
              </View>
            ) : (
              subs.map((sub, i) => {
                // "Accepted" requires tests to have actually run — a 0/0 submission
                // (gibberish that evaluated no cases) must NOT read as passed (SGC-11).
                const ok = sub.total > 0 && sub.passed === sub.total;
                // Prefer judge0's REAL verdict ("Wrong Answer" / "Compilation Error" /
                // "Runtime Error" / "Time Limit Exceeded" …). Every failure used to collapse
                // into a flat "Not accepted", which is why the history looked like it only
                // ever recorded Accepted attempts. Fall back to the derived label for older
                // records saved before the verdict was captured.
                const subLabel =
                  sub.verdict ||
                  (ok ? 'Accepted' : sub.passed > 0 ? 'Partially correct' : 'Not accepted');
                const open = openSubId === sub.id;
                return (
                  <View key={sub.id} style={[resStyles.subCard, open && resStyles.subCardOpen]}>
                    <Touchable onPress={() => onToggleSub(sub.id)} style={resStyles.subRow}>
                      <View
                        style={[
                          resStyles.subIcon,
                          { backgroundColor: ok ? T.successSoft : T.warningSoft },
                        ]}
                      >
                        <Icon
                          name={ok ? 'check' : 'flag'}
                          size={ok ? 15 : 13}
                          color={ok ? T.success : T.warning}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[resStyles.subStatus, { color: ok ? T.success : T.warning }]}>
                          {subLabel}
                        </Text>
                        <Text style={resStyles.subMeta}>
                          {/* Runtime/memory are only present on older Sphere Engine records —
                              judge0 doesn't report them, so drop them rather than print
                              "undefined ms". */}
                          {[
                            `Attempt ${subs.length - i}`,
                            sub.lang,
                            sub.runtimeMs != null ? `${sub.runtimeMs} ms` : null,
                            sub.memMb != null ? `${sub.memMb} MB` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </View>
                      {/* A restored history row can carry no per-case detail (SGC-16) — "0/0"
                          there would read as "zero cases passed", so show nothing and let the
                          verdict label speak. */}
                      {sub.total > 0 ? (
                        <Text style={resStyles.subScore}>
                          {sub.passed}/{sub.total}
                        </Text>
                      ) : null}
                      <Icon name={open ? 'chevD' : 'chevR'} size={15} color={T.muted} />
                    </Touchable>
                    {open && (
                      <View style={resStyles.subExpanded}>
                        {/* Same reason as the score above: with no per-case detail the grid is
                            empty and "0 passed · 0 failed" is misleading, so both are dropped
                            and the expanded row is just the code that was submitted. */}
                        {sub.total > 0 ? (
                          <>
                            <View style={resStyles.tGrid}>
                              {Array.from({ length: sub.total }).map((_, k) => (
                                <View
                                  key={k}
                                  style={[
                                    resStyles.tCellSm,
                                    {
                                      backgroundColor:
                                        k < sub.passed ? T.successSoft : T.dangerSoft,
                                    },
                                  ]}
                                >
                                  <Icon
                                    name={k < sub.passed ? 'check' : 'x'}
                                    size={9}
                                    color={k < sub.passed ? T.success : T.danger}
                                    strokeWidth={2.6}
                                  />
                                </View>
                              ))}
                            </View>
                            <Text style={[resStyles.passedNote, { marginTop: 6 }]}>
                              {sub.passed} passed · {sub.total - sub.passed} failed
                            </Text>
                          </>
                        ) : null}
                        <Text style={[resStyles.sectionLabel, { marginTop: 10, marginBottom: 6 }]}>
                          SUBMITTED CODE
                        </Text>
                        <SubmittedCode code={sub.code} />
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

// ─── main screen ─────────────────────────────────────────────────────────────

export const CodingAssessmentTestScreen = ({ route, navigation }: Props): JSX.Element => {
  const { id } = route.params;
  const { data: test, isLoading } = useCodingAssessmentDetail(id);
  const dispatch = useAppDispatch();
  const { session } = useAppSelector(selectCodingAssessmentState);
  const { t } = useTranslation();
  // For matching `exam.student_removed`'s `student_ids` on the shared activity
  // channel — the student channel needs no such check (any event there is ours).
  const myUserId = useSelector(selectAuthProfile)?.user_id;

  const [pi, setPi] = useState(0);
  const [tab, setTab] = useState<TestTab>('problem');
  const [caseTab, setCaseTab] = useState<ResultSubTab>('result');
  const [hintOpen, setHintOpen] = useState(false);
  const [probSheetOpen, setProbSheetOpen] = useState(false);
  const [endSheetOpen, setEndSheetOpen] = useState(false);
  const [submitSheetOpen, setSubmitSheetOpen] = useState(false);
  const [openSubId, setOpenSubId] = useState<string | null>(null);

  // Keyboard-avoidance for the Code tab's action bar, tracked manually via core RN
  // Keyboard events + LayoutAnimation instead of react-native-keyboard-controller's
  // KeyboardAvoidingView. That component's useResizeMode() toggles the Activity's
  // windowSoftInputMode globally for as long as it's mounted, which — once the
  // editor's keyboard had shown at least once — corrupted the size of every <Modal>
  // sheet on this screen (problem picker / end test / submit) to a near-zero sliver.
  // Plain Keyboard events don't touch that native mode at all, so sheets are unaffected.
  const [kbHeight, setKbHeight] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => {
      LayoutAnimation.easeInEaseOut();
      setKbHeight(e.endCoordinates.height);
    });
    const hide = Keyboard.addListener(hideEvt, () => {
      LayoutAnimation.easeInEaseOut();
      setKbHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // How far the panel must lift so the symbol bar sits ON the keyboard rather than above a gap.
  //
  // ⚠️ PLATFORM: the two OSes report the keyboard differently, and this screen's root is a
  // SafeAreaView with a `bottom` edge — so `insets.bottom` is ALREADY reserved below the panel.
  //   • iOS   — `endCoordinates.height` is measured from the bottom of the WINDOW, so it spans
  //             the home-indicator strip the safe area just reserved. Adding it whole double-
  //             counts that strip and leaves exactly `insets.bottom` of dead space between the
  //             symbol bar and the keyboard (SGC-19). Subtract it back out.
  //   • Android — the reported height EXCLUDES the bottom inset, so the raw value is already
  //             right here. (GoCode's `kbLift` adds `insets.bottom` on Android for the mirror
  //             reason: its root does NOT reserve a bottom inset.)
  const insets = useSafeAreaInsets();
  const kbLift =
    kbHeight > 0 ? Math.max(0, kbHeight - (Platform.OS === 'ios' ? insets.bottom : 0)) : 0;

  // ── Editor caret stability ────────────────────────────────────────────────
  // The code editor is UNCONTROLLED (seeded from `initialValue` on mount) and the
  // live text is held here in a ref. We do NOT dispatch setCode on every keystroke:
  // a per-keystroke Redux write re-renders the screen and racing the native input
  // buffer garbles text / jumps the caret. Instead we buffer here and flush to Redux
  // only on Run/Submit, problem-switch, and unmount. `piRef` mirrors the active
  // problem so the flush targets the right slot without stale-closure risk.
  const liveCodeRef = useRef('');
  const seededKeyRef = useRef('');
  const piRef = useRef(pi);
  piRef.current = pi;

  // Stable wrappers passed to the memoized <CodePane/>. They forward to the freshest
  // handler via cbRef (reassigned every render), so their identity never changes and
  // memo() keeps the editor from re-rendering on the countdown tick.
  const cbRef = useRef({
    run: () => {},
    submit: () => {},
    reset: () => {},
    changeLang: (_l: Language) => {},
  });
  const onRunStable = useCallback(() => cbRef.current.run(), []);
  const onSubmitStable = useCallback(() => cbRef.current.submit(), []);
  const onResetStable = useCallback(() => cbRef.current.reset(), []);
  const onChangeLangStable = useCallback((l: Language) => cbRef.current.changeLang(l), []);
  const onChangeCodeStable = useCallback((c: string) => {
    liveCodeRef.current = c;
  }, []);

  // Persist the editor buffer when leaving the screen so unsaved typing survives a
  // back-navigation (parity with the old per-keystroke write).
  useEffect(
    () => () => {
      dispatch(setCode({ pi: piRef.current, code: liveCodeRef.current }));
    },
    [dispatch],
  );

  // Timer
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Tracks when the student started the current problem (for time_spent in API 3)
  const problemStartTimeRef = useRef<number>(Date.now());
  useEffect(() => {
    timerRef.current = setInterval(() => dispatch(tick()), 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [dispatch]);

  // ── Proctoring event log (recordProctorAction) ────────────────────────────────────────────
  // Parity with the web app: every proctoring event is POSTed as { test_id, action,
  // proctor_event_id }, with the id resolved from THIS test's getTestDetails
  // `proctoring_events` catalog by event_code (never hardcoded — the ids are seeded per
  // environment). SDK violations are reported by ExamBanner via this same reporter; the
  // lifecycle events below are the ones only the screen can see.
  const reportProctor = useCodingProctor(
    session?.numericTestId,
    test?.proctorEventIds,
    test?.proctoringEnabled,
  );

  // A test whose proctoring_config turns tab-switch detection off (open book) is not monitored
  // for leaving — so the window/fullscreen pair isn't logged either.
  const tabMonitored = !test?.proctoringConfig?.disableTabSwitch;

  // Guided Access ended mid-test → block the test until it's back on (same as objective /
  // subjective / curiosity). The guard reports it via onLockdownLost and clears it via
  // onLockdownRestored; the KIOSK_DISABLED violation is already logged by ExamBanner.
  // ⚠️ PLATFORM: iOS-only. Only GUIDED_ACCESS_OFF (iOS) is acted on — Android's UNPINNED /
  // DEVICE_ADMIN_OFF are ignored here, so Android behaves exactly as before.
  const [guidedAccessLost, setGuidedAccessLost] = useState(false);
  const onLockdownLost = useCallback((reason: LockdownLostReason) => {
    if (reason === 'GUIDED_ACCESS_OFF') setGuidedAccessLost(true);
  }, []);
  const onLockdownRestored = useCallback(() => setGuidedAccessLost(false), []);

  // monitoringStarted — once per attempt, as soon as the catalog is known. This is the event
  // the faculty monitor uses to mark the student as being watched, so it must not wait for a
  // violation.
  const monitoringReported = useRef(false);
  useEffect(() => {
    if (monitoringReported.current) return;
    if (!session?.numericTestId || !test?.proctorEventIds) return;
    monitoringReported.current = true;
    reportProctor(PROCTOR_MONITORING_STARTED, { throttle: false });
  }, [session?.numericTestId, test?.proctorEventIds, reportProctor]);

  // Leaving the app → ONE `tabHidden` per away period, the same as the Objective and Subjective
  // exams. It used to go up as windowBlurred + fullscreenExited (and the return as
  // windowFocused + fullscreenEntered), so faculty's log showed every app switch as a
  // "full-screen exit" and no tab switches at all. Coming back sends nothing (as in those
  // modules); a real full-screen exit — the screen pin / Guided Access being removed — is
  // reported separately by the KIOSK_DISABLED violation. The away-family violations map to
  // `null` in VIOLATION_PROCTOR because AppState owns this report. `throttle: false` — the
  // away-period dedupe is already exact, and a genuine second switch must still be logged.
  //
  // ⚠️ PLATFORM: Android's kiosk raises the system "Screen pinning → Got it" prompt on entry AND
  // on every return after the student unpinned — each briefly backgrounds the app, a
  // self-inflicted blur. Same grace window ExamBanner uses for the same reason; iOS has no such
  // prompt, so it's armed from the start.
  const awayRef = useRef(false);
  const proctorArmed = useRef(Platform.OS !== 'android');
  useEffect(() => {
    if (!tabMonitored) return;
    let graceTimer: ReturnType<typeof setTimeout> | null = null;
    const disarm = (ms: number): void => {
      if (Platform.OS !== 'android') return;
      proctorArmed.current = false;
      if (graceTimer) clearTimeout(graceTimer);
      graceTimer = setTimeout(() => {
        proctorArmed.current = true;
      }, ms);
    };
    disarm(3000); // initial kiosk-engage pin prompt
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        disarm(2500); // return re-pin prompt
        awayRef.current = false;
        return;
      }
      // 'inactive' is iOS-only and transient (control centre, an incoming-call banner) — only a
      // real 'background' counts as leaving.
      if (state !== 'background') return;
      if (!proctorArmed.current || awayRef.current) return;
      awayRef.current = true;
      reportProctor(PROCTOR_TAB_HIDDEN, { throttle: false });
    });
    return () => {
      sub.remove();
      if (graceTimer) clearTimeout(graceTimer);
    };
  }, [tabMonitored, reportProctor]);

  // ── Tab-switch limit + phone calls (parity with ObjectiveExamScreen) ─────────────────────
  // `tab_switch_threshold` = the number of switches ALLOWED (same meaning as objective and the
  // web app): the student gets `threshold` free switches and the attempt auto-submits on the
  // NEXT one (count > threshold); threshold <= 0 ⇒ unlimited. Enforced LOCALLY — neither
  // trackActivity nor recordProctorAction returns a count. Like objective, the count is per
  // screen-mount, so it resets if the app is killed and the test resumed.
  //
  // `endedRef` is set by EVERY exit path (submit / leave / timer / faculty end / this limit) so
  // nothing is counted, tracked or auto-submitted a second time once the attempt is over.
  const endedRef = useRef(false);
  const isEnded = useCallback(() => endedRef.current, []);
  const tabCountRef = useRef(0);
  // One count per AWAY-PERIOD. The period is an epoch bumped each time the app really goes to
  // the background — keyed on that, not cleared on return, because the SDK's violations can be
  // delivered AFTER the app is active again (JS is suspended while backgrounded), and a
  // clear-on-return flag would then swallow the next genuine switch. The short time window
  // catches the opposite order (a violation raised just BEFORE AppState reports 'background').
  const awayEpochRef = useRef(0);
  const countedEpochRef = useRef(-1);
  const lastTabCountAt = useRef(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') awayEpochRef.current += 1;
    });
    return () => sub.remove();
  }, []);

  /** End the attempt from the proctoring side (limit exceeded) — same exit as the timer path. */
  const proctorAutoSubmitRef = useRef<(detail: string, message: string) => void>(() => {});
  proctorAutoSubmitRef.current = (detail, message) => {
    if (endedRef.current || !session) return;
    endedRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);
    reportProctor(PROCTOR_AUTO_SUBMIT, { throttle: false, detail });
    // `interrupted_submission` is the web's value for a security auto-submit
    // (CODING_ASSESSMENT_DOCS.md → "Test Submission Types").
    codingAssessmentApi
      .updateTestSubmissionType(session.numericTestId, 'interrupted_submission')
      .catch(() => {});
    showToast(message);
    navigation.replace('CodingAssessmentSubmitted', {
      id,
      submittedCount: session.results.filter((r) => r?.submitted).length,
      totalCount: session.results.length,
    });
  };

  /** Count one tab switch (or answered call) and auto-submit once the limit is exceeded. */
  const bumpTabCount = (label: string, detail: string, message: string): void => {
    tabCountRef.current += 1;
    const cfg = test?.proctoringConfig;
    // A Custom test saves no limit of its own (the faculty form has no such field), so with tab
    // detection on and no limit sent it would never auto-submit. Fall back to 3 — Custom's limit
    // in the Objective module. An explicit 0 from the backend still means unlimited.
    const threshold =
      cfg?.tabSwitchThreshold ??
      ((cfg?.mode ?? '').toLowerCase() === 'custom' && !cfg?.disableTabSwitch ? 3 : 0);
    logger.info(
      `[SEB][coding] ${label} #${tabCountRef.current}` +
        (threshold > 0 ? ` / ${threshold}` : ' (unlimited)'),
    );
    if (threshold > 0 && tabCountRef.current > threshold) {
      logger.info(`[SEB][coding] tab-switch limit exceeded (${label}) → auto-submit`);
      proctorAutoSubmitRef.current(detail, message);
    }
  };

  // Latest closure behind a stable callback, so the memo-free ExamBanner effect deps stay put.
  const tabSwitchRef = useRef<(type: string) => boolean>(() => false);
  tabSwitchRef.current = (type) => {
    if (endedRef.current) return false;
    const now = Date.now();
    if (countedEpochRef.current === awayEpochRef.current) return false;
    if (now - lastTabCountAt.current < 3000) return false;
    countedEpochRef.current = awayEpochRef.current;
    lastTabCountAt.current = now;
    bumpTabCount(
      `tab-away [${type}]`,
      'TAB_SWITCH_LIMIT',
      'Tab-switch limit exceeded — your test has been submitted.',
    );
    return true;
  };
  const onTabSwitch = useCallback((type: string) => tabSwitchRef.current(type), []);

  // Phone call during the test → a blocking overlay (same as objective):
  //   • RINGING  → dismissible "Continue exam" popup, no penalty.
  //   • OFFHOOK  → the call was ANSWERED: non-dismissible popup until IDLE, logged, and counted
  //                toward the tab-switch threshold → auto-submit past it. Once per call episode.
  // An open-book test (tab-switch detection off) ignores calls entirely. The guard raises the
  // call state natively on both iOS and Android (same callback objective uses).
  const [callPhase, setCallPhase] = useState<ExamCallPhase | null>(null);
  const [ringDismissed, setRingDismissed] = useState(false);
  const callAnsweredRef = useRef(false);
  const callAnsweredHandler = useRef<() => void>(() => {});
  callAnsweredHandler.current = () => {
    if (callAnsweredRef.current || endedRef.current) return;
    callAnsweredRef.current = true;
    const rep = VIOLATION_PROCTOR.PHONE_CALL_DETECTED;
    if (rep) reportProctor(rep, { throttle: false });
    bumpTabCount(
      'phone call answered',
      'CALL_ANSWERED',
      'Phone call answered during the test — your test has been submitted.',
    );
  };
  const tabMonitoredRef = useRef(tabMonitored);
  tabMonitoredRef.current = tabMonitored;
  const onCallStateChange = useCallback((s: 'RINGING' | 'OFFHOOK' | 'IDLE') => {
    logger.info(`[SEB][coding] call state: ${s}`);
    if (!tabMonitoredRef.current) return;
    if (s === 'IDLE') {
      setCallPhase(null);
      setRingDismissed(false);
      callAnsweredRef.current = false;
      return;
    }
    if (s === 'RINGING') {
      setCallPhase('ringing');
      return;
    }
    setCallPhase('answered');
    callAnsweredHandler.current();
  }, []);

  // ── Paste guard (code editor) ─────────────────────────────────────────────────────────────
  // Paste is blocked in EVERY mode except open book — the same rule subjective applies. It used
  // to be wired to `disable_copy_paste` the wrong way round (`allowCopyPaste={disableCopyPaste}`),
  // so a test with copy/paste DISABLED let the student paste. The mode is the source of truth:
  // the backend's flag has been inconsistent before (see parseProctoringConfig).
  // A CUSTOM test is the exception: the faculty set copy/paste themselves, so their own
  // `disable_copy_paste` is honoured there (it was blocked even when they allowed it).
  const procMode = (test?.proctoringConfig?.mode ?? '').toLowerCase();
  const pasteAllowed =
    procMode === 'open_book' ||
    (procMode === 'custom' && test?.proctoringConfig?.disableCopyPaste === false);

  // Clipboard cache for the editor's short-paste check (the page can't read the clipboard
  // itself). Refreshed on entry and on every return to the foreground — copying from another
  // app means leaving this one — plus, on Android, by the OS clipboard-change listener.
  // ⚠️ PLATFORM: iOS 16+ shows the system "Allow Paste" prompt on every clipboard READ, so iOS
  // gets NO live listener (it would prompt on every copy) — only the entry/return read, at most
  // one prompt per entry/return. Same trade-off as subjective (SUB-S-013). The editor's length
  // backstop still blocks a long paste on both platforms if the cache is empty or stale.
  const [clipboardText, setClipboardText] = useState('');
  // Keyed on "loaded", not the `test` object — a detail refetch must not re-read the clipboard
  // (on iOS that would be another "Allow Paste" prompt).
  const testLoaded = !!test;
  useEffect(() => {
    if (!testLoaded || pasteAllowed) return undefined;
    let alive = true;
    const refresh = (): void => {
      Clipboard.getStringAsync()
        .then((s) => {
          if (alive) setClipboardText((s ?? '').trim());
        })
        .catch(() => {});
    };
    refresh();
    let clipSub: { remove: () => void } | null = null;
    if (Platform.OS === 'android') {
      try {
        clipSub = Clipboard.addClipboardListener(refresh);
      } catch {
        /* native module unavailable — the entry/return read + length backstop still guard */
      }
    }
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
    });
    return () => {
      alive = false;
      clipSub?.remove();
      appSub.remove();
    };
  }, [testLoaded, pasteAllowed]);

  // Toast + proctor log for every paste the editor blocks. The reporter's own 10 s per-code
  // throttle keeps a student hammering Paste from flooding recordProctorAction.
  const onPasteBlocked = useCallback(() => {
    if (endedRef.current) return;
    showToast('Pasting is disabled during the test');
    reportProctor(PROCTOR_PASTE_ATTEMPTED);
  }, [reportProctor]);

  // ── Prior submissions (SGC-16 / SGC-27) ───────────────────────────────────────────────────
  // Fetched for EVERY problem as soon as the test screen opens, not just the one being viewed.
  // Two things depend on it, and both are wrong until the fetch lands:
  //   • the Submissions panel, which reads Redux and starts empty; and
  //   • the "Solved" tick in the problem picker, which reads `results[pi].submitted`.
  // Per-problem fetching meant a problem showed as unsolved until you happened to OPEN it —
  // the picker, the whole point of which is to see status without opening anything, was the one
  // place it never worked.
  //
  // Fired in parallel and fire-and-forget: this is a timed test, so nothing here may block the
  // editor. Keyed on the problem ID, not the index, so the guard survives a list reorder; a
  // failed load un-marks itself and is retried the next time this effect runs.
  const historyLoadedRef = useRef(new Set<number>());
  useEffect(() => {
    const testId = session?.numericTestId;
    const problems = test?.problems;
    if (!testId || !problems) return;
    problems.forEach((problem, index) => {
      const problemId = parseInt(problem.id, 10);
      if (!problemId || historyLoadedRef.current.has(problemId)) return;
      historyLoadedRef.current.add(problemId);
      codingAssessmentApi
        .getSubmissionHistory(testId, problemId)
        .then((subs) => {
          if (subs.length === 0) return;
          dispatch(hydrateSubmissions({ pi: index, subs }));
          // SGC-27 — a problem the student ALREADY submitted (in any earlier session) reopens as
          // submitted. `kind === 'submit'` is the server's own `submission_type: "submit_code"`;
          // a Run is recorded as `run_test_cases` / `run_code` and deliberately does NOT count.
          const submitted = subs.find((sub) => sub.kind === 'submit');
          if (!submitted) return;
          // `restoreSubmitted` applies only when that problem has no result yet — the check is in
          // the reducer so it sees CURRENT state, not the snapshot this fetch started with.
          dispatch(
            restoreSubmitted({
              pi: index,
              result: {
                submitted: true,
                // History carries no per-case breakdown, so fall back to the graded percentage:
                // 100% is the only value that can honestly be shown as "all passed".
                passed:
                  submitted.total > 0 ? submitted.passed : submitted.scorePercent === 100 ? 1 : 0,
                total: submitted.total > 0 ? submitted.total : 1,
                mode: 'submit',
                verdict: submitted.verdict,
              },
            }),
          );
        })
        .catch(() => {
          historyLoadedRef.current.delete(problemId);
        });
    });
  }, [test?.problems, session?.numericTestId, dispatch]);

  // ── Reopen where the student left off (SGC-25) ────────────────────────────────────────────
  // If they already submitted this problem IN THIS LANGUAGE, the editor opens on that source
  // instead of the starter template — reopening a test to find your own work replaced by a blank
  // stub is the thing that makes a second attempt feel like starting over. No submission in the
  // selected language ⇒ nothing happens and the template stands.
  //
  // NEVER clobbers work. It seeds only when BOTH stores are still pristine:
  //   • `session.codes[pi][lang]` — unset, or still exactly the starter, and
  //   • `liveCodeRef` — the live buffer, which is where typing actually lives (it does not reach
  //     Redux until Run/Submit). Without that second check, history arriving a second after the
  //     student started typing would wipe what they had just written.
  // Once per problem+language either way, so a deliberate Reset is never undone by it.
  // SGC-26 — the code+input the last custom run used, so an identical re-run can be blocked
  // before it wipes the output it would return nothing for.
  const lastCustomRun = useRef<{ pi: number; input: string; code: string } | null>(null);
  /**
   * What a language should open on, from the server's own history: the newest real SUBMIT, and
   * only if there is none, the newest run. Now that getSubmissionHistory labels rows
   * (`submit_code` vs `run_test_cases`), a scratch Run can no longer outrank the work the
   * student actually submitted just by being more recent.
   */
  const historySourceFor = useCallback(
    (targetPi: number, lang: Language): string | undefined => {
      const rows = (session?.submissions[targetPi] ?? []).filter(
        (r) => r.lang === lang && r.code.trim().length > 0,
      );
      return (rows.find((r) => r.kind === 'submit') ?? rows[0])?.code;
    },
    [session?.submissions],
  );

  const seededFromHistory = useRef(new Set<string>());
  useEffect(() => {
    if (!session || !test) return;
    const lang = session.langs[pi];
    if (!lang) return;
    const key = `${pi}-${lang}`;
    if (seededFromHistory.current.has(key)) return;
    const latest = historySourceFor(pi, lang);
    if (!latest) return;
    seededFromHistory.current.add(key);
    const starter = test.problems[pi]?.starter?.[lang] ?? '';
    const saved = session.codes[pi]?.[lang];
    const live = liveCodeRef.current;
    const untouched =
      (saved === undefined || saved === starter) && (live === '' || live === starter);
    if (!untouched) return;
    liveCodeRef.current = latest;
    dispatch(setCode({ pi, code: latest }));
  }, [session, test, pi, dispatch, historySourceFor]);

  // Auto-navigate when timer hits 0 — Submitted, not Results, same as a manual
  // finish (mirrors stu-curiosity-assessment's flow). Reads counts off `session.
  // results` (sized to the problem count from initSession) rather than `test`,
  // which isn't guaranteed loaded yet this early in the render.
  useEffect(() => {
    if (session?.autoSubmitted) {
      endedRef.current = true;
      if (timerRef.current) clearInterval(timerRef.current);
      // The attempt ended itself — logged before we navigate away, same as the web. The
      // REASON goes in extra_details: this path and the faculty-end one below share the single
      // `autoSubmitTriggered` code, so without it the log can't say which ended the attempt.
      reportProctor(PROCTOR_AUTO_SUBMIT, { throttle: false, detail: 'TIMER_EXPIRED' });
      codingAssessmentApi
        .updateTestSubmissionType(session.numericTestId, 'timeout_submission')
        .catch(() => {});
      navigation.replace('CodingAssessmentSubmitted', {
        id,
        submittedCount: session.results.filter((r) => r?.submitted).length,
        totalCount: session.results.length,
      });
    }
  }, [
    session?.autoSubmitted,
    session?.numericTestId,
    session?.results,
    navigation,
    id,
    reportProctor,
  ]);

  // ── Faculty control events over Centrifugo (receive-only — every write still
  // goes through REST; see HANDOFF_CODING_REALTIME.md + REALTIME.md) ───────────
  // Mirrors the `subjective` module's realtime wiring (the only other module on
  // this seam today), which is the actual working reference — not just the doc.
  const qc = useQueryClient();
  const reconcile = useCallback(() => {
    // A missed/out-of-order critical event — REST is truth, so silently resync
    // (getTestDetails' `remaining_time_seconds` etc.) rather than guess.
    //
    // The re-read must KEEP the problems: getTestDetails never returns them (they come from
    // getTestProblems, put in the cache by the Instructions screen), so a plain invalidate
    // replaced them with [] — the screen then fell into its "Not found" state mid-test, the
    // exam guard unmounted (unpinning the app, then re-pinning it: the repeated "App pinned"),
    // and the student was stuck on a dead screen.
    const key = codingAssessmentKeys.detail(id);
    codingAssessmentApi
      .detail(id)
      .then((fresh) => {
        qc.setQueryData<typeof fresh>(key, (prev) =>
          fresh.problems.length > 0 || !prev ? fresh : { ...fresh, problems: prev.problems },
        );
      })
      .catch(() => {});
  }, [qc, id]);

  // `submissionType` is explicit per call site — HANDOFF_CODING_REALTIME.md specifies
  // `timeout_submission` for a faculty end/force-submit (matching the web contract
  // literally); `student_removed` isn't given a type in the doc, so `interrupted_submission`
  // (the web's value for an attempt ended by something other than the student) is used there.
  const forceFacultyEnd = useCallback(
    (message: string, submissionType: TestSubmissionType, variant: FacultyEndedVariant) => {
      // Once only — the same end can arrive on both channels, or be replayed after a reconnect,
      // and the attempt may already have ended (submitted / timed out). Same guard as Objective.
      if (endedRef.current) return;
      endedRef.current = true;
      if (timerRef.current) clearInterval(timerRef.current);
      // Faculty ended/force-submitted the attempt — the student didn't submit it, so it goes
      // into the proctor log as an automatic submission, like the timer path above.
      reportProctor(PROCTOR_AUTO_SUBMIT, { throttle: false, detail: 'FACULTY_ENDED' });
      showToast(message);
      codingAssessmentApi
        .updateTestSubmissionType(session?.numericTestId ?? 0, submissionType)
        .catch(() => {});
      navigation.replace('CodingAssessmentSubmitted', {
        id,
        submittedCount: session?.results.filter((r) => r?.submitted).length ?? 0,
        totalCount: session?.results.length ?? 0,
        endedByFaculty: variant,
      });
    },
    [session?.numericTestId, session?.results, navigation, id, reportProctor],
  );

  // TEST channel (scope 'activity') — a room every student in the test shares. Also
  // carries the faculty-monitor events (`monitor.*`); we only ever act on `exam.*`.
  //
  // NOTE — event-name hedge: HANDOFF_CODING_REALTIME.md (written for the web app)
  // documents `exam.ended` here. `subjective`'s ACTUAL mobile implementation (the
  // pattern this module mirrors) confirms that name for its own `exam.ended`, so
  // it's used as-is; `exam.force_submit` is included too since REALTIME.md's own
  // usage note lists it as an equivalent "stop now" signal in some contracts.
  //
  // `exam.student_removed` is ALSO listened for here (per this doc's table, which
  // puts it on Channel 1 for coding, unlike subjective's Channel 2) — since this
  // channel is a shared room, its `{student_ids}` payload must be checked against
  // our own user id before acting; unlike the student channel below, receiving it
  // here does NOT automatically mean it's about us.
  // ACTIVITY channel (Channel 1 — the shared test room). Confirmed against
  // HANDOFF_CODING_REALTIME.md §2/§3.2 AND live testing: `exam.duration_extended` and
  // `exam.end_time_extended` are published HERE, not on the per-student channel below — the
  // earlier "hedge both shapes" version listened for them on the wrong channel, so a faculty
  // extend never reached the student without a manual refresh/reattempt.
  useRealtimeSubscription<{
    student_ids?: number[];
    extra_seconds?: number;
    new_doe?: string;
  }>(
    { featureId: 4, scope: 'activity', activityId: Number(id) },
    {
      onEvent: (e) => {
        // [RT][coding] trace EVERY event this channel delivers — the previous bug (duration
        // extend silently not applying) turned out to be a wrong-channel subscription, not a
        // handler bug, and the only way to tell those apart on-device is seeing whether the
        // event arrives at all. Grep the Metro log for "[RT][coding]" while faculty acts.
        logger.info(`[RT][coding] activity event: ${e.type}`);
        switch (e.type) {
          case 'exam.ended':
          case 'exam.force_submit':
            forceFacultyEnd(
              'Your faculty ended this assessment for everyone.',
              'timeout_submission',
              'ended',
            );
            break;
          case 'exam.student_removed': {
            const ids = e.payload?.student_ids ?? [];
            // No list means everyone in the room (same reading as Objective).
            if (ids.length === 0 || (myUserId != null && ids.includes(myUserId))) {
              forceFacultyEnd(
                'Your faculty removed you from this assessment.',
                'interrupted_submission',
                'removed',
              );
            }
            break;
          }
          case 'exam.duration_extended': {
            const extra = Number(e.payload?.extra_seconds);
            if (Number.isFinite(extra) && extra > 0) {
              dispatch(extendTimer(extra));
              // Same toast objective's ObjectiveExamScreen shows for the identical event —
              // otherwise the countdown just silently jumps with no explanation.
              showToast(`Your faculty extended the test by ${Math.round(extra / 60)} min.`);
            }
            break;
          }
          case 'exam.end_time_extended':
            // Only a `new_doe` timestamp, not a ready-to-use remaining-seconds value —
            // simplest correct move is a silent REST resync.
            reconcile();
            break;
          default:
            break; // monitor.student_update / monitor.activity (faculty-monitor) → ignore
        }
      },
      onGap: () => {
        logger.info('[RT][coding] activity channel gap → reconcile');
        reconcile();
      },
      onError: (err) => logger.warn('[RT][coding] activity channel error', err),
    },
  );

  // PER-STUDENT channel (Channel 2, scope 'student' — the backend pins it to the
  // authenticated student; no student_id needed, any event here is about us). Per the doc,
  // this channel currently only carries `exam.state_changed` (reopen) for coding — nothing
  // else is expected here yet, so anything else is ignored rather than assumed.
  useRealtimeSubscription<Record<string, unknown>>(
    { featureId: 4, scope: 'student', activityId: Number(id) },
    {
      onEvent: (e) => {
        logger.info(`[RT][coding] student event: ${e.type}`);
        // ⚠️ NEVER blanket-reconcile here. This channel's main traffic is
        // `student.detail_update`, a FACULTY-MONITOR signal the backend publishes on every
        // run/submit (HANDOFF_CODING_REALTIME.md §3.1/§4). Reconciling on it re-fetched
        // getTestDetails — which COUNTS AN ATTEMPT server-side — so every Run and Submit
        // silently burned one of the student's attempts. Filter strictly by type and ignore
        // monitor/detail events, exactly as REALTIME.md requires.
        switch (e.type) {
          case 'exam.state_changed':
            // Faculty reopened this attempt for us — REST is truth, so resync. This is a
            // deliberate, faculty-initiated event, not per-submission chatter.
            reconcile();
            break;
          case 'exam.student_removed':
            // Anything on this channel is about us (Objective handles it here too).
            forceFacultyEnd(
              'Your faculty removed you from this assessment.',
              'interrupted_submission',
              'removed',
            );
            break;
          default:
            break; // student.detail_update / monitor.* → faculty-monitor only, ignore
        }
      },
      // A real gap still warrants one resync — gaps are rare and mean we genuinely missed
      // ordered events, unlike the per-submit detail_update above.
      onGap: () => {
        logger.info('[RT][coding] student channel gap → reconcile');
        reconcile();
      },
    },
  );

  if (isLoading || !session) {
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <Loader label={t('codingAssessment.loading')} color={T.primary} />
      </Screen>
    );
  }
  if (!test) {
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <EmptyState title={t('states.emptyTitle')} body={t('states.emptyBody')} />
      </Screen>
    );
  }

  const prob = test.problems[pi];
  if (!prob)
    return (
      <Screen scroll={false} style={{ backgroundColor: T.bg }}>
        <EmptyState title="Not found" body="" />
      </Screen>
    );

  const secs = session.secs;
  const low = secs <= 60;
  const selectedLang = (session.langs[pi] ?? test.languages[0]) as Language;
  // Each language keeps its own code for this problem — switching languages
  // never overwrites what was already written in another one.
  const code = session.codes[pi]?.[selectedLang] ?? prob.starter?.[selectedLang] ?? '';

  // Reseed the live-code buffer whenever the editor remounts (new problem or
  // language — same key <CodePane/> uses). Only on key change, never every render,
  // so it doesn't clobber in-progress typing.
  const paneKey = `${pi}-${selectedLang}`;
  if (seededKeyRef.current !== paneKey) {
    seededKeyRef.current = paneKey;
    liveCodeRef.current = code;
  }

  const handleSwitchLang = (lang: Language) => {
    // Flush the buffer for the language we're leaving so it's saved into
    // session.codes[pi][selectedLang] (setCode writes to whatever `langs[pi]`
    // still is, so this must dispatch BEFORE setLang below) — otherwise
    // switching away lost whatever was typed and hadn't hit Run/Submit yet.
    dispatch(setCode({ pi, code: liveCodeRef.current }));
    // What the target language opens on, best first (SGC-25):
    //   1. this session's own code for it — switching away and back is lossless;
    //   2. the newest SUBMISSION in that language, so a language already attempted comes back
    //      with the student's own work rather than a blank stub;
    //   3. the starter template — a language never written in and never submitted.
    const nextCode =
      session.codes[pi]?.[lang] ?? historySourceFor(pi, lang) ?? prob.starter?.[lang] ?? '';
    liveCodeRef.current = nextCode;
    // Marked so the seeding effect above doesn't then treat this language as un-seeded and
    // race this very decision.
    seededFromHistory.current.add(`${pi}-${lang}`);
    dispatch(setLang({ pi, lang }));
    dispatch(setCode({ pi, code: nextCode }));
  };

  const handleReset = () => {
    const starter = prob.starter?.[selectedLang] ?? '';
    liveCodeRef.current = starter;
    dispatch(setCode({ pi, code: starter }));
  };

  const getTimeSpent = () => Math.round((Date.now() - problemStartTimeRef.current) / 1000);

  // Re-read the server's submission list for one problem. Called after EVERY execution — Run,
  // Submit AND custom-input run — because each one creates a stored submission server-side (a
  // Run comes back in the history as `run_test_cases`). The panel then shows what the backend
  // actually recorded rather than only what this session did, which is what the web app does.
  //
  // `justMade` is the local record for the submission that just finished, used ONLY as a
  // fallback — when the fetch fails, or when the row isn't in the response yet (the write
  // hasn't landed). It's matched on the source text, the one field both sides agree on: a
  // judge0 ticket id and the server's numeric submission_id can never be matched up.
  const syncSubmissionHistory = async (
    targetPi: number,
    problemId: number,
    justMade?: SubmissionRecord,
  ): Promise<void> => {
    const testId = session.numericTestId;
    try {
      const subs = await codingAssessmentApi.getSubmissionHistory(testId, problemId);
      const next =
        justMade && !subs.some((s) => s.code === justMade.code) ? [justMade, ...subs] : subs;
      if (next.length > 0) dispatch(setSubmissions({ pi: targetPi, subs: next }));
    } catch {
      // The panel is a convenience — never interrupt a timed test over it. Keep the attempt
      // the student just made visible; the next Run/Submit re-read reconciles the rest.
      if (justMade) dispatch(addSubmission({ pi: targetPi, sub: justMade }));
    }
  };

  const handleRun = async () => {
    if (session.runningMode) return;
    const src = liveCodeRef.current;
    if (!src.trim()) {
      Alert.alert('No Code', 'Write your solution in the editor before running.');
      return;
    }
    dispatch(setCode({ pi, code: src }));
    const capturedPi = pi;
    dispatch(setRunning('run'));
    setTab('result');
    setCaseTab('result');
    const timeSpent = getTimeSpent();
    // API 3: fire-and-forget activity tracking
    codingAssessmentApi
      .trackActivity({
        testId: session.numericTestId,
        problemId: parseInt(prob.id, 10),
        actionType: 5,
        timeSpent,
      })
      .catch(() => {});
    try {
      // API 4: run. Sends submission_type 1 to MATCH THE WEB APP (verified against its
      // network trace — web sends 1 on Run and the backend echoes back "2" in the submitCode
      // response, so it remaps server-side). Don't "correct" this to 2 without checking the
      // web client first. Async via judge0 — resolves when the realtime `result` event lands
      // (or throws on the 90s timeout, caught below as a retryable failure).
      const result = await runCodeAndAwaitResult({
        testId: session.numericTestId,
        problemId: parseInt(prob.id, 10),
        language: JUDGE0_LANGUAGES[selectedLang],
        sourceCode: src,
        submissionType: 1,
      });
      dispatch(setResult({ pi: capturedPi, result: mapSubmitResult(result, 'run') }));
      // A Run is stored server-side like a Submit, so the list has a new row to pick up. No
      // `justMade` record: a Run isn't an attempt this session records on its own — if the
      // fetch fails there's simply nothing new to show until the next one.
      void syncSubmissionHistory(capturedPi, parseInt(prob.id, 10));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Run failed. Please try again.';
      Alert.alert('Run Failed', msg);
      dispatch(
        setResult({
          pi: capturedPi,
          result: { submitted: false, passed: 0, total: 0, mode: 'run' },
        }),
      );
    } finally {
      dispatch(setRunning(null));
    }
  };

  const handleSubmit = async () => {
    if (session.runningMode) return;
    const src = liveCodeRef.current;
    if (!src.trim()) {
      Alert.alert('No Code', 'Write your solution in the editor before submitting.');
      return;
    }
    dispatch(setCode({ pi, code: src }));
    const capturedPi = pi;
    dispatch(setRunning('submit'));
    setTab('result');
    setCaseTab('result');
    const timeSpent = getTimeSpent();
    // API 3: fire-and-forget activity tracking
    codingAssessmentApi
      .trackActivity({
        testId: session.numericTestId,
        problemId: parseInt(prob.id, 10),
        actionType: 6,
        timeSpent,
      })
      .catch(() => {});
    try {
      // API 4: full submit (submission_type=1), async via judge0.
      const result = await runCodeAndAwaitResult({
        testId: session.numericTestId,
        problemId: parseInt(prob.id, 10),
        language: JUDGE0_LANGUAGES[selectedLang],
        sourceCode: src,
        submissionType: 1,
      });
      const mapped = mapSubmitResult(result, 'submit');
      dispatch(setResult({ pi: capturedPi, result: mapped }));
      // Re-read the stored list, handing over the local record as the fallback (see
      // syncSubmissionHistory). This used to dispatch `addSubmission` unconditionally, which
      // is what made a submit show up twice once history loading existed.
      void syncSubmissionHistory(capturedPi, parseInt(prob.id, 10), {
        // Judge0 returns no numeric submission id, so key on the TICKET — it's unique per
        // run. Using `submissionId` here gave every judge0 submission the id "0", which
        // collided as a React key AND made expanding one attempt expand all of them.
        id: result.ticketId || String(result.submissionId),
        lang: selectedLang,
        passed: mapped.passed,
        total: mapped.total,
        verdict: mapped.verdict,
        runtimeMs: result.runtimeMs,
        memMb: result.memMb,
        code: src,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Submission failed. Please try again.';
      Alert.alert('Submission Failed', msg);
      dispatch(
        setResult({
          pi: capturedPi,
          result: { submitted: false, passed: 0, total: 0, mode: 'submit' },
        }),
      );
    } finally {
      dispatch(setRunning(null));
    }
  };

  /** Abandon the attempt WITHOUT submitting it: log the exit, drop the session, leave the module. */
  const leaveWithoutSubmitting = (): void => {
    endedRef.current = true;
    // API 3 — action_type 2 is "Tab switch / EXITED TEST", and this is the exit. Reported here
    // deliberately rather than left to ExamBanner's violation handler, which only sends it when
    // the guard happens to raise a tab-switch/backgrounded event: a clean leave raised none, so
    // the backend saw `interrupted_submission` with no exit row against the problem the student
    // was actually on. Fired BEFORE the navigation, with this problem's own time spent.
    codingAssessmentApi
      .trackActivity({
        testId: session.numericTestId,
        problemId: parseInt(prob.id, 10),
        actionType: 2,
        timeSpent: getTimeSpent(),
      })
      .catch(() => {});
    // NO updateTestSubmissionType here. `interrupted_submission` is a FINAL test-level
    // submission server-side (it publishes monitor.student_update{submitted}) — the web only
    // sends it for a security auto-submit, and its plain back/leave sends nothing. Sending it
    // here is what made "Leave without submitting" submit the assessment. The attempt stays
    // `inprogress`: re-enterable while attempts remain, finalised by the server timer otherwise.
    // Same as objective's "Leave test" (SUBMIT_ON_LEAVE = false).
    dispatch(clearSession());
    // getParent()?.goBack() (not goBack()), which only pops within this module's own stack and
    // lands back on Instructions instead of leaving the module — same fix as
    // CodingAssessmentResultScreen (SGC-19).
    navigation.getParent()?.goBack();
  };

  /**
   * "Leave without submitting" — warn FIRST when this is the student's final attempt.
   *
   * `attemptsRemaining === 1` counts the attempt in progress, so 1 means there is nothing after
   * this one: leaving now ends the assessment for good, with whatever is unsubmitted lost. On
   * any other attempt the action is recoverable, so it stays a single tap (SGC-23).
   *
   * The sheet is closed BEFORE the confirm is raised: it's a native <Modal>, and the shared
   * dialog host is a JS overlay, which renders BEHIND one. `requestAnimationFrame` lets the
   * dismissal commit first — the same ordering the curiosity module uses for its exit toast.
   */
  const handleLeaveWithoutSubmitting = (): void => {
    setEndSheetOpen(false);
    if (test.attemptsRemaining !== 1) {
      leaveWithoutSubmitting();
      return;
    }
    requestAnimationFrame(() =>
      showConfirm({
        title: 'This is your last attempt',
        message:
          'You have no attempts left after this one. If you leave now, your work will not be evaluated and you will not be able to enter this assessment again.',
        confirmText: 'Continue',
        cancelText: 'Cancel',
        destructive: true,
        onConfirm: leaveWithoutSubmitting,
      }),
    );
  };

  const handleRunCustom = async () => {
    if (session.runningMode) return;
    const input = session.customInputs[pi]?.trim() ?? '';
    if (!input) {
      Alert.alert('No Input', 'Enter your custom input before running.');
      return;
    }
    const src = liveCodeRef.current;
    if (!src.trim()) {
      Alert.alert('No Code', 'Write your solution in the editor before running.');
      return;
    }
    dispatch(setCode({ pi, code: src }));
    // What this run consumed — the Run button stays disabled until one of the two changes
    // (SGC-26). Kept per problem, so switching problems doesn't inherit another one's gate.
    lastCustomRun.current = { pi, input, code: src };
    const capturedPi = pi;
    dispatch(setRunning('custom'));
    setTab('result');
    setCaseTab('custom');
    const timeSpent = getTimeSpent();
    // API 3: fire-and-forget activity tracking
    codingAssessmentApi
      .trackActivity({
        testId: session.numericTestId,
        problemId: parseInt(prob.id, 10),
        actionType: 4,
        timeSpent,
      })
      .catch(() => {});
    try {
      // API 4: run custom input (submission_type=3), async via judge0.
      const result = await runCodeAndAwaitResult({
        testId: session.numericTestId,
        problemId: parseInt(prob.id, 10),
        language: JUDGE0_LANGUAGES[selectedLang],
        sourceCode: src,
        submissionType: 3,
        inputData: input,
      });
      const existing = session.results[capturedPi];
      dispatch(
        setResult({
          pi: capturedPi,
          result: {
            ...(existing ?? { submitted: false, passed: 0, total: 0, mode: 'custom' }),
            ...mapSubmitResult(result, 'custom', input),
          },
        }),
      );
      // A custom-input run is stored server-side like any other execution, and the web app
      // lists it — so re-read the history here too. No `justMade` record: the server's own row
      // is the only representation of a custom run this screen keeps.
      void syncSubmissionHistory(capturedPi, parseInt(prob.id, 10));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Run failed. Please try again.';
      Alert.alert('Run Failed', msg);
      const existing = session.results[capturedPi];
      dispatch(
        setResult({
          pi: capturedPi,
          result: {
            ...(existing ?? { submitted: false, passed: 0, total: 0, mode: 'custom' }),
            custom: { input, output: null, simulated: false, needsCode: false },
          },
        }),
      );
    } finally {
      dispatch(setRunning(null));
    }
  };

  const handleFinish = () => {
    endedRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);
    codingAssessmentApi
      .updateTestSubmissionType(session.numericTestId, 'user_submission')
      .catch(() => {});
    // Submitted, not Results — the student goes to Results via Activity Wall once
    // grading is actually done (mirrors stu-curiosity-assessment's flow).
    navigation.replace('CodingAssessmentSubmitted', {
      id,
      submittedCount,
      totalCount: test.problems.length,
    });
  };

  // Point the stable wrappers at this render's handlers so the memoized editor never
  // sees a changing callback identity (which would re-render it on every tick).
  cbRef.current = {
    run: handleRun,
    submit: handleSubmit,
    reset: handleReset,
    changeLang: handleSwitchLang,
  };

  const submittedCount = session.results.filter((r) => r?.submitted).length;

  const resultDot = (() => {
    const r = session.results[pi];
    if (!r?.submitted) return null;
    return (
      <View
        style={[
          testStyles.tabDot,
          { backgroundColor: r.total > 0 && r.passed === r.total ? T.success : T.warning },
        ]}
      />
    );
  })();

  return (
    // Kiosk (app-pin / screen-pin) is what actually forces the app fullscreen and blocks
    // leaving it — it must engage ONLY when this test LOCKS the app to itself
    // (proctoring_config.lock_tab), same rule as subjective/objective. `config={{}}` here
    // left `disableKiosk` unset (falsy), so kiosk engaged on EVERY test regardless of mode —
    // which is why open_book still forced fullscreen. `parseProctoringConfig` already forces
    // `lockTab` false whenever mode is open_book, so this alone fixes it for that mode; it also
    // keeps working correctly for a standard/monitored test that legitimately sets lock_tab.
    <ExamSessionGuard
      examId={id}
      candidateId={String(session.numericTestId)}
      config={{
        // A Custom test never sends lock_tab (the faculty form has no such toggle), so its
        // "Force fullscreen" is what asks for the lock there.
        disableKiosk: !(
          test.proctoringConfig?.lockTab ||
          ((test.proctoringConfig?.mode ?? '').toLowerCase() === 'custom' &&
            test.proctoringConfig?.forceFullscreen)
        ),
        // OPEN BOOK only → start NO detection monitors (no AI-app/network/accessibility/voice/
        // call-DND/Bluetooth-system/process/integrity/clipboard watching, and none of their native
        // permission prompts: iOS Bluetooth, DND, phone-state). NOTE: this keys off the `open_book`
        // MODE, NOT `!lockTab` like disableKiosk — a standard test can be unlocked yet still
        // monitored, so it must keep its monitors. Screenshot-block applies regardless.
        disableMonitoring: (test.proctoringConfig?.mode ?? '').toLowerCase() === 'open_book',
        onLockdownLost,
        onLockdownRestored,
        onCallStateChange,
        // Don't raise a kiosk pin prompt once the attempt is ending/navigating away — one
        // confirmed after we leave would pin the student on the Submitted screen (objective too).
        isExamEnding: isEnded,
      }}
    >
      <GuidedAccessExamMarker />
      <SafeAreaView style={testStyles.root} edges={['top', 'bottom']}>
        <ExamBanner
          testId={session.numericTestId}
          problemId={parseInt(prob.id, 10)}
          getTimeSpent={getTimeSpent}
          disableTabSwitch={test.proctoringConfig?.disableTabSwitch}
          allowCopyPaste={pasteAllowed}
          report={reportProctor}
          onTabSwitch={onTabSwitch}
          isEnded={isEnded}
          topInset={insets.top}
        />
        {/* Exam top bar */}
        <View style={testStyles.examTop}>
          <Touchable
            onPress={async () => {
              // Wait for the code editor's keyboard to fully close first — opening the
              // sheet while it's still hiding raced that animation against the editor's
              // height:'100%' reflow (KeyboardAvoidingView), corrupting the sheet's first
              // paint. dismiss() resolves only after keyboardDidHide (a no-op if already
              // closed), so this never adds a delay when there's nothing to dismiss.
              await KeyboardController.dismiss();
              setEndSheetOpen(true);
            }}
            style={testStyles.exitBtn}
          >
            <Icon name="x" size={16} color={T.danger} />
          </Touchable>
          <Touchable
            onPress={async () => {
              await KeyboardController.dismiss();
              setProbSheetOpen(true);
            }}
            style={testStyles.navBtn}
          >
            <View style={testStyles.navPill}>
              <Text style={testStyles.navPillTx}>
                {pi + 1}/{test.problems.length}
              </Text>
            </View>
            <Text style={testStyles.navTitle} numberOfLines={1}>
              {prob.title}
            </Text>
            <Icon name="chevD" size={14} color={T.muted} />
          </Touchable>
          <View style={[testStyles.timer, low && testStyles.timerLow]}>
            <Icon name="clock" size={12} color={low ? T.danger : T.muted} />
            <Text style={[testStyles.timerTx, low && testStyles.timerTxLow]}>
              {formatTime(secs)}
            </Text>
          </View>
        </View>

        {low && (
          <View style={testStyles.lowBar}>
            <Icon name="clock" size={14} color="#9A2A1E" />
            <Text style={testStyles.lowBarTx}>
              Less than a minute left — the test auto-submits at 0:00.
            </Text>
          </View>
        )}

        {/* Tabs */}
        <View style={testStyles.tabs}>
          {(['problem', 'code', 'result'] as TestTab[]).map((t_) => {
            const label = t_ === 'problem' ? 'Problem' : t_ === 'code' ? 'Code' : 'Result';
            const icon = t_ === 'problem' ? 'doc' : t_ === 'code' ? 'code' : 'terminal';
            return (
              <Touchable
                key={t_}
                onPress={() => {
                  // Leaving the Code tab unmounts the editor; flush its buffer so the
                  // typed code is restored (from initialValue) when we return.
                  if (tab === 'code') dispatch(setCode({ pi, code: liveCodeRef.current }));
                  setTab(t_);
                }}
                style={[testStyles.tabBtn, tab === t_ && testStyles.tabBtnOn]}
              >
                <Icon name={icon} size={14} color={tab === t_ ? T.ink : T.muted} />
                <Text style={[testStyles.tabTx, tab === t_ && testStyles.tabTxOn]}>{label}</Text>
                {t_ === 'result' && resultDot}
              </Touchable>
            );
          })}
        </View>

        {/* Tab content. `kbLift`, NOT `kbHeight` — see the note beside its definition. */}
        <View style={{ flex: 1, overflow: 'hidden', paddingBottom: kbLift }}>
          {tab === 'problem' && (
            <ProblemPane
              pi={pi}
              problem={prob}
              hintOpen={hintOpen}
              onToggleHint={() => setHintOpen((v) => !v)}
            />
          )}
          {tab === 'code' && (
            <CodePane
              key={`${pi}-${selectedLang}`}
              code={code}
              langs={test.languages as Language[]}
              selectedLang={selectedLang}
              running={session.runningMode !== null}
              // SGC-14 — drives the symbol strip above the keyboard. Changes only on
              // keyboard open/close, so it costs the memoized pane nothing while typing.
              keyboardUp={kbHeight > 0}
              onChangeCode={onChangeCodeStable}
              onChangeLang={onChangeLangStable}
              onReset={onResetStable}
              onRun={onRunStable}
              onSubmit={onSubmitStable}
              allowCopyPaste={pasteAllowed}
              clipboardText={clipboardText}
              onPasteBlocked={onPasteBlocked}
            />
          )}
          {tab === 'result' && (
            <ResultPane
              pi={pi}
              problem={{ ...prob, examples: prob.examples ?? [] }}
              session={session}
              caseTab={caseTab}
              openSubId={openSubId}
              onChangeCaseTab={setCaseTab}
              onChangeCustomInput={(v) => dispatch(setCustomInput({ pi, input: v }))}
              onRunCustom={handleRunCustom}
              // Compared against the LIVE buffer, not Redux: typing never reaches Redux until a
              // Run/Submit, so a Redux comparison would keep the button disabled after the
              // student edited their code. This screen re-renders on the countdown tick, so an
              // edit re-enables it within a second.
              customAlreadyRun={
                lastCustomRun.current !== null &&
                lastCustomRun.current.pi === pi &&
                lastCustomRun.current.input === (session.customInputs[pi]?.trim() ?? '') &&
                lastCustomRun.current.code === liveCodeRef.current
              }
              onUseExample={() => {
                const ex = prob.examples?.[0];
                if (ex) dispatch(setCustomInput({ pi, input: ex.in }));
              }}
              onToggleSub={(sid) => setOpenSubId((prev) => (prev === sid ? null : sid))}
            />
          )}
        </View>

        {/* Problem sheet overlay */}
        <Modal
          visible={probSheetOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setProbSheetOpen(false)}
        >
          <Touchable style={sheetStyles.overlay} onPress={() => setProbSheetOpen(false)}>
            <View style={sheetStyles.sheet} onStartShouldSetResponder={() => true}>
              <View style={sheetStyles.grab} />
              <View style={sheetStyles.sheetHeader}>
                <Text style={sheetStyles.sheetTitle}>All problems</Text>
                <Touchable onPress={() => setProbSheetOpen(false)} style={sheetStyles.closeBtn}>
                  <Icon name="x" size={15} color={T.muted} />
                </Touchable>
              </View>
              <View style={{ gap: 8 }}>
                {test.problems.map((p: Problem, i: number) => {
                  const r = session.results[i];
                  const done = r?.submitted;
                  const solved = done && r.total > 0 && r.passed === r.total;
                  const cur = i === pi;
                  return (
                    <Touchable
                      key={p.id}
                      onPress={() => {
                        // Persist the buffered code for the problem we're leaving.
                        dispatch(setCode({ pi, code: liveCodeRef.current }));
                        if (i !== pi) {
                          // API 3: fire-and-forget activity tracking — question change
                          // (action_type 3), so the faculty live monitor's current-question
                          // dots advance. Time spent is on the problem being LEFT.
                          codingAssessmentApi
                            .trackActivity({
                              testId: session.numericTestId,
                              problemId: parseInt(prob.id, 10),
                              actionType: 3,
                              timeSpent: getTimeSpent(),
                            })
                            .catch(() => {});
                        }
                        setPi(i);
                        problemStartTimeRef.current = Date.now();
                        setTab('problem');
                        setHintOpen(false);
                        setProbSheetOpen(false);
                      }}
                      style={[sheetStyles.probRow, cur && sheetStyles.probRowOn]}
                    >
                      <View
                        style={[
                          sheetStyles.probNum,
                          {
                            backgroundColor: solved
                              ? T.success
                              : done
                                ? T.warning
                                : cur
                                  ? T.primary
                                  : T.surfaceAlt,
                          },
                        ]}
                      >
                        {solved ? (
                          <Icon name="check" size={13} color="#fff" strokeWidth={2.4} />
                        ) : (
                          <Text
                            style={[
                              sheetStyles.probNumTx,
                              { color: solved || done || cur ? '#fff' : T.muted },
                            ]}
                          >
                            {i + 1}
                          </Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={sheetStyles.probTitle} numberOfLines={1}>
                          {p.title}
                        </Text>
                        <Text style={sheetStyles.probMeta}>
                          {p.difficulty} · {p.marks} pts{done ? ` · ${r.passed}/${r.total}` : ''}
                        </Text>
                      </View>
                      {done && (
                        <Text
                          style={[
                            sheetStyles.probDoneLabel,
                            { color: solved ? T.success : T.warning },
                          ]}
                        >
                          {solved ? 'Solved' : 'Partial'}
                        </Text>
                      )}
                      {!done && !cur && <Icon name="chevR" size={15} color={T.mutedSoft} />}
                    </Touchable>
                  );
                })}
              </View>
              <Touchable
                onPress={() => {
                  setProbSheetOpen(false);
                  setSubmitSheetOpen(true);
                }}
                style={sheetStyles.finishBtn}
              >
                <Icon name="arrowR" size={14} color="#fff" />
                <Text style={sheetStyles.finishBtnTx}>Finish &amp; submit</Text>
              </Touchable>
            </View>
          </Touchable>
        </Modal>

        {/* End test sheet */}
        <Modal
          visible={endSheetOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setEndSheetOpen(false)}
        >
          <Touchable style={sheetStyles.overlay} onPress={() => setEndSheetOpen(false)}>
            <View style={sheetStyles.sheet} onStartShouldSetResponder={() => true}>
              <View style={sheetStyles.grab} />
              <Text style={sheetStyles.sheetTitle}>End the test?</Text>
              <Text style={sheetStyles.sheetBody}>
                {"You've submitted"}{' '}
                <Text style={{ fontFamily: FONTS.sansBold }}>
                  {submittedCount} of {test.problems.length}
                </Text>{' '}
                {test.problems.length === 1 ? 'problem.' : 'problems.'}
                {submittedCount < test.problems.length && (
                  <Text style={{ color: T.warning }}>
                    {' '}
                    {test.problems.length - submittedCount} not yet submitted.
                  </Text>
                )}
              </Text>
              <View style={{ gap: 9, marginTop: 16 }}>
                <Touchable
                  onPress={() => {
                    setEndSheetOpen(false);
                    setSubmitSheetOpen(true);
                  }}
                  style={sheetStyles.primaryBtn}
                >
                  <Icon name="check" size={15} color="#fff" />
                  <Text style={sheetStyles.primaryBtnTx}>Submit &amp; end</Text>
                </Touchable>
                <Touchable
                  onPress={handleLeaveWithoutSubmitting}
                  style={[sheetStyles.ghostBtn, { borderColor: 'rgba(216,58,42,0.35)' }]}
                >
                  <Text style={[sheetStyles.ghostBtnTx, { color: T.danger }]}>
                    Leave without submitting
                  </Text>
                </Touchable>
                <Touchable onPress={() => setEndSheetOpen(false)} style={sheetStyles.ghostBtn}>
                  <Text style={sheetStyles.ghostBtnTx}>Keep coding</Text>
                </Touchable>
              </View>
            </View>
          </Touchable>
        </Modal>

        {/* Submit sheet */}
        <Modal
          visible={submitSheetOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setSubmitSheetOpen(false)}
        >
          <Touchable style={sheetStyles.overlay} onPress={() => setSubmitSheetOpen(false)}>
            <View style={sheetStyles.sheet} onStartShouldSetResponder={() => true}>
              <View style={sheetStyles.grab} />
              <Text style={sheetStyles.sheetTitle}>Submit the whole test?</Text>
              <Text style={sheetStyles.sheetBody}>
                {`${submittedCount} of ${test.problems.length} problem${
                  test.problems.length === 1 ? '' : 's'
                } submitted.`}
              </Text>
              <View style={{ gap: 7, marginVertical: 14 }}>
                {test.problems.map((p: Problem, i: number) => {
                  const r = session.results[i];
                  const done = r?.submitted;
                  return (
                    <View key={p.id} style={sheetStyles.submitProbRow}>
                      <View
                        style={[
                          sheetStyles.submitProbIcon,
                          { backgroundColor: done ? T.successSoft : T.warningSoft },
                        ]}
                      >
                        <Icon
                          name={done ? 'check' : 'x'}
                          size={done ? 11 : 10}
                          color={done ? T.success : T.warning}
                          strokeWidth={2.6}
                        />
                      </View>
                      <Text style={sheetStyles.submitProbTitle} numberOfLines={1}>
                        {p.title}
                      </Text>
                      <Text style={sheetStyles.submitProbMeta}>
                        {done ? `${r.passed}/${r.total}` : 'not submitted'}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <View style={{ flexDirection: 'row', gap: 9 }}>
                <Touchable
                  onPress={() => setSubmitSheetOpen(false)}
                  style={[sheetStyles.ghostBtn, { flex: 1 }]}
                >
                  <Text style={sheetStyles.ghostBtnTx}>Keep coding</Text>
                </Touchable>
                <Touchable onPress={handleFinish} style={[sheetStyles.primaryBtn, { flex: 1 }]}>
                  <Text style={sheetStyles.primaryBtnTx}>Submit now</Text>
                </Touchable>
              </View>
            </View>
          </Touchable>
        </Modal>
        {/* LOCKDOWN LOST (iOS Guided Access) — blocking, no dismiss; clears itself via
            onLockdownRestored. A plain absolute-fill overlay, never a native Modal (CLAUDE.md).
            ⚠️ Like every JS overlay it sits BELOW an open native-Modal sheet on this screen —
            it shows as soon as that sheet closes. */}
        {guidedAccessLost ? (
          <View style={testStyles.lockOverlay}>
            <View style={testStyles.lockCard}>
              <View style={testStyles.lockIcon}>
                <Icon name="shield" size={22} color={T.danger} />
              </View>
              <Text style={testStyles.lockTitle}>Test lock removed</Text>
              <Text style={testStyles.lockBody}>
                Guided Access was turned off. Triple-click the side button and tap Start to turn it
                back on — your test stays blocked until then. The timer keeps running.
              </Text>
              <View style={testStyles.lockGuide}>
                <GuidedAccessGuide variant="start" />
              </View>
            </View>
          </View>
        ) : null}
        {/* PHONE CALL — 'ringing' is dismissible via "Continue exam"; 'answered' is blocking
            (clears on IDLE) and was counted toward the tab-switch limit. Same overlay as objective;
            like the lock overlay above it sits below an open native-Modal sheet. */}
        {callPhase && !(callPhase === 'ringing' && ringDismissed) ? (
          <ExamCallOverlay
            phase={callPhase}
            onContinue={callPhase === 'ringing' ? () => setRingDismissed(true) : undefined}
          />
        ) : null}
      </SafeAreaView>
    </ExamSessionGuard>
  );
};

// ─── styles ──────────────────────────────────────────────────────────────────

const bannerStyles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    elevation: 20,
    backgroundColor: '#1E293B',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: '#F59E0B',
  },
  tx: {
    flex: 1,
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FONTS.sans,
  },
});

const testStyles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  // Guided Access lost overlay (iOS) — mirrors curiosity's lockOverlay.
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 60,
    backgroundColor: 'rgba(20,18,16,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  lockCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: T.surface,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
  },
  lockIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: T.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  lockTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink },
  lockBody: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
  },
  lockGuide: { alignSelf: 'stretch', marginTop: 14 },
  examTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  exitBtn: {
    width: 38,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(216,58,42,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  navPill: {
    backgroundColor: T.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  navPillTx: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.primaryInk },
  navTitle: { flex: 1, fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: T.surfaceAlt,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
  },
  timerLow: { backgroundColor: T.dangerSoft },
  timerTx: { fontFamily: FONTS.monoBold, fontSize: 13, color: T.ink },
  timerTxLow: { color: T.danger },
  lowBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: T.dangerSoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  lowBarTx: { fontSize: 12, fontFamily: FONTS.sansSemiBold, color: '#9A2A1E', flex: 1 },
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
  tabBtnOn: { backgroundColor: T.surface, borderBottomColor: T.primary },
  tabTx: { fontSize: 12.5, fontFamily: FONTS.sansSemiBold, color: T.muted },
  tabTxOn: { color: T.ink },
  tabDot: { width: 7, height: 7, borderRadius: 4 },
});

const paneStyles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 24 },
  probTitle: {
    fontSize: 17,
    fontFamily: FONTS.serif,
    color: T.ink,
    letterSpacing: -0.3,
    marginBottom: 9,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    marginBottom: 15,
  },
  diffPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 6 },
  diffTx: { fontSize: 10.5, fontFamily: FONTS.monoBold },
  topicTx: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  ptsTx: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.primaryInk, marginLeft: 'auto' },
  stmtTx: { fontSize: 14, color: T.ink, lineHeight: 22.4 },
  sectionLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 9,
  },
  exRow: {
    backgroundColor: T.surfaceAlt,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.lineSoft,
    padding: 11,
    marginBottom: 9,
  },
  exKey: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.mutedSoft, marginBottom: 6 },
  exLine: { fontSize: 12.5, fontFamily: FONTS.mono, color: T.ink, lineHeight: 20 },
  exK: { color: T.mutedSoft },
  exNote: { fontSize: 12, color: T.muted, marginTop: 6, lineHeight: 18 },
  bullet: { width: 5, height: 5, borderRadius: 3, backgroundColor: T.mutedSoft, marginTop: 8 },
  constraintTx: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  hintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: T.surfaceAlt,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    padding: 11,
    marginBottom: 0,
  },
  hintBtnTx: { flex: 1, fontSize: 12.5, fontFamily: FONTS.sansSemiBold, color: T.ink },
  hintBox: { marginTop: 9, backgroundColor: T.warningSoft, borderRadius: 11, padding: 12 },
  hintTx: { fontSize: 12.5, color: '#6B3F08', lineHeight: 19 },
});

const codeStyles = StyleSheet.create({
  pane: { flex: 1, backgroundColor: T.bg },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 13,
    paddingRight: 13,
    paddingVertical: 9,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  langScroll: { flex: 1 },
  langScrollContent: { gap: 7, alignItems: 'center' as const, paddingRight: 4 },
  langChip: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  langChipOn: { backgroundColor: T.primaryInk, borderColor: T.primaryInk },
  langChipTx: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.muted, fontWeight: '600' },
  langChipTxOn: { color: '#fff' },
  hiddenNote: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    marginLeft: 8,
    flexShrink: 0,
  },
  // SGC-15 — the gap around the editor. 14px sides + a 10px top gap under the language row
  // are GoCode's numbers (`editorWrap`), and like GoCode the bottom sits flush against the
  // action bar. `pane`'s cream shows through, so the dark panel reads as a card on the page.
  edPad: { flex: 1, paddingHorizontal: 14, paddingTop: 10 },
  // Radius 12 as on GoCode's `DarkCode` panel. No border: GoCode's is #2A2733 on a #1E1B26
  // fill — invisible at a glance — so only the radius is doing visible work here.
  edPanel: { flex: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: T.editorBg },
  edWrap: { flex: 1, backgroundColor: T.editorBg, overflow: 'hidden' },
  gutter: {
    paddingVertical: 12,
    paddingHorizontal: 9,
    backgroundColor: 'rgba(255,255,255,0.03)',
    minWidth: 34,
  },
  lineNum: {
    fontSize: 12,
    fontFamily: FONTS.mono,
    color: '#5d5870',
    lineHeight: 19.375,
    textAlign: 'right',
  },
  editor: {
    color: T.editorInk,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 19.375,
    paddingTop: 12,
    paddingBottom: 16,
    paddingHorizontal: 12,
  },
  editorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    color: 'transparent',
    backgroundColor: 'transparent',
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 19.375,
    paddingTop: 12,
    paddingBottom: 16,
    paddingHorizontal: 12,
  },
  acts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  iconBtn: {
    width: 38,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBtn: {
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
  ghostBtnTx: { fontSize: 13.5, fontFamily: FONTS.sansSemiBold, color: T.ink },
  primaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: T.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  primaryBtnTx: { fontSize: 13.5, fontFamily: FONTS.sansSemiBold, color: '#fff' },
  btnDim: { opacity: 0.6 },
  tooltip: {
    position: 'absolute',
    bottom: 44,
    left: -4,
    width: 58,
    backgroundColor: '#1C1A22',
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    zIndex: 100,
    alignItems: 'center',
  },
  tooltipTx: { fontSize: 11, fontFamily: FONTS.sans, color: '#fff' },
});

const resStyles = StyleSheet.create({
  subTabs: { flexDirection: 'row', gap: 7, paddingHorizontal: 13, paddingTop: 11 },
  subTab: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  subTabOn: { backgroundColor: T.primarySoft, borderColor: 'transparent' },
  subTabTx: { fontSize: 11.5, fontFamily: FONTS.sansSemiBold, color: T.muted },
  subTabTxOn: { color: T.primaryInk },
  dot: { width: 7, height: 7, borderRadius: 4 },
  runningTx: { fontSize: 12.5, fontFamily: FONTS.mono, color: T.primaryInk },
  emptyTx: { fontSize: 12.5, fontFamily: FONTS.mono, color: T.mutedSoft, lineHeight: 19 },
  resultHeading: { fontSize: 13.5, fontFamily: FONTS.sansBold, marginBottom: 11 },
  tGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 9 },
  tCell: { width: 18, height: 18, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  tCellSm: {
    width: 15,
    height: 15,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passedNote: { fontSize: 11.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  // Compiler/runtime output — monospaced on a tinted danger surface, horizontally
  // scrollable so long compiler lines aren't wrapped into noise.
  errorBox: {
    marginTop: 10,
    maxHeight: 140,
    borderRadius: 10,
    backgroundColor: T.dangerSoft,
  },
  errorText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    lineHeight: 17,
    color: T.danger,
    padding: 11,
  },
  metaRow: { flexDirection: 'row', gap: 26, marginTop: 14 },
  metaLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  metaValue: { fontSize: 15, fontFamily: FONTS.monoBold, color: T.ink, marginTop: 3 },
  hiddenNote: { fontSize: 11, color: T.mutedSoft, marginTop: 12, lineHeight: 16 },
  sectionLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  customLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  useExTx: { fontSize: 11, fontFamily: FONTS.sansBold, color: T.primaryInk },
  customTA: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    padding: 10,
    minHeight: 70,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    color: T.ink,
    backgroundColor: T.surface,
    textAlignVertical: 'top',
  },
  runCustomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 38,
    borderRadius: 12,
    backgroundColor: T.primary,
    marginTop: 10,
  },
  runCustomTx: { fontSize: 13, fontFamily: FONTS.sansSemiBold, color: '#fff' },
  btnDim: { opacity: 0.5 },
  customNote: { fontSize: 11, color: T.mutedSoft, marginTop: 8, lineHeight: 16 },
  outBox: {
    fontFamily: FONTS.mono,
    backgroundColor: T.surfaceAlt,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.lineSoft,
    padding: 9,
    marginTop: 5,
    marginBottom: 5,
  },
  outTx: { fontFamily: FONTS.mono, fontSize: 12.5, color: T.ink },
  noSubsCenter: { alignItems: 'center', paddingVertical: 34, paddingHorizontal: 10 },
  noSubsIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 11,
  },
  noSubsTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 3 },
  noSubsBody: { fontSize: 12, color: T.muted, textAlign: 'center', lineHeight: 18 },
  subCard: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 9,
    backgroundColor: T.surface,
  },
  subCardOpen: { borderColor: T.primary },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11 },
  subIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subStatus: { fontSize: 13, fontFamily: FONTS.sansBold },
  subMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  subScore: { fontFamily: FONTS.monoBold, fontSize: 12.5, color: T.ink },
  subExpanded: {
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    backgroundColor: T.surfaceAlt,
    padding: 12,
  },
  // The panel owns the fill and the radius so the clamped scroller and the "View full code"
  // footer read as ONE block.
  codePanel: { backgroundColor: T.editorBg, borderRadius: 9, overflow: 'hidden' },
  codeClamped: { maxHeight: COLLAPSED_CODE_LINES * CODE_LINE_H + CODE_PAD_V * 2 },
  codeMore: {
    paddingVertical: 8,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  codeMoreTx: { fontFamily: FONTS.sansSemiBold, fontSize: 11.5, color: T.editorInk },
  codeBlockTx: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: T.editorInk,
    lineHeight: 17,
    paddingVertical: 11,
  },
});

const tcStyles = StyleSheet.create({
  submitLoadingBox: {
    alignItems: 'center',
    paddingVertical: 48,
    gap: 16,
  },
  loadingTx: {
    fontSize: 14,
    fontFamily: FONTS.sans,
    color: T.muted,
    textAlign: 'center',
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  gridCell: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tcRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  tcStatusBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  tcLabel: {
    fontSize: 11,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    marginBottom: 3,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  tcDetail: {
    fontSize: 12.5,
    fontFamily: FONTS.mono,
    color: T.ink,
    lineHeight: 18,
  },
  tcKey: {
    color: T.mutedSoft,
  },
});

const sheetStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    paddingBottom: 28,
    maxHeight: '82%',
  },
  grab: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 18, fontFamily: FONTS.serif, color: T.ink },
  sheetBody: { fontSize: 12.5, color: T.muted, marginTop: 5, lineHeight: 19 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  probRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  probRowOn: { borderColor: T.primary, backgroundColor: T.primarySoft },
  probNum: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  probNumTx: { fontFamily: FONTS.monoBold, fontSize: 12 },
  probTitle: { fontSize: 13, fontFamily: FONTS.sansSemiBold, color: T.ink },
  probMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 1 },
  probDoneLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold },
  finishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 46,
    backgroundColor: T.primary,
    borderRadius: 12,
    marginTop: 14,
  },
  finishBtnTx: { fontSize: 14, fontFamily: FONTS.sansSemiBold, color: '#fff' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 46,
    borderRadius: 12,
    backgroundColor: T.primary,
  },
  primaryBtnTx: { fontSize: 14, fontFamily: FONTS.sansSemiBold, color: '#fff' },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  ghostBtnTx: { fontSize: 14, fontFamily: FONTS.sansSemiBold, color: T.ink },
  submitProbRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  submitProbIcon: {
    width: 18,
    height: 18,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitProbTitle: { flex: 1, fontSize: 12.5, color: T.ink },
  submitProbMeta: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
});
