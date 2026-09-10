// The Editor's Result tab — sub-tabs Test Result / Custom / Submissions. Geometry and
// styling are transcribed 1:1 from the coding-assessment test screen's ResultPane (pill
// sub-tabs, section labels, output boxes, submission cards) with the GoCode palette, so
// both modules' Code|Result tabs read identically.
//
// The CONTENT is GoCode's own contract, which differs from that module's:
//   • Test Result shows the last RUN (submission_type 1). A GoCode run returns raw
//     output/stderr/cmpinfo + metrics and NEVER per-test results, so we show exactly that
//     (a graded Submit carries the per-test breakdown and lands on SubmitSuccess).
//   • Custom re-runs the same code against the student's own input (the run API takes
//     `input_data`), so the evaluation test cases stay hidden.
//   • Submissions is the real getQuestionSubmissionHistory list — graded submits only;
//     runs are logged there too but they are not attempts and carry no `testcases`.
import { memo, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Loader, Touchable } from '@core/components';

import { Icon } from './Icons';
import { STATUS_ACCEPTED, SUBMISSION_TYPE } from './constants';
import { useSubmissionHistory } from './hooks/useGoCode';
import { EDITOR, FONTS, ST, T, TONE } from './theme';
import type { GoCodeQuestionDetails, RunResult, SubmissionHistoryItem } from './types';
import {
  formatMemory,
  formatRuntime,
  formatSubmissionDate,
  historyMetrics,
  runVerdict,
  verdictMeta,
} from './utils';

export type ResultSubTab = 'result' | 'custom' | 'subs';
/** Which action produced the run currently in flight (null = idle). */
export type RunMode = 'run' | 'custom' | null;

interface Props {
  details: GoCodeQuestionDetails;
  categoryLevelId: number;
  questionId: number;
  subTab: ResultSubTab;
  running: RunMode;
  /** Last Run against the SAMPLE input. */
  sampleRun: RunResult | null;
  /** Last Run against the student's own input, with the input it used. */
  customRun: { input: string; result: RunResult } | null;
  customInput: string;
  /** The editor is empty — nothing to run (the API rejects a blank `source`). */
  codeEmpty: boolean;
  /** true ⇒ this exact code+input pair has already been run; re-running returns nothing new. */
  customAlreadyRun: boolean;
  bottomInset: number;
  onChangeSubTab: (t: ResultSubTab) => void;
  onChangeCustomInput: (v: string) => void;
  onRunCustom: () => void;
  onUseExample: () => void;
}

// ── Test Result ─────────────────────────────────────────────────────
const OutBlock = ({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'good' | 'bad';
}): JSX.Element => (
  <View style={{ marginTop: 11 }}>
    <Text style={styles.sectionLabel}>{label}</Text>
    <View
      style={[
        styles.outBox,
        tone === 'good' && { backgroundColor: ST.successSoft, borderColor: `${ST.success}33` },
        tone === 'bad' && { backgroundColor: ST.dangerSoft, borderColor: `${ST.danger}33` },
      ]}
    >
      <Text
        style={[
          styles.outTx,
          tone === 'good' && { color: ST.success },
          tone === 'bad' && { color: ST.danger },
        ]}
      >
        {value}
      </Text>
    </View>
  </View>
);

const TestResultSection = ({
  details,
  running,
  run,
}: {
  details: GoCodeQuestionDetails;
  running: RunMode;
  run: RunResult | null;
}): JSX.Element => {
  if (running === 'run') {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator size="large" color={TONE.solid} />
        <Text style={styles.loadingTx}>Running your code, please wait…</Text>
      </View>
    );
  }
  if (!run) {
    return (
      <Text style={styles.emptyTx}>
        Run your code against the sample input, or Submit to grade it on the full test suite.
        Results show here.
      </Text>
    );
  }
  const v = runVerdict(run, details.sample_output);
  return (
    <View>
      <Text style={[styles.resultHeading, { color: v.fg }]}>{v.label}</Text>
      <OutBlock label="INPUT" value={details.sample_input || '(none)'} />
      <OutBlock
        label="YOUR OUTPUT"
        value={run.output || '(no output)'}
        tone={v.matches ? 'good' : v.canCompare ? 'bad' : 'neutral'}
      />
      {/* Show the expected output so the student can compare when it differs. */}
      {v.canCompare && !v.matches ? (
        <OutBlock label="EXPECTED OUTPUT" value={details.sample_output} tone="good" />
      ) : null}
      {run.error ? <OutBlock label="STDERR" value={run.error} tone="bad" /> : null}
      {run.cmpinfo ? <OutBlock label="COMPILER" value={run.cmpinfo} tone="bad" /> : null}
      <View style={styles.metaRow}>
        <View>
          <Text style={styles.metaLabel}>RUNTIME</Text>
          {/* Units follow the engine that ran this (ms/MB on judge0, s/KB on Sphere
              Engine); "—" when nothing executed, e.g. a compile error. */}
          <Text style={styles.metaValue}>{formatRuntime(run)}</Text>
        </View>
        <View>
          <Text style={styles.metaLabel}>MEMORY</Text>
          <Text style={styles.metaValue}>{formatMemory(run)}</Text>
        </View>
      </View>
      <Text style={styles.hiddenNote}>
        This is the sample input only — it is not graded. Tap Submit to run the full hidden test
        suite.
      </Text>
    </View>
  );
};

/** Lines shown before the submitted-code block is clamped and offers to expand. */
const COLLAPSED_CODE_LINES = 10;
const CODE_LINE_H = 17;
const CODE_PAD_V = 11;

/**
 * GC_048 — one submission's source, clamped to COLLAPSED_CODE_LINES with a "View full code"
 * footer INSIDE the panel. Anything longer was silently cut off at a fixed height with nothing
 * to say more existed, so the student could not read back what they had actually sent. Mirrors
 * the coding-assessment Submissions panel.
 *
 * Own component so the expanded flag is per row and expanding one cannot re-render the pane.
 */
const SubmittedCode = memo(function SubmittedCode({ code }: { code: string }): JSX.Element {
  const [open, setOpen] = useState(false);
  const lines = useMemo(() => code.split(/\r?\n/u).length, [code]);
  const expandable = lines > COLLAPSED_CODE_LINES;

  return (
    <View style={styles.codePanel}>
      <ScrollView
        horizontal
        // Clamped to whole LINES, not a round pixel height, so the cut never lands mid-glyph.
        // Uncapped once open — the result pane scrolls, so it can grow freely.
        style={expandable && !open ? styles.codeClamped : undefined}
        contentContainerStyle={{ paddingHorizontal: 12 }}
      >
        <Text style={styles.codeBlockTx}>{code}</Text>
      </ScrollView>
      {expandable ? (
        <Touchable onPress={() => setOpen((v) => !v)} style={styles.codeMore}>
          <Text style={styles.codeMoreTx}>
            {open ? 'Show less' : `View full code · ${lines} lines`}
          </Text>
        </Touchable>
      ) : null}
    </View>
  );
});

// ── Submissions ─────────────────────────────────────────────────────
const SubmissionCard = ({
  item,
  attempt,
  open,
  onToggle,
}: {
  item: SubmissionHistoryItem;
  attempt: number;
  open: boolean;
  onToggle: () => void;
}): JSX.Element => {
  const accepted = item.status_code === STATUS_ACCEPTED;
  // A Run is not an attempt — say so on the row, so "Executed" against a sample can never be
  // mistaken for a graded submission.
  const isRun = item.submission_type !== SUBMISSION_TYPE.Submit;
  // Real per-case verdicts (never "the first N passed") — a graded submit carries one
  // `testcases` row per case with its own status.
  const cases = item.testcases ?? [];
  const passed = cases.filter((c) => c.status_code === STATUS_ACCEPTED).length;
  const total = cases.length;
  const m = verdictMeta(item.status_name, accepted);
  // Compiler/runtime output — without it a compilation error reads as a bare "0 passed"
  // with no way to see what was actually wrong.
  const errorText = (item.compilation_data || item.error || '').trim();
  return (
    <View style={[styles.subCard, open && styles.subCardOpen]}>
      <Touchable
        accessibilityLabel={`Submission ${item.student_submission_id}`}
        onPress={onToggle}
        style={styles.subRow}
      >
        <View style={[styles.subIcon, { backgroundColor: m.bg }]}>
          {accepted ? <Icon.check size={15} color={m.fg} /> : <Icon.flag size={13} color={m.fg} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.subStatus, { color: m.fg }]}>{m.label}</Text>
          <Text style={styles.subMeta}>
            {[isRun ? 'Run' : `Attempt ${attempt}`, item.compiler_name, ...historyMetrics(item)]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        {/* ISS_012 — the passed/total count is shown only for graded SUBMITS. A Run isn't
            graded (its "1/1" was the single sample/custom case, meaningless as a score), so
            showing it beside "Executed" for some runs and not others read as inconsistent. */}
        {!isRun && total > 0 ? (
          <Text style={styles.subScore}>
            {passed}/{total}
          </Text>
        ) : null}
        {open ? (
          <Icon.chevronDown size={15} color={T.muted} />
        ) : (
          <Icon.chevronRight size={15} color={T.muted} />
        )}
      </Touchable>
      {open ? (
        <View style={styles.subExpanded}>
          {/* ISS_012 — grading (per-case grid + passed/failed) only for graded Submits, so an
              opened Run card doesn't contradict the hidden header count above. */}
          {!isRun && total > 0 ? (
            <>
              <View style={styles.tGrid}>
                {cases.map((c) => {
                  const ok = c.status_code === STATUS_ACCEPTED;
                  return (
                    <View
                      key={c.test_case_id}
                      style={[
                        styles.tCellSm,
                        { backgroundColor: ok ? ST.successSoft : ST.dangerSoft },
                      ]}
                    >
                      {ok ? (
                        <Icon.check size={9} color={ST.success} strokeWidth={2.6} />
                      ) : (
                        <Icon.x size={9} color={ST.danger} strokeWidth={2.6} />
                      )}
                    </View>
                  );
                })}
              </View>
              <Text style={styles.passedNote}>
                {passed} passed · {total - passed} failed
              </Text>
            </>
          ) : null}
          <Text style={[styles.passedNote, { marginTop: !isRun && total > 0 ? 4 : 0 }]}>
            {formatSubmissionDate(item.submission_timestamp)} · score {item.score}
          </Text>
          {errorText ? (
            <ScrollView horizontal style={styles.errorBox}>
              <Text style={styles.errorText}>{errorText}</Text>
            </ScrollView>
          ) : null}
          <Text style={[styles.sectionLabel, { marginTop: 10, marginBottom: 6 }]}>
            SUBMITTED CODE
          </Text>
          <SubmittedCode code={item.source} />
        </View>
      ) : null}
    </View>
  );
};

// ── Pane ────────────────────────────────────────────────────────────
export const EditorResultPane = ({
  details,
  categoryLevelId,
  questionId,
  subTab,
  running,
  sampleRun,
  customRun,
  customInput,
  codeEmpty,
  customAlreadyRun,
  bottomInset,
  onChangeSubTab,
  onChangeCustomInput,
  onRunCustom,
  onUseExample,
}: Props): JSX.Element => {
  const history = useSubmissionHistory(categoryLevelId, questionId);
  const [openSubId, setOpenSubId] = useState<number | null>(null);
  // GC_047 — EVERY recorded execution, newest first, not just graded submits. This used to
  // filter to `submission_type === Submit`, which meant a student who had only ever RUN their
  // code saw "No submissions yet" while the endpoint was returning their run — the panel is the
  // only place those rows surface at all. Runs are labelled as such on the card, so nothing here
  // pretends a run was an attempt.
  const subs = [...(history.data ?? [])].sort((a, b) =>
    b.submission_timestamp.localeCompare(a.submission_timestamp),
  );
  // Attempt numbers count SUBMITS only — a run sitting between two submits must not push the
  // numbering along, or "Attempt 4" would stop matching how many times the student submitted.
  // `subs` is newest-first, so the newest submit carries the highest number.
  // ISS_020 — the tab count reflects graded SUBMITS only; a Run is recorded but is not a
  // submission, so it must not inflate the number. The list still shows runs (labelled).
  const submitCount = subs.filter((x) => x.submission_type === SUBMISSION_TYPE.Submit).length;
  let remainingAttempts = submitCount;
  const attemptNumbers = subs.map((x) =>
    x.submission_type === SUBMISSION_TYPE.Submit ? remainingAttempts-- : 0,
  );
  const runDot = sampleRun && !running ? runVerdict(sampleRun, details.sample_output) : null;
  // A custom-input run has no expected output to compare against, so it is never labelled
  // "matches"/"differs" — only "Executed" or the compiler/runtime verdict.
  const customVerdict = customRun ? runVerdict(customRun.result, null) : null;
  // GC_051 — also blocked when this exact code+input pair was already run: the backend
  // de-duplicates an identical submission and answers with no output, which blanks the OUTPUT
  // box the student is looking at. Editing the input OR the code re-enables it.
  const canRunCustom = !running && !codeEmpty && customInput.trim().length > 0 && !customAlreadyRun;

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.subTabs}>
        {(['result', 'custom', 'subs'] as ResultSubTab[]).map((k) => {
          const label =
            k === 'result'
              ? 'Test Result'
              : k === 'custom'
                ? 'Custom'
                : `Submissions${submitCount ? ` (${submitCount})` : ''}`;
          const on = subTab === k;
          return (
            <Touchable
              key={k}
              accessibilityLabel={label}
              onPress={() => onChangeSubTab(k)}
              style={[styles.subTab, on && styles.subTabOn]}
            >
              <Text style={[styles.subTabTx, on && styles.subTabTxOn]}>{label}</Text>
              {k === 'result' && runDot ? (
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: runDot.matches ? ST.success : ST.warning },
                  ]}
                />
              ) : null}
            </Touchable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 13, paddingBottom: bottomInset + 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {subTab === 'result' ? (
          <TestResultSection details={details} running={running} run={sampleRun} />
        ) : null}

        {subTab === 'custom' ? (
          <View>
            <View style={styles.customLabelRow}>
              <Text style={styles.sectionLabel}>CUSTOM INPUT</Text>
              <Touchable accessibilityLabel="Use example" onPress={onUseExample}>
                <Text style={styles.useExTx}>Use example</Text>
              </Touchable>
            </View>
            <TextInput
              value={customInput}
              onChangeText={onChangeCustomInput}
              multiline
              style={styles.customTA}
              placeholder={`e.g. ${details.sample_input || 'your input'}`}
              placeholderTextColor={T.mutedSoft}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Touchable
              accessibilityLabel="Run with this input"
              onPress={onRunCustom}
              disabled={!canRunCustom}
              style={[styles.runCustomBtn, !canRunCustom && styles.btnDim]}
            >
              <Icon.play size={13} color="#fff" />
              <Text style={styles.runCustomTx}>
                {running === 'custom' ? 'Running…' : 'Run with this input'}
              </Text>
            </Touchable>
            <Text style={styles.customNote}>
              Test your code on your own input — the evaluation test cases stay hidden.
            </Text>
            {running === 'custom' ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator color={TONE.solid} />
              </View>
            ) : customRun && customVerdict ? (
              <View style={{ marginTop: 3 }}>
                <Text style={[styles.resultHeading, { color: customVerdict.fg, marginTop: 14 }]}>
                  {customVerdict.label}
                </Text>
                <OutBlock label="INPUT" value={customRun.input || '(none)'} />
                <OutBlock
                  label="OUTPUT"
                  value={customRun.result.output || '(no output)'}
                  tone={customRun.result.status_code === STATUS_ACCEPTED ? 'neutral' : 'bad'}
                />
                {customRun.result.error ? (
                  <OutBlock label="STDERR" value={customRun.result.error} tone="bad" />
                ) : null}
                {customRun.result.cmpinfo ? (
                  <OutBlock label="COMPILER" value={customRun.result.cmpinfo} tone="bad" />
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {subTab === 'subs' ? (
          <View>
            {history.isLoading ? (
              <Loader fullscreen={false} color={TONE.solid} />
            ) : subs.length === 0 ? (
              <View style={styles.noSubsCenter}>
                <View style={styles.noSubsIcon}>
                  <Icon.docs size={20} color={T.mutedSoft} />
                </View>
                <Text style={styles.noSubsTitle}>Nothing here yet</Text>
                <Text style={styles.noSubsBody}>
                  Every run and submission for this question is recorded here.
                </Text>
              </View>
            ) : (
              subs.map((s, i) => (
                <SubmissionCard
                  key={s.student_submission_id}
                  item={s}
                  attempt={attemptNumbers[i] ?? 0}
                  open={openSubId === s.student_submission_id}
                  onToggle={() =>
                    setOpenSubId((prev) =>
                      prev === s.student_submission_id ? null : s.student_submission_id,
                    )
                  }
                />
              ))
            )}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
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
  subTabOn: { backgroundColor: TONE.soft, borderColor: 'transparent' },
  subTabTx: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  subTabTxOn: { color: TONE.ink },
  dot: { width: 7, height: 7, borderRadius: 4 },
  emptyTx: { fontSize: 12.5, fontFamily: FONTS.mono, color: T.mutedSoft, lineHeight: 19 },
  resultHeading: { fontSize: 13.5, fontFamily: FONTS.sansBold, marginBottom: 0 },
  loadingBox: { alignItems: 'center', paddingVertical: 48, gap: 16 },
  loadingTx: { fontSize: 14, fontFamily: FONTS.sans, color: T.muted, textAlign: 'center' },
  sectionLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  outBox: {
    backgroundColor: T.surfaceAlt,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.lineSoft,
    padding: 9,
    marginTop: 5,
  },
  outTx: { fontFamily: FONTS.mono, fontSize: 12.5, color: T.ink, lineHeight: 19 },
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
  customLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  useExTx: { fontSize: 11, fontFamily: FONTS.sansBold, color: TONE.ink },
  customTA: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    padding: 10,
    minHeight: 70,
    // ISS_014 — cap the auto-grow so a long input scrolls INSIDE the box instead of
    // expanding it off the screen (a multiline TextInput grows unbounded by default).
    maxHeight: 160,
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
    backgroundColor: TONE.solid,
    marginTop: 10,
  },
  runCustomTx: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
  btnDim: { opacity: 0.5 },
  customNote: { fontSize: 11, color: T.mutedSoft, marginTop: 8, lineHeight: 16 },
  tGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 9 },
  tCellSm: {
    width: 15,
    height: 15,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passedNote: { fontSize: 11.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  errorBox: { marginTop: 10, maxHeight: 140, borderRadius: 10, backgroundColor: ST.dangerSoft },
  errorText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    lineHeight: 17,
    color: ST.danger,
    padding: 11,
  },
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
  subCardOpen: { borderColor: TONE.solid },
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
  codePanel: { backgroundColor: EDITOR.bg, borderRadius: 9, overflow: 'hidden' },
  codeClamped: { maxHeight: COLLAPSED_CODE_LINES * CODE_LINE_H + CODE_PAD_V * 2 },
  codeMore: {
    paddingVertical: 8,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.10)',
  },
  codeMoreTx: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, color: EDITOR.text },
  codeBlockTx: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: EDITOR.text,
    lineHeight: 17,
    paddingVertical: 11,
  },
});
