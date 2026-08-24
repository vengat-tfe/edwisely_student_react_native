// The in-app coding test: timed editor, run/submit, problem navigation.
// All mutable test state (codes, results, langs, timer) lives in Redux.
import { memo, useCallback, useEffect, useRef, useState } from 'react';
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
  View,
} from 'react-native';
// Used only for its imperative dismiss() (resolves after keyboardDidHide) before
// opening a bottom-sheet Modal — NOT its KeyboardAvoidingView, which toggles the
// Activity's windowSoftInputMode globally and corrupted every <Modal> sheet's size
// on this screen once the editor's keyboard had shown at least once.
import { KeyboardController } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import CodeEditor, { CodeEditorSyntaxStyles } from '@rivascva/react-native-code-editor';
import { ExamSessionGuard, useExamSession } from 'react-native-exam-guard';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';

import {
  EmptyState,
  Loader,
  Screen,
  SymbolBar,
  Touchable,
  type FacultyEndedVariant,
} from '@core/components';
import { useTranslation } from '@core/i18n';
import { useRealtimeSubscription } from '@core/realtime';
import { logger, showToast } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { useAppDispatch, useAppSelector } from '@store/hooks';

import {
  CodeMirror6Editor,
  type CodeMirror6Handle,
  type CodeMirrorLanguage,
} from '../components/CodeMirror6Editor';
import { Icon } from '../components/icons';
import { codingAssessmentKeys, useCodingAssessmentDetail } from '../hooks/useCodingAssessment';
import {
  JUDGE0_LANGUAGES,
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

// Upright syntax theme: the code editor overlays a TRANSPARENT (upright) TextInput on
// top of the syntax-highlighted layer. atomOneDark renders comments/quotes in ITALIC,
// whose glyph advances differ from the upright input on Android — so on a comment line
// (e.g. `// Your solution here`) a tap lands on the wrong character and edits corrupt the
// wrong text. Upright code lines align 1:1 and work fine. Stripping `fontStyle: italic`
// keeps the highlighter metrically identical to the input, so taps/caret land correctly.
const UPRIGHT_SYNTAX_STYLE = Object.fromEntries(
  Object.entries(CodeEditorSyntaxStyles.atomOneDark).map(([key, val]) => [
    key,
    val && typeof val === 'object' && (val as { fontStyle?: string }).fontStyle
      ? { ...val, fontStyle: 'normal' as const }
      : val,
  ]),
) as typeof CodeEditorSyntaxStyles.atomOneDark;

// ─── helpers ────────────────────────────────────────────────────────────────

// ─── sub-components (defined outside to avoid remounting on parent re-render) ─

// Split by what each test's own proctoring_config can turn off — matches getTestDetails'
// disable_tab_switch / disable_copy_paste flags (see ExamBanner below). Violations with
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
  disableCopyPaste?: boolean;
}

const ExamBanner = ({
  testId,
  problemId,
  getTimeSpent,
  disableTabSwitch,
  disableCopyPaste,
}: ExamBannerProps) => {
  const { violations } = useExamSession();
  const [message, setMessage] = useState('');
  const slideY = useRef(new Animated.Value(-80)).current;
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

  useEffect(() => {
    if (!violations.length) return;
    const latest = violations[violations.length - 1];
    if (!latest) return;
    if (latest.id === lastViolId.current) return;
    const isTabSwitch = TAB_SWITCH_VIOLATIONS.has(latest.type);
    const isCopyPaste = COPY_PASTE_VIOLATIONS.has(latest.type);
    if (!isTabSwitch && !isCopyPaste && !ALWAYS_WATCHED_VIOLATIONS.has(latest.type)) return;
    if (isTabSwitch && disableTabSwitch) return;
    if (isCopyPaste && disableCopyPaste) return;
    // Kiosk pin-prompt grace: don't track the self-inflicted APP_BACKGROUNDED as a tab switch.
    if (isTabSwitch && !armed.current) {
      lastViolId.current = latest.id;
      return;
    }

    lastViolId.current = latest.id;
    setMessage(VIOLATION_MESSAGES[latest.type] ?? 'Warning: Violation detected.');

    // API 3: fire-and-forget activity tracking — tab switch / exited test
    // (action_type 2), so the faculty live monitor flips this student to "flagged".
    codingAssessmentApi
      .trackActivity({ testId, problemId, actionType: 2, timeSpent: getTimeSpent() })
      .catch(() => {});

    Animated.spring(slideY, {
      toValue: 0,
      useNativeDriver: true,
      tension: 120,
      friction: 9,
    }).start();

    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    dismissTimer.current = setTimeout(() => {
      Animated.timing(slideY, {
        toValue: -80,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }, 4000);
  }, [violations, slideY, testId, problemId, getTimeSpent, disableTabSwitch, disableCopyPaste]);

  return (
    <Animated.View
      style={[bannerStyles.wrap, { transform: [{ translateY: slideY }] }]}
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

const LANG_TO_HIGHLIGHT = {
  JavaScript: 'javascript',
  Python: 'python',
  Java: 'java',
  'C++': 'cpp',
  C: 'c',
} as const;

/**
 * SGC-18 — WHICH EDITOR the Code tab renders in the black panel. Everything else on this screen
 * (language chips, Run/Submit, symbol bar, timer, proctoring, result panes) is identical either
 * way; only the editing surface swaps.
 *
 *   true  → CodeMirror 6 in a WebView (`components/CodeMirror6`). The editor owns the document,
 *           caret and painting in one place, so the caret can't drift from the glyphs.
 *   false → `@rivascva/react-native-code-editor`, the original: a transparent TextInput over a
 *           syntax-highlighted layer, kept working with the vendored patch + UPRIGHT_SYNTAX_STYLE.
 *
 * ⚠️ The CodeMirror page currently loads CodeMirror from a CDN, so it needs network on first
 * mount — fine for evaluating it, NOT shippable. See the note at the top of `editorHtml.ts`.
 *
 * Typed `boolean`, not inferred, so flipping it doesn't make the other branch unreachable code.
 */
const USE_CODEMIRROR6: boolean = true;

/** Our language labels → the CodeMirror page's language ids (it maps `c` onto lang-cpp). */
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
  // From getTestDetails' proctoring_config.disable_copy_paste — an open-book test
  // genuinely allows pasting in reference material, not just stops flagging it.
  allowCopyPaste?: boolean;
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
  keyboardUp,
}: CodePaneProps) {
  const [showResetTip, setShowResetTip] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  // SGC-14 — inserting a symbol at the caret needs three things the editor doesn't give up by
  // default: the live text, the caret, and a way to write text back. The live text is mirrored
  // here (the editor is uncontrolled while typing — that's what keeps the caret glued to the
  // glyphs); the caret comes from `onSelectionChange`; and the write goes through the `value`
  // prop, which the vendored patch applies ONLY when it differs from what the editor holds, so
  // typing is untouched.
  const liveRef = useRef(code);
  const caret = useRef({ start: code.length, end: code.length });
  const [external, setExternal] = useState(code);
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  // SGC-18 — the CodeMirror editor is driven imperatively (it owns the document), so it needs a
  // handle rather than value/selection props. Unused on the RN-editor path.
  const cmRef = useRef<CodeMirror6Handle>(null);

  // The parent replaced the source (Reset, or a flush of this very text) — adopt it so a later
  // insert splices against what's actually on screen.
  useEffect(() => {
    liveRef.current = code;
    setExternal(code);
    if (USE_CODEMIRROR6) cmRef.current?.setValue(code);
  }, [code]);

  const handleChange = (v: string): void => {
    liveRef.current = v;
    onChangeCode(v);
  };

  const insert = (token: string): void => {
    // CodeMirror owns its own document and caret, so the splice happens in the page. None of
    // the mirrored-text/caret bookkeeping below applies to it.
    if (USE_CODEMIRROR6) {
      cmRef.current?.insert(token);
      return;
    }
    const cur = liveRef.current;
    const { start, end } = caret.current;
    const next = cur.slice(0, start) + token + cur.slice(end);
    const pos = start + token.length;
    liveRef.current = next;
    onChangeCode(next);
    setExternal(next);
    caret.current = { start: pos, end: pos };
    // Controlled for ONE render to move the caret, then released below so the native caret
    // stands on its own again (a permanently-controlled selection fights every keystroke).
    setSelection({ start: pos, end: pos });
  };

  return (
    <View style={codeStyles.pane}>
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
              <Text style={[codeStyles.langChipTx, selectedLang === l && codeStyles.langChipTxOn]}>
                {l}
              </Text>
            </Touchable>
          ))}
        </ScrollView>
      </View>
      {/* SGC-15 — the editor is inset from the screen edges and rounded, instead of running
          full-bleed into them (geometry from GoCode's `editorWrap` + `DarkCode`'s panel, so
          both editors sit in the page the same way). `overflow: 'hidden'` is what makes the
          radius clip the editor's own dark background and gutter. */}
      <View style={codeStyles.edPad}>
        <View style={codeStyles.edPanel}>
          {USE_CODEMIRROR6 ? (
            <CodeMirror6Editor
              ref={cmRef}
              // Seeds the document once; every later change is pushed over the bridge (the
              // `code` effect above), so the page is never rebuilt mid-test.
              initialValue={code}
              language={LANG_TO_CODEMIRROR[selectedLang] ?? 'javascript'}
              allowPaste={!!allowCopyPaste}
              // Same type scale as the RN editor, so the two are visually comparable.
              fontSize={13}
              lineHeight={20}
              onChange={handleChange}
              onPasteBlocked={
                allowCopyPaste ? undefined : () => showToast('Pasting is disabled during the test')
              }
            />
          ) : (
            <CodeEditor
              key={resetKey}
              language={LANG_TO_HIGHLIGHT[selectedLang] ?? 'javascript'}
              syntaxStyle={UPRIGHT_SYNTAX_STYLE}
              showLineNumbers
              initialValue={code}
              onChange={handleChange}
              // SGC-14 — vendored-patch props (patches/@rivascva+react-native-code-editor…): `value`
              // lets the symbol bar write at the caret without remounting the editor, and
              // `selection`/`onSelectionChange` are how the caret is read and moved.
              value={external}
              selection={selection}
              onSelectionChange={(s) => {
                caret.current = s;
                // Release the controlled selection once the native input reports its own.
                setSelection((cur) => (cur ? undefined : cur));
              }}
              // Anti-cheating: no copy/cut/paste/select-all bubble during a timed test —
              // unless this specific test's proctoring_config allows it (open-book).
              contextMenuHidden={!allowCopyPaste}
              // Catches paste routes contextMenuHidden can't reach (e.g. the keyboard's
              // own clipboard-suggestion strip).
              onPasteBlocked={
                allowCopyPaste ? undefined : () => showToast('Pasting is disabled during the test')
              }
              style={{
                fontSize: 13,
                backgroundColor: T.editorBg,
                padding: 4,
                fontFamily: FONTS.mono,
                // '100%' (not a JS-measured onLayout height) so Yoga resizes it in the
                // same native layout pass as the parent's keyboard-driven paddingBottom
                // animation — a React-state round trip lagged a frame behind, flashing a
                // gap between the editor and the action bar while the keyboard opened/closed.
                height: '100%',
                inputLineHeight: 20,
                highlighterLineHeight: 20,
              }}
            />
          )}
        </View>
      </View>
      <View style={codeStyles.acts}>
        <View>
          <Pressable
            onPress={() => {
              onReset();
              // `resetKey` remounts the RN editor, which is how THAT path re-seeds itself from
              // `code`. CodeMirror can't rely on the `code` effect alone: typing never reaches
              // Redux (liveCodeRef), so after "type then Reset" the prop is ALREADY the starter
              // and the effect wouldn't fire — the typed text would survive its own reset. Push
              // it explicitly. Harmless when a Run/Submit did flush: the effect then re-pushes.
              if (USE_CODEMIRROR6) cmRef.current?.setValue(code);
              setResetKey((k) => k + 1);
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
          onHideKeyboard={() => {
            Keyboard.dismiss();
            cmRef.current?.blur();
          }}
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

const ResultPane = ({
  pi,
  problem,
  session,
  caseTab,
  openSubId,
  onChangeCaseTab,
  onChangeCustomInput,
  onRunCustom,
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
              disabled={!!session.runningMode || !customInput.trim()}
              style={[
                resStyles.runCustomBtn,
                (!!session.runningMode || !customInput.trim()) && resStyles.btnDim,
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
                        <ScrollView
                          horizontal
                          style={resStyles.codeBlock}
                          contentContainerStyle={{ paddingHorizontal: 12 }}
                        >
                          <Text style={resStyles.codeBlockTx}>{sub.code}</Text>
                        </ScrollView>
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

  // ── Prior submissions (SGC-16) ────────────────────────────────────────────────
  // The Submissions panel reads Redux, and initSession seeds it EMPTY — so a resumed attempt
  // (or any re-entry after the app was closed) read "No submissions yet" while the server had
  // rows all along. Load them ONCE per problem, the first time that problem is opened: the
  // panel keeps its "never re-fetches" property, and a Submit made later just prepends.
  //
  // Keyed on the problem ID, not the index, so the guard survives a problem-list reorder. A
  // failed load is silent (a history the student can live without must not interrupt a timed
  // test) but un-marks itself, so simply reopening the problem retries.
  const historyLoadedRef = useRef(new Set<number>());
  useEffect(() => {
    const testId = session?.numericTestId;
    const problem = test?.problems[pi];
    const problemId = problem ? parseInt(problem.id, 10) : NaN;
    if (!testId || !problemId || historyLoadedRef.current.has(problemId)) return;
    historyLoadedRef.current.add(problemId);
    codingAssessmentApi
      .getSubmissionHistory(testId, problemId)
      .then((subs) => {
        if (subs.length > 0) dispatch(hydrateSubmissions({ pi, subs }));
      })
      .catch(() => {
        historyLoadedRef.current.delete(problemId);
      });
  }, [test?.problems, pi, session?.numericTestId, dispatch]);

  // Auto-navigate when timer hits 0 — Submitted, not Results, same as a manual
  // finish (mirrors stu-curiosity-assessment's flow). Reads counts off `session.
  // results` (sized to the problem count from initSession) rather than `test`,
  // which isn't guaranteed loaded yet this early in the render.
  useEffect(() => {
    if (session?.autoSubmitted) {
      if (timerRef.current) clearInterval(timerRef.current);
      codingAssessmentApi
        .updateTestSubmissionType(session.numericTestId, 'timeout_submission')
        .catch(() => {});
      navigation.replace('CodingAssessmentSubmitted', {
        id,
        submittedCount: session.results.filter((r) => r?.submitted).length,
        totalCount: session.results.length,
      });
    }
  }, [session?.autoSubmitted, session?.numericTestId, session?.results, navigation, id]);

  // ── Faculty control events over Centrifugo (receive-only — every write still
  // goes through REST; see HANDOFF_CODING_REALTIME.md + REALTIME.md) ───────────
  // Mirrors the `subjective` module's realtime wiring (the only other module on
  // this seam today), which is the actual working reference — not just the doc.
  const qc = useQueryClient();
  const reconcile = useCallback(() => {
    // A missed/out-of-order critical event — REST is truth, so silently resync
    // (getTestDetails' `remaining_time_seconds` etc.) rather than guess.
    void qc.invalidateQueries({ queryKey: codingAssessmentKeys.detail(id) });
  }, [qc, id]);

  // `submissionType` is explicit per call site — HANDOFF_CODING_REALTIME.md specifies
  // `timeout_submission` for a faculty end/force-submit (matching the web contract
  // literally); `student_removed` isn't given a type in the doc, so `interrupted_submission`
  // is used there as the closest fit (same reasoning as "Leave without submitting").
  const forceFacultyEnd = useCallback(
    (message: string, submissionType: TestSubmissionType, variant: FacultyEndedVariant) => {
      if (timerRef.current) clearInterval(timerRef.current);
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
    [session?.numericTestId, session?.results, navigation, id],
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
            if (myUserId != null && ids.includes(myUserId)) {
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
    // Restore this problem's own saved code for the target language, if any,
    // instead of always resetting to the starter template.
    const nextCode = session.codes[pi]?.[lang] ?? prob.starter?.[lang] ?? '';
    liveCodeRef.current = nextCode;
    dispatch(setLang({ pi, lang }));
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
      config={{ disableKiosk: !test.proctoringConfig?.lockTab }}
    >
      <SafeAreaView style={testStyles.root} edges={['top', 'bottom']}>
        <ExamBanner
          testId={session.numericTestId}
          problemId={parseInt(prob.id, 10)}
          getTimeSpent={getTimeSpent}
          disableTabSwitch={test.proctoringConfig?.disableTabSwitch}
          disableCopyPaste={test.proctoringConfig?.disableCopyPaste}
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

        {/* Tab content */}
        <View style={{ flex: 1, overflow: 'hidden', paddingBottom: kbHeight }}>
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
              allowCopyPaste={test.proctoringConfig?.disableCopyPaste}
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
                  onPress={() => {
                    setEndSheetOpen(false);
                    codingAssessmentApi
                      .updateTestSubmissionType(session.numericTestId, 'interrupted_submission')
                      .catch(() => {});
                    dispatch(clearSession());
                    // getParent()?.goBack() (not goBack()), which only pops within this
                    // module's own stack and lands back on Instructions instead of
                    // leaving the module — same fix as CodingAssessmentResultScreen (SGC-19).
                    navigation.getParent()?.goBack();
                  }}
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
  codeBlock: { backgroundColor: T.editorBg, borderRadius: 9, marginTop: 0, maxHeight: 200 },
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
