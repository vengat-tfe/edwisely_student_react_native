// Coding solve flow — the prototype's CodingSolve layout, wired to the real API
// (getCodingChallengeDetailData + judge0 submitCode/getSubmissionStatus).
//
// Phase 1 shows the problem; "Solve" opens a full-screen editor (phase 2) with a
// problem peek drawer, Run with custom input, Submit, and an attempts sheet.
//
// What the backend contract dictates here (CHALLENGES_MOBILE_HANDOFF):
//  • Grading is ASYNCHRONOUS — submit returns a ticket and the result arrives over
//    Centrifugo. `runCodeAndAwaitResult` hides that; this screen just awaits it.
//  • RUN (`submission_type: 1`) is "run with custom input": ungraded, unlimited, and
//    it returns STDOUT for the stdin you supply — NOT a test-case verdict. So Run has
//    its own input sheet and its own result view.
//  • SUBMIT (`submission_type: 3`) is graded and allowed ONCE per challenge. A second
//    one is a 409, so after a submit (or when the challenge arrives `is_attempted`)
//    the editor is read-only and the stored submission is what's shown.
//  • Points are a flat 20 max — round(20 × %passed). Every XP label reads from the
//    payload rather than the old hard-coded 80.
//  • A wrong answer still adds to the streak; a grader failure does NOT use up the
//    attempt, so a 502/503/429 leaves Submit enabled.
//
// ⚠️ All three sheets here are ABSOLUTE-FILL OVERLAYS, not native `Modal`s (CLAUDE.md).
// Two reasons: a root `Modal` renders inconsistently over react-native-screens on the
// New Arch, and — more concretely here — JS overlays render BELOW a native Modal, so a
// native-Modal results sheet would have hidden the <Celebration> that fires on an
// all-tests-passed submit.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CodeMirrorEditor,
  Loader,
  RichHtml,
  Touchable,
  type CodeMirrorEditorHandle,
  type CodeMirrorTheme,
} from '@core/components';
import { ensureOnline, showAlert, showToast } from '@core/utils';

import { Celebration, Chip, PageHeader, PrimaryButton } from '../components';
import { execMeta } from '../format';
import { useCodingDetail, useInvalidateAfterCodingSubmit } from '../hooks/useChallenges';
import { Icon } from '../Icons';
import { serverMessage } from '../services/challengesApi';
import { runCodeAndAwaitResult } from '../services/judge0Execution';
import { EDITOR, FONTS, ORANGE, ST, T, TEAL } from '../theme';
import type {
  ChallengesStackParamList,
  CodingDetailVM,
  CodingLangVM,
  CodingTestResultVM,
  Judge0ResultVM,
} from '../types';

const tone = TEAL;

/** `time_spent` is validated 0–54000 seconds server-side (handoff §3.1). */
const MAX_TIME_SPENT = 54_000;

const EDITOR_THEME: CodeMirrorTheme = {
  background: EDITOR.bg,
  text: EDITOR.text,
  gutter: EDITOR.gutterBg,
  lineNumber: EDITOR.gutter,
  caret: EDITOR.text,
  selection: 'rgba(154,106,168,0.35)',
  muted: EDITOR.label,
  accent: tone.solid,
};

const RICH_FONTS = {
  sans: FONTS.sans,
  bold: FONTS.sansBold,
  mono: FONTS.mono,
  monoBold: FONTS.monoBold,
};
const RICH_COLORS = {
  ink: T.ink,
  muted: T.muted,
  primary: tone.solid,
  line: T.line,
  surfaceAlt: T.surfaceAlt,
};

/** Faculty-authored text may be plain or HTML. Only the HTML path pays for RichHtml. */
const looksLikeHtml = (s: string): boolean => /<\/?[a-z][\s\S]*>/i.test(s);

/** One row in the attempts sheet. Unifies the stored graded submission (from the detail
 *  payload) with this session's runs/submit, which arrive as judge0 results. */
interface AttemptVM {
  id: string;
  kind: 'run' | 'submit';
  at: string;
  code: string;
  lang: string;
  verdict: string;
  passed: number;
  total: number;
  points: number | null;
  ms: number | null;
  memory: number | null;
  allPassed: boolean;
  tests: CodingTestResultVM[];
  output: string | null;
  error: string | null;
}

const attemptFromResult = (
  r: Judge0ResultVM,
  code: string,
  lang: string,
  seq: number,
): AttemptVM => ({
  id: `${r.submissionType === 1 ? 'run' : 'sub'}-${r.ticketId || seq}`,
  kind: r.submissionType === 1 ? 'run' : 'submit',
  at: 'Just now',
  code,
  lang,
  verdict: r.verdict,
  passed: r.passed,
  total: r.total,
  points: r.submissionType === 1 ? null : r.points,
  ms: r.ms,
  memory: r.memory,
  allPassed: r.allPassed,
  tests: r.tests,
  output: r.output,
  error: r.error ?? r.cmpinfo,
});

// ── Problem statement body (shared by phase 1 + the peek drawer) ──
const ProblemBody = ({
  d,
  showHint,
  setShowHint,
}: {
  d: CodingDetailVM;
  showHint: boolean;
  setShowHint: (f: (v: boolean) => boolean) => void;
}): JSX.Element => (
  <View style={{ gap: 15 }}>
    <View style={styles.chipRow}>
      {d.topic ? (
        <Chip bg={tone.soft} color={tone.ink} mono>
          {d.topic}
        </Chip>
      ) : null}
      <Chip bg={T.surfaceAlt} color={T.muted} mono>
        {d.difficulty}
      </Chip>
      <Chip
        bg={ORANGE.soft}
        color={ORANGE.ink}
        mono
        icon={<Icon.zap size={10} color={ORANGE.ink} />}
      >
        +{d.xp} XP
      </Chip>
      {d.participants > 0 ? (
        <Chip
          bg={T.surfaceAlt}
          color={T.muted}
          mono
          icon={<Icon.users size={10} color={T.mutedSoft} />}
        >
          {d.participants} solved
        </Chip>
      ) : null}
    </View>
    <View>
      <Text style={styles.sectionLabel}>PROBLEM STATEMENT</Text>
      {/* Faculty HTML renders on the NATIVE RichHtml path — never a WebView (CLAUDE.md:
          only LaTeX earns a WebView, and a problem statement is plain rich text). */}
      {looksLikeHtml(d.description) ? (
        <RichHtml
          html={d.description}
          fonts={RICH_FONTS}
          colors={RICH_COLORS}
          textStyle={styles.problemText}
        />
      ) : (
        <Text style={styles.problemText}>{d.description}</Text>
      )}
    </View>
    {d.examples.length > 0 ? (
      <View>
        <Text style={styles.sectionLabel}>EXAMPLES</Text>
        <View style={{ gap: 7 }}>
          {d.examples.map((ex, i) => (
            // eslint-disable-next-line react/no-array-index-key -- static list, no stable id
            <View key={i} style={styles.exampleBox}>
              <Text style={styles.exampleLine}>
                <Text style={{ color: T.muted }}>Input: </Text>
                {ex.in}
              </Text>
              {ex.out ? (
                <Text style={styles.exampleLine}>
                  <Text style={{ color: T.muted }}>Output: </Text>
                  <Text style={{ fontFamily: FONTS.monoBold }}>{ex.out}</Text>
                </Text>
              ) : null}
              {ex.note ? (
                <Text style={[styles.exampleLine, { color: T.mutedSoft }]}>{`// ${ex.note}`}</Text>
              ) : null}
            </View>
          ))}
        </View>
      </View>
    ) : null}
    {d.constraints.length > 0 ? (
      <View>
        <Text style={styles.sectionLabel}>CONSTRAINTS</Text>
        <View style={{ gap: 4 }}>
          {d.constraints.map((c, i) => (
            // eslint-disable-next-line react/no-array-index-key -- static list, no stable id
            <Text key={i} style={styles.constraintLine}>
              · {c}
            </Text>
          ))}
        </View>
      </View>
    ) : null}
    {d.tests.length > 0 ? (
      <View>
        <Text style={styles.sectionLabel}>
          TEST CASES · {d.testCasesCount} GRADED
          {/* These come from the graded test-case table in grading order, so what's shown
              is what Judge0 actually runs (handoff §5.5). */}
        </Text>
        <View style={{ gap: 7 }}>
          {d.tests.map((t) => (
            <View key={t.no} style={styles.exampleBox}>
              <Text style={styles.exampleLine}>
                <Text style={{ color: T.muted }}>#{t.no} in: </Text>
                {t.in}
              </Text>
              <Text style={styles.exampleLine}>
                <Text style={{ color: T.muted }}>expected: </Text>
                <Text style={{ fontFamily: FONTS.monoBold }}>{t.exp}</Text>
              </Text>
            </View>
          ))}
        </View>
      </View>
    ) : null}
    {d.hint ? (
      <View style={styles.hintWrap}>
        <Touchable
          accessibilityLabel="Toggle hint"
          onPress={() => setShowHint((v) => !v)}
          style={styles.hintBtn}
        >
          <Icon.bulb size={14} color={tone.solid} />
          <Text style={[styles.hintBtnText, { color: tone.ink }]}>
            {showHint ? 'Hide hint' : 'Need a hint?'}
          </Text>
        </Touchable>
        {showHint ? (
          <View
            style={[
              styles.hintBox,
              { backgroundColor: `${tone.solid}0A`, borderColor: `${tone.solid}33` },
            ]}
          >
            <Text style={styles.hintText}>{d.hint}</Text>
          </View>
        ) : null}
      </View>
    ) : null}
  </View>
);

const TestRow = ({ r, compact }: { r: CodingTestResultVM; compact?: boolean }): JSX.Element => (
  <View
    style={[
      styles.testRow,
      {
        backgroundColor: r.passed ? ST.successSoft : `${ST.danger}10`,
        borderColor: `${r.passed ? ST.success : ST.danger}33`,
      },
    ]}
  >
    <View style={[styles.testMark, { backgroundColor: r.passed ? ST.success : ST.danger }]}>
      {r.passed ? (
        <Icon.check size={compact ? 11 : 12} color="#fff" />
      ) : (
        <Icon.x size={compact ? 10 : 11} color="#fff" />
      )}
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.testFn} numberOfLines={1}>
        Test case {r.no}
      </Text>
      {/* Only the first 500 chars of a case's error come back, and per-case time/memory
          are always null under Judge0 — so there's nothing else to show here. */}
      {!compact && r.error ? (
        <Text style={styles.testExp} numberOfLines={2}>
          {r.error}
        </Text>
      ) : null}
    </View>
    <Text style={[styles.testVerdict, { color: r.passed ? ST.success : ST.danger }]}>
      {r.passed ? 'PASS' : (r.status || 'FAIL').toUpperCase()}
    </Text>
  </View>
);

export const CodingSolveScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<ChallengesStackParamList, 'CodingSolve'>>();
  const onBack = (): void => navigation.goBack();

  const codingChallengeId = route.params?.codingChallengeId;
  const { data: detail, isPending, isError, refetch } = useCodingDetail(codingChallengeId);
  const invalidateAfterSubmit = useInvalidateAfterCodingSubmit();

  const [phase, setPhase] = useState<'problem' | 'editor'>('problem');
  const [showHint, setShowHint] = useState(false);
  const [peek, setPeek] = useState(false);
  const [celebrate, setCelebrate] = useState(false);

  // Language + code. The editor owns the live document; `onChange` writes into a REF so
  // a keystroke costs no React render, and the ref is what Run/Submit send.
  const cmRef = useRef<CodeMirrorEditorHandle>(null);
  const liveCode = useRef('');
  const [lang, setLang] = useState<CodingLangVM | null>(null);
  // Only flips on the empty↔non-empty transition, so Submit can be disabled on blank
  // source (the server 422s on it) without a render per keypress.
  const [hasCode, setHasCode] = useState(false);
  const hasCodeRef = useRef(false);

  // Execution. `busy` drives the button spinners; `shown` is what the sheet displays.
  const [busy, setBusy] = useState<'run' | 'submit' | null>(null);
  const [shown, setShown] = useState<Judge0ResultVM | null>(null);
  const [sheet, setSheet] = useState<'none' | 'run' | 'result' | 'history'>('none');
  const [stdin, setStdin] = useState('');
  const [attempts, setAttempts] = useState<AttemptVM[]>([]);
  const [histFilter, setHistFilter] = useState<'all' | 'submit' | 'run'>('all');
  const [openAtt, setOpenAtt] = useState<string | null>(null);
  /** Set the moment a graded submit succeeds — the attempt is spent either way. */
  const [submitted, setSubmitted] = useState(false);
  const startedAt = useRef(Date.now());
  const seq = useRef(0);

  // Seed the language + boilerplate once the detail lands. A language switch replaces the
  // document ONLY while it's still untouched boilerplate, so a switch never eats real work.
  const boilerplateRef = useRef('');
  useEffect(() => {
    if (!detail || lang) return;
    const first = detail.languages[0] ?? null;
    setLang(first);
    // A previous graded submission's source beats the boilerplate — that's what the
    // student last wrote, and after a submit the editor is read-only anyway.
    const seedCode = detail.submission?.code || first?.boilerplate || '';
    boilerplateRef.current = first?.boilerplate ?? '';
    liveCode.current = seedCode;
    hasCodeRef.current = seedCode.trim().length > 0;
    setHasCode(hasCodeRef.current);
  }, [detail, lang]);

  const pickLang = (next: CodingLangVM): void => {
    const untouched = liveCode.current.trim() === boilerplateRef.current.trim();
    setLang(next);
    if (untouched) {
      boilerplateRef.current = next.boilerplate;
      liveCode.current = next.boilerplate;
      cmRef.current?.setValue(next.boilerplate);
      hasCodeRef.current = next.boilerplate.trim().length > 0;
      setHasCode(hasCodeRef.current);
    }
  };

  const resetCode = (): void => {
    const b = lang?.boilerplate ?? '';
    boilerplateRef.current = b;
    liveCode.current = b;
    cmRef.current?.setValue(b);
    hasCodeRef.current = b.trim().length > 0;
    setHasCode(hasCodeRef.current);
  };

  const loadCode = (code: string): void => {
    liveCode.current = code;
    cmRef.current?.setValue(code);
    hasCodeRef.current = code.trim().length > 0;
    setHasCode(hasCodeRef.current);
    setSheet('none');
    setPhase('editor');
  };

  /**
   * Close whatever keyboard is up before Run / Submit.
   *
   * BOTH calls are needed. `Keyboard.dismiss()` blurs a focused native TextInput (the
   * custom-stdin field), but the editor's caret lives in a contenteditable INSIDE a
   * WebView, which RN cannot reach — only `cmRef.blur()` retracts that one. Without
   * this, tapping Run with the editor focused left the bottom sheet rendered entirely
   * underneath the IME (the sheet is bottom-anchored and Android gets no
   * KeyboardAvoidingView behavior). Same fix coding-assessment documents (SGC-28).
   */
  const dismissKeyboard = (): void => {
    Keyboard.dismiss();
    cmRef.current?.blur();
  };

  const timeSpent = (): number =>
    Math.min(MAX_TIME_SPENT, Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)));

  // One graded submit per challenge — a second is a 409 — so the editor locks once the
  // attempt is spent: this session's submit, or `is_attempted` / a stored submission
  // from before. Computed here, above the early returns, because the clipboard effect
  // below needs it.
  const locked = submitted || detail?.isAttempted === true || detail?.submission != null;

  // Clipboard cache for the editor's SHORT-paste check. The editor page can't read the
  // clipboard itself, so RN pushes it down and the page blocks a typed run equal to it.
  // Without this, only the >20-non-whitespace-character backstop guards the keyboard's
  // clipboard strip (Gboard / QuickType), which commits a paste as ordinary IME input
  // and raises no DOM paste event at all.
  //
  // ⚠️ PLATFORM: Android-only — iOS 16+ raises the system "Allow Paste" prompt on EVERY
  // clipboard read, and prompting a student just for opening the daily challenge isn't
  // worth it here. On iOS the prop stays undefined and the length backstop still blocks
  // a long paste (the actual cheating case); a ≤20-char strip paste can get through.
  // coding-assessment makes the opposite trade (one prompt per entry) because it's a
  // proctored exam — see CodingAssessmentTestScreen's clipboard effect.
  const [clipboardText, setClipboardText] = useState('');
  const cacheClipboard = Platform.OS === 'android' && phase === 'editor' && !locked;
  useEffect(() => {
    if (!cacheClipboard) return undefined;
    let alive = true;
    const refresh = (): void => {
      Clipboard.getStringAsync()
        .then((t) => {
          if (alive) setClipboardText((t ?? '').trim());
        })
        .catch(() => {});
    };
    refresh();
    let clipSub: { remove: () => void } | null = null;
    try {
      clipSub = Clipboard.addClipboardListener(refresh);
    } catch {
      /* native module unavailable — the entry read + length backstop still guard */
    }
    // Copying from another app means leaving this one, so re-read on return.
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
    });
    return () => {
      alive = false;
      clipSub?.remove();
      appSub.remove();
    };
  }, [cacheClipboard]);

  // This session's attempts plus the stored graded submission (unless this session
  // already produced one). Runs are a CLIENT-SIDE record only — the backend stores
  // graded submits, not runs — so they don't survive a reload.
  //
  // Declared here, above every early return, because it's a hook.
  const storedSubmission = detail?.submission ?? null;
  const historyRows = useMemo<AttemptVM[]>(() => {
    if (!storedSubmission || attempts.some((a) => a.kind === 'submit')) return attempts;
    return [
      {
        id: 'stored-submission',
        kind: 'submit',
        at: storedSubmission.at || 'Earlier',
        code: storedSubmission.code,
        lang: storedSubmission.language,
        verdict: storedSubmission.verdict,
        passed: storedSubmission.passed,
        total: storedSubmission.total,
        points: storedSubmission.points,
        ms: storedSubmission.ms,
        memory: storedSubmission.memory,
        allPassed: storedSubmission.allPassed,
        tests: storedSubmission.tests,
        output: null,
        error: null,
      },
      ...attempts,
    ];
  }, [attempts, storedSubmission]);

  const execute = async (kind: 'run' | 'submit'): Promise<void> => {
    if (!detail || !lang || busy) return;
    // The stdin field (Run) or the editor (Submit) may still hold focus.
    dismissKeyboard();
    // Called BEFORE the spinner so an offline tap doesn't flash one (the api chokepoint
    // would also block + alert, but only once the request is attempted).
    if (!ensureOnline()) return;
    setBusy(kind);
    setShown(null);
    setSheet('result');
    try {
      const result = await runCodeAndAwaitResult({
        // The ASSIGNMENT id — `cchs_id`, not the question id.
        coding_challenge_id: detail.id,
        compiler_id: lang.id,
        source: liveCode.current,
        submission_type: kind === 'run' ? 1 : 3,
        // Match the web reference client's payload EXACTLY for the common case. It sends
        // `time_spent` on BOTH a Run and a Submit (the doc calls it optional and
        // "counted on type 3 only", but web — the known-working client — always sends
        // it), and it never sends `input_data` at all. So we only add `input_data` when
        // the student actually typed custom stdin; with it empty the body is now
        // byte-identical to web's.
        time_spent: timeSpent(),
        ...(kind === 'run' && stdin.trim() ? { input_data: stdin } : {}),
      });
      setShown(result);
      seq.current += 1;
      setAttempts((a) => [
        attemptFromResult(result, liveCode.current, lang.name, seq.current),
        ...a,
      ]);
      if (kind === 'submit') {
        // The attempt is spent even on a wrong answer, and the streak went up either way.
        setSubmitted(true);
        invalidateAfterSubmit(codingChallengeId);
        if (result.allPassed) {
          setSheet('none');
          setCelebrate(true);
        } else {
          showToast(
            `Submitted · ${result.passed}/${result.total} passed · +${result.points} XP · Streak: ${result.streak} days`,
          );
        }
      }
    } catch (e) {
      setSheet('none');
      // 409 = already submitted (or already grading): the server's own sentence is the
      // useful one, and the stored submission is what should now be on screen.
      showAlert(serverMessage(e, `Couldn't ${kind === 'run' ? 'run' : 'submit'} your code.`));
      void refetch();
    } finally {
      setBusy(null);
    }
  };

  // ───────── loading / empty / error ─────────
  if (isPending) {
    return (
      <View style={styles.screen}>
        <View style={{ paddingTop: insets.top }}>
          <PageHeader title="Coding challenge" onBack={onBack} />
        </View>
        <Loader />
      </View>
    );
  }

  if (isError || !detail) {
    // `data: null` is a LEGITIMATE answer — no active challenge, or the question is
    // private to another college (handoff §5.5) — so it's an empty state, not an error.
    return (
      <View style={styles.screen}>
        <View style={{ paddingTop: insets.top }}>
          <PageHeader title="Coding challenge" onBack={onBack} />
        </View>
        <View style={styles.center}>
          <Text style={styles.errText}>
            {isError
              ? "Couldn't load this week's problem."
              : 'No coding challenge is active for you right now.'}
          </Text>
          <Touchable accessibilityLabel="Retry" onPress={() => void refetch()} style={styles.retry}>
            <Text style={styles.retryText}>{isError ? 'Retry' : 'Check again'}</Text>
          </Touchable>
        </View>
      </View>
    );
  }

  const d = detail;
  const filtered = historyRows.filter((r) => histFilter === 'all' || r.kind === histFilter);
  const counts = {
    all: historyRows.length,
    submit: historyRows.filter((r) => r.kind === 'submit').length,
    run: historyRows.filter((r) => r.kind === 'run').length,
  };

  // ───────── PHASE 1: problem ─────────
  if (phase === 'problem') {
    return (
      <View style={styles.screen}>
        <View style={{ paddingTop: insets.top }}>
          <PageHeader
            title={d.title || "This week's problem"}
            subtitle={[
              d.daysLeft != null ? `${d.daysLeft} day${d.daysLeft === 1 ? '' : 's'} left` : '',
              `+${d.xp} XP`,
            ]
              .filter(Boolean)
              .join(' · ')}
            onBack={onBack}
          />
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
          <ProblemBody d={d} showHint={showHint} setShowHint={setShowHint} />
          {storedSubmission ? (
            <View style={{ marginTop: 16 }}>
              <SubmissionCard s={storedSubmission} />
            </View>
          ) : null}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <PrimaryButton
            label={locked ? 'View your submission' : 'Solve — open editor'}
            icon="code"
            tone={tone}
            height={48}
            fontSize={15}
            disabled={d.languages.length === 0}
            onPress={() => setPhase('editor')}
          />
          {d.languages.length === 0 ? (
            <Text style={styles.footerNote}>
              No languages are configured for this challenge yet.
            </Text>
          ) : null}
        </View>
      </View>
    );
  }

  // ───────── PHASE 2: editor ─────────
  return (
    <View style={styles.screen}>
      {/* editor top bar */}
      <View style={{ paddingTop: insets.top, backgroundColor: T.surface }}>
        <View style={styles.editorTop}>
          <Touchable
            accessibilityLabel="Back to problem"
            onPress={() => setPhase('problem')}
            style={styles.topBtn}
          >
            <Icon.chevronLeft size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.topTitle} numberOfLines={1}>
              {d.topic || d.title}
            </Text>
            <Text style={styles.topSub}>
              {d.difficulty} · +{d.xp} XP
            </Text>
          </View>
          <Touchable
            accessibilityLabel="Problem"
            // Same as Run/Submit: the drawer would otherwise open under the IME.
            onPress={() => {
              dismissKeyboard();
              setPeek(true);
            }}
            style={[styles.problemChip, { borderColor: tone.solid, backgroundColor: tone.soft }]}
          >
            <Icon.docs size={13} color={tone.solid} />
            <Text style={[styles.problemChipText, { color: tone.ink }]}>Problem</Text>
          </Touchable>
        </View>
      </View>

      {/* language chips — only the four Judge0 compilers the backend allows */}
      {d.languages.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          // `flexGrow: 0` is load-bearing: a horizontal ScrollView inside this COLUMN
          // layout stretches to eat every spare pixel of height, which pushed the
          // editor (flex: 1) most of the way down the screen behind a dead gap.
          style={styles.langScroll}
          contentContainerStyle={styles.langRow}
        >
          {d.languages.map((l) => {
            const on = lang?.id === l.id;
            return (
              <Touchable
                key={l.id}
                accessibilityLabel={l.name}
                disabled={locked}
                onPress={() => pickLang(l)}
                style={[
                  styles.langChip,
                  styles.langChipMin,
                  {
                    borderColor: on ? tone.solid : T.line,
                    backgroundColor: on ? tone.soft : T.surface,
                    opacity: locked && !on ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={[styles.langChipText, { color: on ? tone.ink : T.muted }]}>
                  {l.name}
                </Text>
              </Touchable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* toolbar */}
      <View style={styles.toolbar}>
        <Text style={styles.toolbarLabel}>Editor</Text>
        <Touchable
          accessibilityLabel="Attempts"
          onPress={() => {
            dismissKeyboard();
            setSheet('history');
          }}
          style={styles.toolBtn}
        >
          <Icon.clock size={12} color={T.muted} />
          <Text style={styles.toolBtnText}>Attempts · {historyRows.length}</Text>
        </Touchable>
        {!locked ? (
          <Touchable
            accessibilityLabel="Reset code"
            onPress={resetCode}
            style={[styles.toolBtn, { marginLeft: 'auto' }]}
          >
            <Icon.refresh size={12} color={T.muted} />
            <Text style={styles.toolBtnText}>Reset</Text>
          </Touchable>
        ) : null}
        <Touchable
          accessibilityLabel="Run code"
          disabled={busy != null || !hasCode}
          onPress={() => {
            // Opens the sheet rather than executing — so it needs its own dismissal,
            // and this is the one that was leaving the sheet behind the keyboard.
            dismissKeyboard();
            setSheet('run');
          }}
          style={[
            styles.toolBtn,
            {
              borderColor: tone.solid,
              backgroundColor: tone.soft,
              marginLeft: locked ? 'auto' : 0,
              opacity: busy != null || !hasCode ? 0.5 : 1,
            },
          ]}
        >
          {busy === 'run' ? (
            <ActivityIndicator size="small" color={tone.solid} />
          ) : (
            <Icon.play size={11} color={tone.solid} />
          )}
          <Text style={[styles.toolBtnText, { color: tone.ink, fontFamily: FONTS.sansBold }]}>
            Run
          </Text>
        </Touchable>
      </View>

      {/* editor */}
      <View style={{ flex: 1, paddingHorizontal: 14, paddingBottom: 14 }}>
        <View style={styles.editor}>
          <View style={styles.editorBar}>
            <View style={[styles.dot, { backgroundColor: '#E05A4E' }]} />
            <View style={[styles.dot, { backgroundColor: '#E0A93E' }]} />
            <View style={[styles.dot, { backgroundColor: '#4EB36B' }]} />
            <Text style={styles.editorFile}>
              {lang?.name ?? 'solution'}
              {locked ? ' · read-only' : ''}
            </Text>
          </View>
          {lang ? (
            <CodeMirrorEditor
              ref={cmRef}
              // Seeds the document once; later changes go through the ref so the page is
              // never rebuilt (which would lose the student's code).
              initialValue={liveCode.current}
              language={lang.cm}
              theme={EDITOR_THEME}
              // Copy/paste is blocked in the editor, same as web.
              allowPaste={false}
              // Closes the short-paste hole on Android; undefined on iOS (see above).
              clipboardText={clipboardText || undefined}
              readOnly={locked}
              fontSize={12.5}
              lineHeight={20}
              onChange={(v) => {
                liveCode.current = v;
                const h = v.trim().length > 0;
                if (h !== hasCodeRef.current) {
                  hasCodeRef.current = h;
                  setHasCode(h);
                }
              }}
              onPasteBlocked={() => showToast('Pasting is disabled for this challenge.')}
            />
          ) : null}
        </View>
      </View>

      {/* bottom action bar */}
      <View style={[styles.editorFooter, { paddingBottom: insets.bottom + 12 }]}>
        {shown && shown.submissionType === 3 ? (
          <Touchable
            accessibilityLabel="View results"
            onPress={() => setSheet('result')}
            style={styles.passedBtn}
          >
            <Icon.layers size={13} color={shown.allPassed ? ST.success : ST.warning} />
            <Text style={[styles.passedText, { color: shown.allPassed ? ST.success : ST.warning }]}>
              {shown.passed}/{shown.total} passed
            </Text>
          </Touchable>
        ) : null}
        <View style={{ marginLeft: 'auto' }}>
          <PrimaryButton
            label={locked ? 'Submitted' : 'Submit'}
            icon="check"
            tone={tone}
            disabled={locked || !hasCode}
            loading={busy === 'submit'}
            height={42}
            onPress={() => void execute('submit')}
          />
        </View>
      </View>

      {/* PROBLEM PEEK drawer */}
      {peek ? (
        <View style={styles.peekOverlay}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setPeek(false)}
            style={StyleSheet.absoluteFill}
          >
            <View />
          </Touchable>
          <View style={[styles.peekPanel, { paddingTop: insets.top }]}>
            <View style={styles.peekHead}>
              <Text style={styles.peekTitle}>Problem</Text>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setPeek(false)}
                style={styles.sheetClose}
              >
                <Icon.x size={15} color={T.muted} />
              </Touchable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 16 }}>
              <ProblemBody d={d} showHint={showHint} setShowHint={setShowHint} />
            </ScrollView>
          </View>
        </View>
      ) : null}

      {/* RUN — custom input sheet. Run is "run with custom input" now: it feeds this
          stdin to the program and returns its stdout, and is never graded. */}
      {sheet === 'run' ? (
        <View style={styles.sheetOverlay}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setSheet('none')}
            style={StyleSheet.absoluteFill}
          >
            <View />
          </Touchable>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.sheetKeyboard}
          >
            <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
              <View style={styles.sheetHead}>
                <Icon.play size={14} color={T.muted} />
                <Text style={[styles.sheetTitleSm, { flex: 1 }]}>Run with custom input</Text>
                <Touchable
                  accessibilityLabel="Close"
                  onPress={() => setSheet('none')}
                  style={styles.sheetClose}
                >
                  <Icon.x size={14} color={T.muted} />
                </Touchable>
              </View>
              <View style={{ padding: 16, gap: 11 }}>
                <Text style={styles.runNote}>
                  Ungraded and unlimited — this feeds your input to the program on stdin and shows
                  what it prints. Use Submit when you&apos;re ready to be graded.
                </Text>
                <TextInput
                  value={stdin}
                  onChangeText={setStdin}
                  placeholder="stdin (leave blank for none)"
                  placeholderTextColor={EDITOR.gutter}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  style={styles.stdinInput}
                />
                <PrimaryButton
                  label="Run"
                  icon="play"
                  tone={tone}
                  height={44}
                  loading={busy === 'run'}
                  onPress={() => void execute('run')}
                />
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      ) : null}

      {/* RESULT sheet — a Run shows stdout, a Submit shows the graded test cases */}
      {sheet === 'result' ? (
        <View style={styles.sheetOverlay}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => (busy ? undefined : setSheet('none'))}
            style={StyleSheet.absoluteFill}
          >
            <View />
          </Touchable>
          <View style={[styles.sheet, { maxHeight: '70%', paddingBottom: insets.bottom }]}>
            <View style={styles.sheetHead}>
              <Icon.layers size={16} color={T.muted} />
              <Text style={[styles.sheetTitleSm, { flex: 1 }]}>
                {busy === 'submit' || shown?.submissionType === 3 ? 'Submission' : 'Run output'}
              </Text>
              {shown && shown.submissionType === 3 ? (
                <Text
                  style={[styles.passedText, { color: shown.allPassed ? ST.success : ST.warning }]}
                >
                  {shown.passed}/{shown.total} passed
                </Text>
              ) : null}
              <Touchable
                accessibilityLabel="All attempts"
                onPress={() => setSheet('history')}
                style={{ marginLeft: 8 }}
              >
                <Text style={[styles.allRuns, { color: tone.ink }]}>All attempts</Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setSheet('none')}
                style={[styles.sheetClose, { marginLeft: 6 }]}
              >
                <Icon.x size={14} color={T.muted} />
              </Touchable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 9 }}>
              {busy ? (
                <View style={styles.runningRow}>
                  <ActivityIndicator color={tone.solid} />
                  <Text style={styles.runningText}>
                    {busy === 'submit'
                      ? `Grading against ${d.testCasesCount} test cases…`
                      : 'Running your code…'}
                  </Text>
                </View>
              ) : null}
              {!busy && shown ? <ResultBody r={shown} /> : null}
            </ScrollView>
          </View>
        </View>
      ) : null}

      {/* ATTEMPTS sheet */}
      {sheet === 'history' ? (
        <View style={styles.sheetOverlay}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setSheet('none')}
            style={StyleSheet.absoluteFill}
          >
            <View />
          </Touchable>
          <View
            style={[
              styles.sheet,
              {
                maxHeight: '84%',
                backgroundColor: T.bg,
                paddingBottom: insets.bottom,
                marginTop: insets.top,
              },
            ]}
          >
            <View style={styles.histHead}>
              <View style={styles.histHeadRow}>
                <Icon.clock size={16} color={T.muted} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sheetTitleSm}>Runs &amp; submission</Text>
                  <Text style={styles.topSub}>
                    {/* Runs are a client-side record only: the backend stores graded
                        submits, not runs, so they're gone on reload. */}
                    {counts.submit > 0 ? '1 graded submit · ' : 'not submitted yet · '}
                    {counts.run} run{counts.run === 1 ? '' : 's'} this session
                  </Text>
                </View>
                <Touchable
                  accessibilityLabel="Close"
                  onPress={() => setSheet('none')}
                  style={styles.sheetClose}
                >
                  <Icon.x size={14} color={T.muted} />
                </Touchable>
              </View>
              <View style={styles.histTabs}>
                {(
                  [
                    ['all', 'All', counts.all],
                    ['submit', 'Submission', counts.submit],
                    ['run', 'Runs', counts.run],
                  ] as const
                ).map(([k, l, n]) => {
                  const on = histFilter === k;
                  return (
                    <Touchable
                      key={k}
                      accessibilityLabel={l}
                      onPress={() => setHistFilter(k)}
                      style={[
                        styles.histTab,
                        {
                          borderColor: on ? tone.solid : T.line,
                          backgroundColor: on ? tone.soft : T.surface,
                        },
                      ]}
                    >
                      <Text style={[styles.histTabText, { color: on ? tone.ink : T.muted }]}>
                        {l}
                      </Text>
                      <Text style={styles.histTabCount}>{n}</Text>
                    </Touchable>
                  );
                })}
              </View>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 9 }}>
              {filtered.length === 0 ? (
                <Text style={styles.histEmpty}>
                  No {histFilter === 'submit' ? 'submission' : 'runs'} yet.
                </Text>
              ) : null}
              {filtered.map((rec) => (
                <AttemptCard
                  key={rec.id}
                  rec={rec}
                  open={openAtt === rec.id}
                  onToggle={() => setOpenAtt(openAtt === rec.id ? null : rec.id)}
                  onLoad={locked ? undefined : () => loadCode(rec.code)}
                />
              ))}
            </ScrollView>
          </View>
        </View>
      ) : null}

      {/* A JS overlay, so it only works because the sheets above are overlays too, not
          native Modals (a native Modal would render on top of it). */}
      <Celebration
        show={celebrate}
        onClose={() => setCelebrate(false)}
        xp={shown?.points ?? d.xp}
        accent={tone}
        title="All tests passed!"
        subtitle={`${d.title || 'Challenge'} — graded and accepted.`}
        streak={shown?.streak ?? null}
      />
    </View>
  );
};

/** The stored graded submission, shown on the problem page and after a re-entry. */
const SubmissionCard = ({ s }: { s: NonNullable<CodingDetailVM['submission']> }): JSX.Element => (
  <View
    style={[
      styles.subCard,
      {
        backgroundColor: s.allPassed ? ST.successSoft : `${ST.warning}12`,
        borderColor: `${s.allPassed ? ST.success : ST.warning}55`,
      },
    ]}
  >
    <View style={styles.row2}>
      {s.allPassed ? (
        <Icon.check size={15} color={ST.success} />
      ) : (
        <Icon.flag size={15} color={ST.warning} />
      )}
      <Text style={[styles.subCardTitle, { color: s.allPassed ? ST.success : ST.warning }]}>
        {s.verdict}
      </Text>
    </View>
    <Text style={styles.subCardMeta}>
      {s.total > 0 ? `${s.passed}/${s.total} test cases · ` : ''}
      {s.score}% · +{s.points} XP
      {execMeta(s.ms, s.memory) ? ` · ${execMeta(s.ms, s.memory)}` : ''}
      {s.language ? ` · ${s.language}` : ''}
    </Text>
    {s.tests.length > 0 ? (
      <View style={{ gap: 7, marginTop: 10 }}>
        {s.tests.map((t) => (
          <TestRow key={t.no} r={t} compact />
        ))}
      </View>
    ) : null}
  </View>
);

/** A terminal judge0 result: stdout for a Run, graded test cases for a Submit. */
const ResultBody = ({ r }: { r: Judge0ResultVM }): JSX.Element => {
  const ok = r.statusCode === 15;
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.row2}>
        <View
          style={[styles.verdictPill, { backgroundColor: ok ? ST.successSoft : `${ST.danger}12` }]}
        >
          <Text style={[styles.verdictPillText, { color: ok ? ST.success : ST.danger }]}>
            {r.verdict}
          </Text>
        </View>
        {r.submissionType === 3 ? (
          <Text style={styles.resultMeta}>
            {r.score}% · +{r.points} XP · streak {r.streak}
          </Text>
        ) : null}
        {execMeta(r.ms, r.memory) ? (
          <Text style={styles.resultMeta}>{execMeta(r.ms, r.memory)}</Text>
        ) : null}
      </View>

      {/* A compile error puts the compiler's output in `cmpinfo`; everything else that
          went wrong lands in `error`. On a compile failure the backend fills BOTH with
          the identical text, so show it once rather than printing the same traceback
          twice (observed live on a Python SyntaxError). */}
      {r.cmpinfo ? <OutputBox label="compiler output" text={r.cmpinfo} /> : null}
      {r.error && r.error.trim() !== (r.cmpinfo ?? '').trim() ? (
        <OutputBox label="error" text={r.error} />
      ) : null}
      {r.submissionType === 1 ? (
        <OutputBox label="stdout" text={r.output ?? '(no output)'} />
      ) : null}

      {r.tests.length > 0 ? (
        <View style={{ gap: 8 }}>
          {r.tests.map((t) => (
            <TestRow key={t.no} r={t} />
          ))}
        </View>
      ) : null}
      {r.submissionType === 3 && r.tests.length === 0 ? (
        <Text style={styles.runningText}>
          The grader reported no per-test results for this submission.
        </Text>
      ) : null}
    </View>
  );
};

const OutputBox = ({ label, text }: { label: string; text: string }): JSX.Element => (
  <View style={styles.snapshot}>
    <View style={styles.snapshotBar}>
      <Icon.docs size={12} color={EDITOR.label} />
      <Text style={styles.snapshotFile}>{label}</Text>
    </View>
    <ScrollView horizontal contentContainerStyle={{ padding: 11 }}>
      <Text style={styles.snapshotCode}>{text}</Text>
    </ScrollView>
  </View>
);

const AttemptCard = ({
  rec,
  open,
  onToggle,
  onLoad,
}: {
  rec: AttemptVM;
  open: boolean;
  onToggle: () => void;
  onLoad?: () => void;
}): JSX.Element => {
  const sub = rec.kind === 'submit';
  const good = sub ? rec.allPassed : rec.error == null;
  const vColor = good ? ST.success : sub ? ST.danger : ST.warning;
  const vBg = good ? ST.successSoft : sub ? `${ST.danger}12` : `${ST.warning}14`;
  const vLabel = sub && rec.total > 0 ? `${rec.passed}/${rec.total} passed` : rec.verdict;
  return (
    <View style={[styles.histCard, { borderColor: open ? `${tone.solid}66` : T.line }]}>
      <Touchable
        accessibilityLabel={sub ? 'Submission' : 'Run'}
        onPress={onToggle}
        style={styles.histCardBtn}
      >
        <View style={[styles.histIcon, { backgroundColor: sub ? tone.soft : T.surfaceAlt }]}>
          {sub ? (
            <Icon.flag size={15} color={tone.solid} />
          ) : (
            <Icon.play size={13} color={T.muted} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.histTitleRow}>
            <Text style={styles.histTitle}>{sub ? 'Submission' : 'Run'}</Text>
            <View style={[styles.histBadge, { backgroundColor: vBg }]}>
              <Text style={[styles.histBadgeText, { color: vColor }]}>{vLabel}</Text>
            </View>
          </View>
          <Text style={styles.histMeta}>
            {[rec.at, rec.lang, execMeta(rec.ms, rec.memory)].filter(Boolean).join(' · ')}
            {rec.points != null ? ` · +${rec.points} XP` : ''}
          </Text>
        </View>
        <Icon.chevronDown size={16} color={T.mutedSoft} />
      </Touchable>
      {open ? (
        <View style={{ paddingHorizontal: 13, paddingBottom: 13, gap: 9 }}>
          {rec.error ? <OutputBox label="error" text={rec.error} /> : null}
          {!sub ? <OutputBox label="stdout" text={rec.output ?? '(no output)'} /> : null}
          {rec.tests.length > 0 ? (
            <View style={{ gap: 7 }}>
              {rec.tests.map((t) => (
                <TestRow key={t.no} r={t} compact />
              ))}
            </View>
          ) : null}
          {rec.code ? <OutputBox label="snapshot" text={rec.code} /> : null}
          {onLoad && rec.code ? (
            <Touchable
              accessibilityLabel="Load this code"
              onPress={onLoad}
              style={[styles.loadBtn, { borderColor: tone.solid, backgroundColor: tone.soft }]}
            >
              <Icon.refresh size={13} color={tone.solid} />
              <Text style={[styles.loadBtnText, { color: tone.ink }]}>
                Load this code into the editor
              </Text>
            </Touchable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  errText: { fontFamily: FONTS.sansMedium, fontSize: 14, color: T.muted, textAlign: 'center' },
  retry: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 20,
  },
  retryText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: tone.solid },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  sectionLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  problemText: { fontFamily: FONTS.sans, fontSize: 15, color: T.ink, lineHeight: 25 },
  constraintLine: { fontFamily: FONTS.mono, fontSize: 12, color: T.muted, lineHeight: 20 },
  exampleBox: { backgroundColor: T.surfaceAlt, borderRadius: 9, padding: 11 },
  exampleLine: { fontFamily: FONTS.mono, fontSize: 12, color: T.ink, lineHeight: 19 },
  hintWrap: { borderTopWidth: 1, borderTopColor: T.lineSoft, paddingTop: 13 },
  hintBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hintBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 13 },
  hintBox: { marginTop: 9, borderWidth: 1, borderRadius: 10, padding: 12 },
  hintText: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, lineHeight: 21 },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  footerNote: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 8,
  },
  // stored submission card
  subCard: { borderWidth: 1, borderRadius: 12, padding: 13 },
  subCardTitle: { fontFamily: FONTS.sansBold, fontSize: 14 },
  subCardMeta: { fontFamily: FONTS.mono, fontSize: 11, color: T.muted, marginTop: 5 },
  // editor top
  editorTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  topBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  topSub: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  problemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
  },
  problemChipText: { fontFamily: FONTS.sansBold, fontSize: 12.5 },
  // language chips
  langScroll: { flexGrow: 0, flexShrink: 0 },
  langRow: { flexDirection: 'row', gap: 7, paddingHorizontal: 14, paddingTop: 10 },
  // A single-character label ("C") would otherwise render as a circle next to
  // "Python 3.x" — give every chip the same minimum width.
  langChipMin: { minWidth: 64 },
  langChip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langChipText: { fontFamily: FONTS.sansSemibold, fontSize: 12 },
  // toolbar
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  toolbarLabel: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.muted, fontWeight: '600' },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  toolBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: T.muted },
  // editor
  editor: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: EDITOR.border,
    backgroundColor: EDITOR.bg,
  },
  editorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: EDITOR.border,
    backgroundColor: EDITOR.head,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  editorFile: { marginLeft: 6, fontFamily: FONTS.mono, fontSize: 11, color: EDITOR.label },
  editorFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  passedBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  passedText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  // peek drawer
  peekOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18,16,14,0.45)',
    flexDirection: 'row',
  },
  peekPanel: {
    marginLeft: 'auto',
    width: '90%',
    maxWidth: 380,
    height: '100%',
    backgroundColor: T.surface,
  },
  peekHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  peekTitle: { flex: 1, fontFamily: FONTS.serif, fontSize: 15, color: T.ink },
  // sheets
  sheetOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18,16,14,0.45)',
    justifyContent: 'flex-end',
  },
  sheetKeyboard: { justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  sheetTitleSm: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink },
  sheetClose: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allRuns: { fontFamily: FONTS.sansBold, fontSize: 12 },
  runningRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  runningText: { fontSize: 13, color: T.muted, fontFamily: FONTS.mono, lineHeight: 20 },
  runNote: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  stdinInput: {
    minHeight: 84,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: EDITOR.border,
    backgroundColor: EDITOR.bg,
    color: EDITOR.text,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 20,
    padding: 12,
    textAlignVertical: 'top',
  },
  verdictPill: { paddingVertical: 3, paddingHorizontal: 9, borderRadius: 6 },
  verdictPillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  resultMeta: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  // test rows
  testRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  testMark: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testFn: { fontFamily: FONTS.mono, fontSize: 12, color: T.ink },
  testExp: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  testVerdict: { fontFamily: FONTS.monoBold, fontSize: 11 },
  // attempts sheet
  histHead: {
    paddingTop: 14,
    paddingHorizontal: 16,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  histHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  histTabs: { flexDirection: 'row', gap: 7, paddingVertical: 12 },
  histTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  histTabText: { fontFamily: FONTS.sansBold, fontSize: 12 },
  histTabCount: { fontFamily: FONTS.mono, fontSize: 12, color: T.mutedSoft },
  histEmpty: {
    fontFamily: FONTS.sans,
    paddingVertical: 30,
    textAlign: 'center',
    fontSize: 13,
    color: T.muted,
  },
  histCard: { borderRadius: 12, borderWidth: 1, backgroundColor: T.surface, overflow: 'hidden' },
  histCardBtn: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 11 },
  histIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  histTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  histBadge: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: 5 },
  histBadgeText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  histMeta: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, marginTop: 3 },
  snapshot: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: EDITOR.border,
    backgroundColor: EDITOR.bg,
  },
  snapshotBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderBottomWidth: 1,
    borderBottomColor: EDITOR.border,
    backgroundColor: EDITOR.head,
  },
  snapshotFile: { fontFamily: FONTS.mono, fontSize: 10.5, color: EDITOR.label },
  snapshotCode: { fontFamily: FONTS.mono, fontSize: 11.5, lineHeight: 18, color: EDITOR.text },
  loadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
  },
  loadBtnText: { fontFamily: FONTS.sansBold, fontSize: 13 },
});
