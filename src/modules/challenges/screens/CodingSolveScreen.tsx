// Coding solve flow — 1:1 with the prototype's CodingSolve. Phase 1 shows the
// full problem; "Solve" opens a full-screen editor (phase 2) with a problem peek
// drawer, simulated Run (test results bottom sheet), Submit (Celebration on all
// pass) and a Runs & submissions history sheet. No API — Run/Submit are simulated.
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Celebration, Chip, PageHeader, PrimaryButton } from '../components';
import { CODING, SEED_RUNS } from '../data/challenges';
import { Icon } from '../Icons';
import { EDITOR, FONTS, ORANGE, ST, T, TEAL } from '../theme';
import type { RunRecord, RunResult } from '../types';

const d = CODING;
const tone = TEAL;
const stripLen = (c: string): number => c.replace(/\s/g, '').length;
const simMs = (c: string): number => 40 + (stripLen(c) % 60);

// ── Problem statement body (shared by phase 1 + the peek drawer) ──
const ProblemBody = ({
  showHint,
  setShowHint,
}: {
  showHint: boolean;
  setShowHint: (f: (v: boolean) => boolean) => void;
}): JSX.Element => (
  <View style={{ gap: 15 }}>
    <View style={styles.chipRow}>
      <Chip bg={tone.soft} color={tone.ink} mono>
        {d.topic}
      </Chip>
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
      <Chip
        bg={T.surfaceAlt}
        color={T.muted}
        mono
        icon={<Icon.users size={10} color={T.mutedSoft} />}
      >
        {d.solvedThisWeek} solved
      </Chip>
    </View>
    <View>
      <Text style={styles.sectionLabel}>PROBLEM STATEMENT</Text>
      <Text style={styles.problemText}>{d.q}</Text>
    </View>
    <View>
      <Text style={styles.sectionLabel}>EXAMPLES</Text>
      <View style={{ gap: 7 }}>
        {d.examples.map((ex, i) => (
          <View key={i} style={styles.exampleBox}>
            <Text style={styles.exampleLine}>
              <Text style={{ color: T.muted }}>Input: </Text>
              {ex.in}
            </Text>
            <Text style={styles.exampleLine}>
              <Text style={{ color: T.muted }}>Output: </Text>
              <Text style={{ fontFamily: FONTS.monoBold }}>{ex.out}</Text>
            </Text>
            <Text style={[styles.exampleLine, { color: T.mutedSoft }]}>{`// ${ex.note}`}</Text>
          </View>
        ))}
      </View>
    </View>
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
  </View>
);

// ── Dark code editor: line gutter + monospace TextInput (scroll together) ──
const CodeEditor = ({
  code,
  onChange,
}: {
  code: string;
  onChange: (s: string) => void;
}): JSX.Element => {
  const lines = code.split('\n').length;
  return (
    <View style={styles.editor}>
      <View style={styles.editorBar}>
        <View style={[styles.dot, { backgroundColor: '#E05A4E' }]} />
        <View style={[styles.dot, { backgroundColor: '#E0A93E' }]} />
        <View style={[styles.dot, { backgroundColor: '#4EB36B' }]} />
        <Text style={styles.editorFile}>solution.js</Text>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ flexDirection: 'row' }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.gutter}>
          {Array.from({ length: lines }).map((_, i) => (
            <Text key={i} style={styles.gutterNum}>
              {i + 1}
            </Text>
          ))}
        </View>
        <TextInput
          value={code}
          onChangeText={onChange}
          multiline
          scrollEnabled={false}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect={false}
          textAlignVertical="top"
          selectionColor={tone.solid}
          style={styles.codeInput}
        />
      </ScrollView>
    </View>
  );
};

const TestRow = ({ r, compact }: { r: RunResult; compact?: boolean }): JSX.Element => (
  <View
    style={[
      styles.testRow,
      {
        backgroundColor: r.pass ? ST.successSoft : `${ST.danger}10`,
        borderColor: `${r.pass ? ST.success : ST.danger}33`,
      },
    ]}
  >
    <View style={[styles.testMark, { backgroundColor: r.pass ? ST.success : ST.danger }]}>
      {r.pass ? (
        <Icon.check size={compact ? 11 : 12} color="#fff" />
      ) : (
        <Icon.x size={compact ? 10 : 11} color="#fff" />
      )}
    </View>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.testFn} numberOfLines={1}>
        f({r.in})
      </Text>
      {!compact ? <Text style={styles.testExp}>expected {r.exp}</Text> : null}
    </View>
    {compact ? (
      <Text style={[styles.testExpInline]}>exp {r.exp}</Text>
    ) : (
      <Text style={[styles.testVerdict, { color: r.pass ? ST.success : ST.danger }]}>
        {r.pass ? 'PASS' : 'FAIL'}
      </Text>
    )}
  </View>
);

export const CodingSolveScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const onBack = (): void => navigation.goBack();

  const [phase, setPhase] = useState<'problem' | 'editor'>('problem');
  const [code, setCode] = useState(d.starter);
  const [showHint, setShowHint] = useState(false);
  const [peek, setPeek] = useState(false);
  const [ran, setRan] = useState<'running' | RunResult[] | null>(null);
  const [results, setResults] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [history, setHistory] = useState<RunRecord[]>(SEED_RUNS);
  const [histOpen, setHistOpen] = useState(false);
  const [histFilter, setHistFilter] = useState<'all' | 'submit' | 'run'>('all');
  const [openAtt, setOpenAtt] = useState<string | null>(null);

  const run = (): void => {
    setRan('running');
    setResults(true);
    setTimeout(() => {
      const wrote = stripLen(code) > stripLen(d.starter) + 10;
      const res: RunResult[] = d.tests.map((t) => ({ ...t, pass: wrote }));
      setRan(res);
      const passedN = res.filter((r) => r.pass).length;
      setHistory((h) => [
        {
          id: 'run' + Date.now(),
          kind: 'run',
          at: 'Just now',
          passed: passedN,
          total: res.length,
          results: res,
          code,
          lang: 'JavaScript',
          ms: simMs(code),
        },
        ...h,
      ]);
    }, 650);
  };

  const submit = (): void => {
    setSubmitted(true);
    const allPass = Array.isArray(ran) && ran.length > 0 && ran.every((r) => r.pass);
    const visPass = Array.isArray(ran) ? ran.filter((r) => r.pass).length : 0;
    const total = 8;
    const passedN = allPass
      ? total
      : Math.min(total - 1, Math.max(visPass, Math.round(total * 0.6)));
    setHistory((h) => [
      {
        id: 'sub' + Date.now(),
        kind: 'submit',
        at: 'Just now',
        passed: passedN,
        total,
        verdict: allPass ? 'Accepted' : 'Wrong answer',
        code,
        lang: 'JavaScript',
        ms: simMs(code),
        mem: (42 + (code.length % 6)).toFixed(1),
      },
      ...h,
    ]);
    if (allPass) setCelebrate(true);
  };

  const passed = Array.isArray(ran) ? ran.filter((r) => r.pass).length : 0;

  // ───────── PHASE 1: problem ─────────
  if (phase === 'problem') {
    return (
      <View style={styles.screen}>
        <View style={{ paddingTop: insets.top }}>
          <PageHeader
            title="This week's problem"
            subtitle={`${d.daysLeft} days left · +${d.xp} XP`}
            onBack={onBack}
          />
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
          <ProblemBody showHint={showHint} setShowHint={setShowHint} />
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <PrimaryButton
            label="Solve — open editor"
            icon="code"
            tone={tone}
            height={48}
            fontSize={15}
            onPress={() => setPhase('editor')}
          />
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
              {d.topic}
            </Text>
            <Text style={styles.topSub}>
              {d.difficulty} · +{d.xp} XP
            </Text>
          </View>
          <Touchable
            accessibilityLabel="Problem"
            onPress={() => setPeek(true)}
            style={[styles.problemChip, { borderColor: tone.solid, backgroundColor: tone.soft }]}
          >
            <Icon.docs size={13} color={tone.solid} />
            <Text style={[styles.problemChipText, { color: tone.ink }]}>Problem</Text>
          </Touchable>
        </View>
      </View>

      {/* toolbar */}
      <View style={styles.toolbar}>
        <Text style={styles.toolbarLabel}>Editor</Text>
        <Touchable
          accessibilityLabel="Run history"
          onPress={() => setHistOpen(true)}
          style={styles.toolBtn}
        >
          <Icon.clock size={12} color={T.muted} />
          <Text style={styles.toolBtnText}>Runs · {history.length}</Text>
        </Touchable>
        <Touchable
          accessibilityLabel="Reset code"
          onPress={() => setCode(d.starter)}
          style={[styles.toolBtn, { marginLeft: 'auto' }]}
        >
          <Icon.refresh size={12} color={T.muted} />
          <Text style={styles.toolBtnText}>Reset</Text>
        </Touchable>
        <Touchable
          accessibilityLabel="Run code"
          onPress={run}
          style={[styles.toolBtn, { borderColor: tone.solid, backgroundColor: tone.soft }]}
        >
          <Icon.play size={11} color={tone.solid} />
          <Text style={[styles.toolBtnText, { color: tone.ink, fontFamily: FONTS.sansBold }]}>
            Run
          </Text>
        </Touchable>
      </View>

      {/* editor */}
      <View style={{ flex: 1, paddingHorizontal: 14, paddingBottom: 14 }}>
        <CodeEditor code={code} onChange={setCode} />
      </View>

      {/* bottom action bar */}
      <View style={[styles.editorFooter, { paddingBottom: insets.bottom + 12 }]}>
        {Array.isArray(ran) ? (
          <Touchable
            accessibilityLabel="View results"
            onPress={() => setResults(true)}
            style={styles.passedBtn}
          >
            <Icon.layers size={13} color={passed === ran.length ? ST.success : ST.warning} />
            <Text
              style={[
                styles.passedText,
                { color: passed === ran.length ? ST.success : ST.warning },
              ]}
            >
              {passed}/{ran.length} passed
            </Text>
          </Touchable>
        ) : null}
        <View style={{ marginLeft: 'auto' }}>
          <PrimaryButton
            label={submitted ? 'Submitted' : 'Submit'}
            icon="check"
            tone={tone}
            disabled={submitted}
            height={42}
            onPress={submit}
          />
        </View>
      </View>

      {/* PROBLEM PEEK drawer */}
      <Modal visible={peek} transparent animationType="fade" onRequestClose={() => setPeek(false)}>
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
              <ProblemBody showHint={showHint} setShowHint={setShowHint} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* RUN RESULTS bottom sheet */}
      <Modal
        visible={results}
        transparent
        animationType="fade"
        onRequestClose={() => setResults(false)}
      >
        <View style={styles.sheetOverlay}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setResults(false)}
            style={StyleSheet.absoluteFill}
          >
            <View />
          </Touchable>
          <View style={[styles.sheet, { maxHeight: '70%', paddingBottom: insets.bottom }]}>
            <View style={styles.sheetHead}>
              <Icon.layers size={16} color={T.muted} />
              <Text style={[styles.sheetTitleSm, { flex: 1 }]}>Test results</Text>
              {Array.isArray(ran) ? (
                <Text
                  style={[
                    styles.passedText,
                    { color: passed === ran.length ? ST.success : ST.warning },
                  ]}
                >
                  {passed}/{ran.length} passed
                </Text>
              ) : null}
              <Touchable
                accessibilityLabel="All runs"
                onPress={() => {
                  setResults(false);
                  setHistOpen(true);
                }}
                style={{ marginLeft: 8 }}
              >
                <Text style={[styles.allRuns, { color: tone.ink }]}>All runs</Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setResults(false)}
                style={[styles.sheetClose, { marginLeft: 6 }]}
              >
                <Icon.x size={14} color={T.muted} />
              </Touchable>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 8 }}>
              {ran === 'running' ? (
                <Text style={styles.runningText}>Running {d.tests.length} test cases…</Text>
              ) : null}
              {Array.isArray(ran) ? ran.map((r, i) => <TestRow key={i} r={r} />) : null}
              {Array.isArray(ran) && submitted ? (
                <View style={styles.submitNote}>
                  <Icon.check size={15} color={ST.success} />
                  <Text style={styles.submitNoteText}>
                    <Text style={{ fontFamily: FONTS.sansBold, color: ST.success }}>
                      Submitted.
                    </Text>{' '}
                    Hidden tests run during grading.
                  </Text>
                </View>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* RUNS & SUBMISSIONS history sheet */}
      <Modal
        visible={histOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHistOpen(false)}
      >
        <HistorySheet
          history={history}
          histFilter={histFilter}
          setHistFilter={setHistFilter}
          openAtt={openAtt}
          setOpenAtt={setOpenAtt}
          onClose={() => setHistOpen(false)}
          onLoad={(c) => {
            setCode(c);
            setHistOpen(false);
            setPhase('editor');
          }}
          bottomInset={insets.bottom}
          topInset={insets.top}
        />
      </Modal>

      <Celebration
        show={celebrate}
        onClose={() => setCelebrate(false)}
        xp={d.xp}
        accent={tone}
        title="All tests passed!"
        subtitle="Solution submitted for evaluation."
      />
    </View>
  );
};

const HistorySheet = ({
  history,
  histFilter,
  setHistFilter,
  openAtt,
  setOpenAtt,
  onClose,
  onLoad,
  bottomInset,
  topInset,
}: {
  history: RunRecord[];
  histFilter: 'all' | 'submit' | 'run';
  setHistFilter: (f: 'all' | 'submit' | 'run') => void;
  openAtt: string | null;
  setOpenAtt: (id: string | null) => void;
  onClose: () => void;
  onLoad: (code: string) => void;
  bottomInset: number;
  topInset: number;
}): JSX.Element => {
  const filtered = history.filter((r) => histFilter === 'all' || r.kind === histFilter);
  const counts = {
    all: history.length,
    submit: history.filter((r) => r.kind === 'submit').length,
    run: history.filter((r) => r.kind === 'run').length,
  };
  const resultsFor = (rec: RunRecord): RunResult[] =>
    rec.results ?? d.tests.map((t, i) => ({ ...t, pass: i < rec.passed }));

  return (
    <View style={styles.sheetOverlay}>
      <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
        <View />
      </Touchable>
      <View
        style={[
          styles.sheet,
          {
            maxHeight: '84%',
            backgroundColor: T.bg,
            paddingBottom: bottomInset,
            marginTop: topInset,
          },
        ]}
      >
        <View style={styles.histHead}>
          <View style={styles.histHeadRow}>
            <Icon.clock size={16} color={T.muted} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.sheetTitleSm}>Runs &amp; submissions</Text>
              <Text style={styles.topSub}>
                This week&apos;s problem · {history.length} attempt{history.length !== 1 ? 's' : ''}
              </Text>
            </View>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.sheetClose}>
              <Icon.x size={14} color={T.muted} />
            </Touchable>
          </View>
          <View style={styles.histTabs}>
            {(
              [
                ['all', 'All', counts.all],
                ['submit', 'Submissions', counts.submit],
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
                  <Text style={[styles.histTabText, { color: on ? tone.ink : T.muted }]}>{l}</Text>
                  <Text style={styles.histTabCount}>{n}</Text>
                </Touchable>
              );
            })}
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 9 }}>
          {filtered.length === 0 ? (
            <Text style={styles.histEmpty}>
              No {histFilter === 'submit' ? 'submissions' : 'runs'} yet.
            </Text>
          ) : null}
          {filtered.map((rec) => {
            const sub = rec.kind === 'submit';
            const acc = sub && rec.verdict === 'Accepted';
            const vColor = acc
              ? ST.success
              : sub
                ? ST.danger
                : rec.passed === rec.total
                  ? ST.success
                  : ST.warning;
            const vBg = acc
              ? ST.successSoft
              : sub
                ? `${ST.danger}12`
                : rec.passed === rec.total
                  ? ST.successSoft
                  : `${ST.warning}14`;
            const vLabel = sub ? (rec.verdict ?? '') : `${rec.passed}/${rec.total} passed`;
            const open = openAtt === rec.id;
            return (
              <View
                key={rec.id}
                style={[styles.histCard, { borderColor: open ? `${tone.solid}66` : T.line }]}
              >
                <Touchable
                  accessibilityLabel={sub ? 'Submission' : 'Run'}
                  onPress={() => setOpenAtt(open ? null : rec.id)}
                  style={styles.histCardBtn}
                >
                  <View
                    style={[styles.histIcon, { backgroundColor: sub ? tone.soft : T.surfaceAlt }]}
                  >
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
                      {rec.at} · {rec.lang} · {rec.ms}ms{sub && rec.mem ? ` · ${rec.mem}MB` : ''}
                    </Text>
                  </View>
                  <Icon.chevronDown size={16} color={T.mutedSoft} />
                </Touchable>
                {open ? (
                  <View style={{ paddingHorizontal: 13, paddingBottom: 13 }}>
                    {sub ? (
                      <View
                        style={[
                          styles.subVerdict,
                          {
                            backgroundColor: acc ? ST.successSoft : `${ST.danger}10`,
                            borderColor: `${acc ? ST.success : ST.danger}33`,
                          },
                        ]}
                      >
                        {acc ? (
                          <Icon.check size={15} color={ST.success} />
                        ) : (
                          <Icon.x size={14} color={ST.danger} />
                        )}
                        <Text style={styles.subVerdictText}>
                          {acc ? (
                            <>
                              <Text style={{ fontFamily: FONTS.sansBold, color: ST.success }}>
                                Accepted
                              </Text>{' '}
                              · passed all {rec.total} tests, including hidden ones.
                            </>
                          ) : (
                            <>
                              <Text style={{ fontFamily: FONTS.sansBold, color: ST.danger }}>
                                {rec.verdict}
                              </Text>{' '}
                              · passed {rec.passed} of {rec.total} tests (incl. hidden).
                            </>
                          )}
                        </Text>
                      </View>
                    ) : (
                      <View style={{ gap: 7, marginBottom: 10 }}>
                        {resultsFor(rec).map((r, i) => (
                          <TestRow key={i} r={r} compact />
                        ))}
                      </View>
                    )}
                    <View style={styles.snapshot}>
                      <View style={styles.snapshotBar}>
                        <Icon.code size={12} color={EDITOR.label} />
                        <Text style={styles.snapshotFile}>solution.js · snapshot</Text>
                      </View>
                      <ScrollView horizontal contentContainerStyle={{ padding: 11 }}>
                        <Text style={styles.snapshotCode}>{rec.code}</Text>
                      </ScrollView>
                    </View>
                    <Touchable
                      accessibilityLabel="Load this code"
                      onPress={() => onLoad(rec.code)}
                      style={[
                        styles.loadBtn,
                        { borderColor: tone.solid, backgroundColor: tone.soft },
                      ]}
                    >
                      <Icon.refresh size={13} color={tone.solid} />
                      <Text style={[styles.loadBtnText, { color: tone.ink }]}>
                        Load this code into the editor
                      </Text>
                    </Touchable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  sectionLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  problemText: { fontFamily: FONTS.sans, fontSize: 15, color: T.ink, lineHeight: 25 },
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
  gutter: { paddingVertical: 12, backgroundColor: EDITOR.gutterBg },
  gutterNum: {
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 20,
    color: EDITOR.gutter,
    paddingHorizontal: 10,
    textAlign: 'right',
  },
  codeInput: {
    flex: 1,
    minHeight: 240,
    color: EDITOR.text,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 20,
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 14,
  },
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
  peekOverlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.45)', flexDirection: 'row' },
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
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.45)', justifyContent: 'flex-end' },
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
  runningText: { fontSize: 13, color: T.muted, fontFamily: FONTS.mono, paddingVertical: 12 },
  submitNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ST.successSoft,
    borderWidth: 1,
    borderColor: `${ST.success}55`,
    borderRadius: 10,
    padding: 11,
    marginTop: 4,
  },
  submitNoteText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, color: T.ink, lineHeight: 18 },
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
  testExpInline: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
  testVerdict: { fontFamily: FONTS.monoBold, fontSize: 12 },
  // history sheet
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
  subVerdict: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
  },
  subVerdictText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12, color: T.ink, lineHeight: 18 },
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
    marginTop: 10,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
  },
  loadBtnText: { fontFamily: FONTS.sansBold, fontSize: 13 },
});
