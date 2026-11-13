// Self-learning CODING player (handoff §11.4). One tab per problem, a language picker with the
// starter code, the shared CodeMirror editor, and three runs:
//   Run samples (ungraded) · Run with input (ungraded, stdin ≤ 10 KB) · Submit code (graded —
//   the best full run counts). Code reaches the server only when it's run; unsaved drafts live
//   on this device per attempt/problem/language. While a run is in progress the editor is
//   read-only and the other problems are disabled. "Submitted ✓" marks a problem whose
//   "Submit code" run finished. Before the attempt is submitted the current code is saved.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import {
  CodeMirrorEditor,
  Touchable,
  type CodeMirrorEditorHandle,
  type CodeMirrorLanguage,
  type CodeMirrorTheme,
} from '@core/components';
import { useKeyboard } from '@core/hooks';
import { storage } from '@core/storage';

import { useSLAttempt } from '../hooks/useSLAttempt';
import type { SLCodeRunStatus, SLQuestion } from '../selflearn/types';
import { selfLearnApi, slErrorCode, slErrorMessage } from '../services/selfLearnApi';
import { runCodeAndAwait, SLRunTimeout, verdictLabel } from '../services/slCodeRun';
import { FONTS, ST, T, type Tone } from '../theme';
import { SLAttemptFrame, SLSubmitSheet } from './SLAttemptFrame';
import { mBody, mk, SLButton, SLGhost } from './SLAtoms';
import { SLRich } from './SLRich';

const DEFAULT_LANGS = ['c', 'cpp', 'java', 'python', 'javascript'];
const LANG_LABEL: Record<string, string> = {
  c: 'C',
  cpp: 'C++',
  java: 'Java',
  python: 'Python',
  javascript: 'JavaScript',
};
const MAX_STDIN = 10 * 1024;

const draftKey = (a: number, q: number, l: string): string => `pl:code:${a}:${q}:${l}`;
const subKey = (a: number, q: number): string => `pl:codesub:${a}:${q}`;

const EDITOR_THEME: CodeMirrorTheme = {
  background: '#FFFFFF',
  text: T.ink,
  gutter: T.surfaceAlt,
  lineNumber: T.mutedSoft,
  caret: T.ink,
  selection: 'rgba(120,90,160,0.25)',
  muted: T.muted,
  accent: T.ink,
};

const RUN_ERRORS: Record<string, string> = {
  runner_busy: 'The code runner is busy right now. Wait a few seconds and try again.',
  runner_unavailable: 'The code runner is unavailable at the moment. Please try again shortly.',
  run_limit: 'You’ve reached the run limit for this problem.',
  rate_limited: 'Too many runs in a short time. Wait a moment and try again.',
};

const OK_STATUS = ['accepted', 'executed'];
/** A custom run reports "executed" even when the program crashed on the input — the run's own
 *  test case and its error output tell the truth (ISS_012). */
const runError = (r: SLCodeRunStatus): string | null => {
  if (r.mode !== 'custom') return null;
  const t = r.testcases[0];
  if (t && !OK_STATUS.includes(t.status.toLowerCase())) return t.status;
  return t?.detail ? 'runtime_error' : null;
};
const runFailed = (r: SLCodeRunStatus): boolean =>
  !!runError(r) || !OK_STATUS.includes((r.verdict ?? '').toLowerCase());
const runLabel = (r: SLCodeRunStatus): string => verdictLabel(runError(r) ?? r.verdict);

export const SLCodingPlayer = ({
  blockId,
  graded,
  tone,
  insets,
  kicker,
  title,
  onSubmitted,
  onClose,
  onSkipped,
}: {
  blockId: number;
  graded: boolean;
  tone: Tone;
  insets: EdgeInsets;
  kicker: string;
  title: string;
  onSubmitted: (attemptId: number) => void;
  onClose: () => void;
  /** Catch-up practice with no questions (`no_questions`): it counts as done — go on. */
  onSkipped?: () => void;
}): JSX.Element => {
  const A = useSLAttempt(blockId, onSubmitted);
  const p = A.payload;
  const attemptId = p?.attempt.id ?? 0;
  const problems = useMemo<SLQuestion[]>(() => p?.questions ?? [], [p]);
  const [i, setI] = useState(0);
  const q = problems[i];
  const langs = (q?.languages?.length ? q.languages : DEFAULT_LANGS).filter((l) => LANG_LABEL[l]);
  const [langOf, setLangOf] = useState<Record<number, string>>({});
  const lang = (q && langOf[q.id]) || langs[0] || 'python';
  const [busy, setBusy] = useState<null | 'samples' | 'custom' | 'all'>(null);
  const [runOf, setRunOf] = useState<Record<number, SLCodeRunStatus | string>>({});
  // Custom input belongs to its problem — it must not follow the student to the next one (ISS_013).
  const [stdinOf, setStdinOf] = useState<Record<number, string>>({});
  const [showInput, setShowInput] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  // A finger on the editor: the page stops scrolling so the editor's own scroller gets the drag.
  // Without this the outer ScrollView took every vertical pan and long code couldn't be scrolled.
  // ⚠️ PLATFORM: both — iOS and Android each let the parent ScrollView win a nested WebView pan.
  const [editorTouch, setEditorTouch] = useState(false);
  const [showProblem, setShowProblem] = useState(true);
  const [submitSheet, setSubmitSheet] = useState(false);
  const [, bump] = useState(0);
  const editorRef = useRef<CodeMirrorEditorHandle>(null);
  const editorYRef = useRef(0);
  const stdinFocusRef = useRef(false);
  const keyboard = useKeyboard();
  // Typing in the editor: keep it in view above the keyboard (ISS_064). The stdin box has its own
  // scroll-into-view.
  useEffect(() => {
    if (!keyboard.visible || stdinFocusRef.current) return;
    const id = setTimeout(
      () => scrollRef.current?.scrollTo({ y: Math.max(0, editorYRef.current - 8), animated: true }),
      150,
    );
    return () => clearTimeout(id);
  }, [keyboard.visible]);
  const liveRef = useRef<Record<string, string>>({});
  const noPaste = !!p?.proctoring.enabled && !!p?.proctoring.block_copy_paste;

  /** The code to show for a problem/language: draft → saved answer → starter → empty. */
  const codeFor = useCallback(
    (qq: SLQuestion, l: string): string => {
      const k = draftKey(attemptId, qq.id, l);
      if (liveRef.current[k] != null) return liveRef.current[k] as string;
      const draft = storage.getString(k);
      if (draft != null) return draft;
      const saved = A.answers[qq.id]?.response;
      if (saved?.code && (saved.language ?? l) === l) return saved.code;
      return qq.starter_code?.[l] ?? '';
    },
    [attemptId, A.answers],
  );

  // Initial language per problem = the language of its saved code, if any.
  useEffect(() => {
    if (!p) return;
    const m: Record<number, string> = {};
    p.questions.forEach((qq) => {
      const saved = A.answers[qq.id]?.response?.language;
      if (saved) m[qq.id] = saved;
    });
    setLangOf((prev) => ({ ...m, ...prev }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p]);

  useEffect(() => {
    if (q && A.phase === 'running') A.showQuestion(q.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id, A.phase]);

  // Before submit: save the current code of every problem that has a draft (handoff §11.4).
  useEffect(() => {
    A.setBeforeSubmit(async () => {
      const ref = A.getRef();
      if (!ref) return;
      for (const qq of problems) {
        const l = langOf[qq.id] || (qq.languages?.[0] ?? 'python');
        const k = draftKey(attemptId, qq.id, l);
        const code = liveRef.current[k] ?? storage.getString(k);
        if (code == null) continue;
        await selfLearnApi
          .saveAnswer(ref, {
            pl_question_id: qq.id,
            response: { code, language: l },
            time_spent_sec: 0,
          })
          .catch(() => undefined);
      }
    });
    return () => A.setBeforeSubmit(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problems, langOf, attemptId]);

  const onChange = (v: string): void => {
    if (!q) return;
    const k = draftKey(attemptId, q.id, lang);
    liveRef.current[k] = v;
    storage.setString(k, v);
  };

  const stdin = (q && stdinOf[q.id]) ?? '';
  /** Both are needed: the caret can be in a native field or inside the editor's WebView (ISS_010). */
  const dismissKeyboard = (): void => {
    Keyboard.dismiss();
    editorRef.current?.blur();
  };

  const run = async (mode: 'samples' | 'custom' | 'all'): Promise<void> => {
    const ref = A.getRef();
    if (!ref || !q || busy) return;
    dismissKeyboard();
    // UTF-8 byte length without Blob/TextEncoder (both patchy on RN).
    const bytes = encodeURIComponent(stdin).replace(/%[0-9A-F]{2}/gi, 'x').length;
    if (mode === 'custom' && bytes > MAX_STDIN) {
      setRunOf((r) => ({ ...r, [q.id]: 'Custom input must be 10 KB or less.' }));
      return;
    }
    setBusy(mode);
    setRunOf((r) => ({ ...r, [q.id]: 'pending' }));
    // The output appears below everything — bring it into view (ISS_065).
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    try {
      const res = await runCodeAndAwait(ref, {
        pl_question_id: q.id,
        language: lang,
        code: codeFor(q, lang),
        mode,
        ...(mode === 'custom' ? { stdin } : {}),
      });
      setRunOf((r) => ({ ...r, [q.id]: res }));
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
      if (mode === 'all') {
        storage.setBoolean(subKey(attemptId, q.id), true);
        bump((x) => x + 1);
      }
    } catch (e) {
      if (A.guard(e)) return;
      const code = slErrorCode(e);
      const msg =
        e instanceof SLRunTimeout
          ? e.message
          : code === 'run_limit'
            ? slErrorMessage(e, RUN_ERRORS.run_limit)
            : (code && RUN_ERRORS[code]) ||
              slErrorMessage(e, 'Couldn’t run your code. Please try again.');
      setRunOf((r) => ({ ...r, [q.id]: msg }));
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    } finally {
      setBusy(null);
    }
  };

  const switchLang = (l: string): void => {
    if (!q || busy || l === lang) return;
    setLangOf((m) => ({ ...m, [q.id]: l }));
  };

  const samples = (q?.testcases ?? []).filter((t) => t.is_sample);
  const result = q ? runOf[q.id] : undefined;
  const submittedCount = problems.filter((qq) =>
    storage.getBoolean(subKey(attemptId, qq.id)),
  ).length;

  const body = q ? (
    <View style={{ flex: 1 }}>
      {problems.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabsWrap}
          contentContainerStyle={styles.tabs}
        >
          {problems.map((qq, k) => {
            const on = k === i;
            const done = storage.getBoolean(subKey(attemptId, qq.id));
            return (
              <Touchable
                key={qq.id}
                accessibilityLabel={`Problem ${k + 1}`}
                disabled={!!busy}
                onPress={() => {
                  dismissKeyboard();
                  setI(k);
                }}
                style={[
                  styles.tab,
                  on ? { borderColor: tone.solid, backgroundColor: tone.soft } : null,
                  busy && !on ? { opacity: 0.5 } : null,
                ]}
              >
                <Text style={[styles.tabText, on ? { color: tone.ink } : null]}>
                  {k + 1}. {qq.title || `Problem ${k + 1}`}
                  {done ? ' · Submitted ✓' : ''}
                </Text>
              </Touchable>
            );
          })}
        </ScrollView>
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        scrollEnabled={!editorTouch}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <Touchable
          accessibilityLabel="Toggle problem"
          onPress={() => {
            dismissKeyboard();
            setShowProblem((v) => !v);
          }}
          style={styles.probHead}
        >
          <Text style={styles.probTitle} numberOfLines={showProblem ? undefined : 1}>
            {q.title || `Problem ${i + 1}`}
          </Text>
          <Text style={[mk(T.mutedSoft)]}>{showProblem ? 'Hide' : 'Show'}</Text>
        </Touchable>
        {showProblem ? (
          <Pressable accessible={false} onPress={dismissKeyboard} style={styles.problem}>
            <SLRich html={q.text} style={styles.probText} background={T.surface} />
            {q.constraints?.input ? (
              <Text style={styles.constraint}>Input: {q.constraints.input}</Text>
            ) : null}
            {q.constraints?.output ? (
              <Text style={styles.constraint}>Output: {q.constraints.output}</Text>
            ) : null}
            {q.constraints?.general ? (
              <Text style={styles.constraint}>{q.constraints.general}</Text>
            ) : null}
            {samples.map((t) => (
              <View key={t.no} style={styles.sample}>
                <Text style={mk(T.mutedSoft)}>Sample {t.no}</Text>
                <Text style={styles.mono}>Input: {t.input ?? ''}</Text>
                <Text style={styles.mono}>Output: {t.output ?? ''}</Text>
              </View>
            ))}
          </Pressable>
        ) : null}

        <Pressable accessible={false} onPress={dismissKeyboard} style={styles.langRow}>
          {langs.map((l) => (
            <Touchable
              key={l}
              accessibilityLabel={LANG_LABEL[l] ?? l}
              disabled={!!busy}
              onPress={() => switchLang(l)}
              style={[
                styles.lang,
                l === lang ? { backgroundColor: tone.solid, borderColor: tone.solid } : null,
              ]}
            >
              <Text style={[styles.langText, l === lang ? { color: '#fff' } : null]}>
                {LANG_LABEL[l] ?? l}
              </Text>
            </Touchable>
          ))}
        </Pressable>
        <View
          style={[
            styles.editor,
            keyboard.visible && !stdinFocusRef.current ? styles.editorTyping : null,
          ]}
          onLayout={(e) => {
            editorYRef.current = e.nativeEvent.layout.y;
          }}
          onTouchStart={() => setEditorTouch(true)}
          onTouchEnd={() => setEditorTouch(false)}
          onTouchCancel={() => setEditorTouch(false)}
        >
          <CodeMirrorEditor
            key={`${q.id}:${lang}`}
            ref={editorRef}
            initialValue={codeFor(q, lang)}
            language={lang as CodeMirrorLanguage}
            theme={EDITOR_THEME}
            readOnly={!!busy}
            allowPaste={!noPaste}
            onChange={onChange}
            onPasteBlocked={() =>
              A.pushEvent({
                type: 'copy_paste',
                pl_question_id: q.id,
                meta: { detail: 'paste attempt' },
              })
            }
          />
        </View>

        {showInput ? (
          <TextInput
            value={stdin}
            onChangeText={(v) => q && setStdinOf((m) => ({ ...m, [q.id]: v }))}
            onFocus={() => {
              stdinFocusRef.current = true;
              setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);
            }}
            onBlur={() => {
              stdinFocusRef.current = false;
            }}
            // Not while the code runs on it (ISS_066).
            editable={!busy}
            multiline
            placeholder="Custom input (stdin)"
            placeholderTextColor={T.mutedSoft}
            contextMenuHidden={noPaste}
            style={styles.stdin}
          />
        ) : null}

        {result ? (
          <Pressable accessible={false} onPress={dismissKeyboard} style={styles.result}>
            {result === 'pending' ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <ActivityIndicator color={tone.solid} size="small" />
                <Text style={mBody(12)}>Running…</Text>
              </View>
            ) : typeof result === 'string' ? (
              <Text style={[mBody(12), { color: ST.danger }]}>{result}</Text>
            ) : (
              <>
                <Text
                  style={[styles.verdict, { color: runFailed(result) ? ST.danger : ST.success }]}
                >
                  {runLabel(result)}
                  {result.mode !== 'custom' ? ` · ${result.passed}/${result.total} passed` : ''}
                </Text>
                {result.mode === 'custom' && result.testcases[0] ? (
                  <>
                    <Text style={styles.mono}>
                      {result.testcases[0].got ?? result.stdout ?? ''}
                    </Text>
                    {result.testcases[0].detail ? (
                      <Text style={[styles.mono, { color: ST.danger }]}>
                        {result.testcases[0].detail}
                      </Text>
                    ) : null}
                  </>
                ) : null}
                {result.mode !== 'custom'
                  ? result.testcases.map((t) => (
                      <View key={t.no} style={styles.case}>
                        <Text
                          style={[
                            styles.caseHead,
                            { color: t.status === 'accepted' ? ST.success : ST.danger },
                          ]}
                        >
                          #{t.no} {t.is_sample ? '(sample) ' : '(hidden) '}·{' '}
                          {verdictLabel(t.status)}
                        </Text>
                        {t.is_sample && t.input != null ? (
                          <>
                            <Text style={styles.mono}>Input: {t.input}</Text>
                            <Text style={styles.mono}>Expected: {t.expected ?? ''}</Text>
                            <Text style={styles.mono}>Got: {t.got ?? ''}</Text>
                          </>
                        ) : null}
                        {t.detail ? (
                          <Text style={[styles.mono, { color: ST.danger }]}>{t.detail}</Text>
                        ) : null}
                      </View>
                    ))
                  : null}
              </>
            )}
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  ) : (
    <View style={{ padding: 16 }}>
      <Text style={mBody()}>No problems in this set.</Text>
    </View>
  );

  const foot = (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <SLGhost
          label="Run samples"
          h={38}
          fs={12.5}
          disabled={!!busy || !samples.length}
          onPress={() => void run('samples')}
          style={{ flex: 1 }}
        />
        <SLGhost
          label={showInput ? 'Run with input' : 'Custom input'}
          h={38}
          fs={12.5}
          disabled={!!busy}
          onPress={() => (showInput ? void run('custom') : setShowInput(true))}
          style={{ flex: 1 }}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <SLButton
          label={busy === 'all' ? 'Running…' : 'Submit code'}
          color={tone.solid}
          h={42}
          fs={13.5}
          disabled={!!busy}
          onPress={() => void run('all')}
          style={{ flex: 1 }}
        />
        <SLButton
          label="End test"
          color={T.ink}
          h={42}
          fs={13.5}
          disabled={!!busy}
          onPress={() => setSubmitSheet(true)}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );

  return (
    <SLAttemptFrame
      A={A}
      onSkipped={onSkipped}
      tone={tone}
      insets={insets}
      kicker={kicker}
      title={title}
      graded={graded}
      onClose={onClose}
      body={body}
      foot={foot}
      sheets={
        submitSheet ? (
          <SLSubmitSheet
            title="Submit your code?"
            sub="You won’t be able to change your code after submitting."
            insets={insets}
            tone={tone}
            onCancel={() => setSubmitSheet(false)}
            onSubmit={() => {
              setSubmitSheet(false);
              void A.submit();
            }}
          >
            <Text style={mBody()}>
              For each problem your best “Submit code” run counts. Problems you never ran with
              “Submit code” will be auto-graded on your latest saved code when you submit.
              {problems.length > 1 ? ` (${submittedCount} of ${problems.length} submitted.)` : ''}
            </Text>
          </SLSubmitSheet>
        ) : null
      }
    />
  );
};

const styles = StyleSheet.create({
  tabsWrap: {
    flexGrow: 0,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  tabs: { gap: 6, paddingHorizontal: 14, paddingVertical: 8 },
  tab: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 11,
  },
  tabText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.muted },
  body: { padding: 14, gap: 10 },
  probHead: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  probTitle: { flex: 1, fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink },
  problem: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  probText: { fontSize: 13, lineHeight: 19, fontFamily: FONTS.sans, color: T.ink },
  constraint: { fontSize: 12, fontFamily: FONTS.sans, color: T.muted },
  sample: { backgroundColor: T.surfaceAlt, borderRadius: 8, padding: 9, gap: 2 },
  mono: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.ink },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  lang: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: T.surface,
  },
  langText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  // While typing, small enough to stay fully above the keyboard.
  editorTyping: { height: 230 },
  editor: {
    height: 320,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
  },
  stdin: {
    maxHeight: 120,
    minHeight: 60,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    padding: 10,
    fontFamily: FONTS.mono,
    fontSize: 12,
    color: T.ink,
    backgroundColor: T.surface,
    textAlignVertical: 'top',
  },
  result: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  verdict: { fontSize: 13.5, fontFamily: FONTS.sansBold },
  case: { borderTopWidth: 1, borderTopColor: T.lineSoft, paddingTop: 6, gap: 2 },
  caseHead: { fontSize: 12, fontFamily: FONTS.sansSemibold },
});
