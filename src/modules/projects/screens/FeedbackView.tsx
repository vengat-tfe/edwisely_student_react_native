// Step feedback — marks ring, evaluator comments, rubric breakdown, submission.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Eyebrow, FileRow, Ring, SubHeader } from '../components';
import { RichTextView } from '../RichTextView';
import { FONTS, PT, ST, T } from '../theme';
import type { ProjFile, Project, Step, StepSub } from '../types';

export const FeedbackView = ({
  p,
  step,
  stepNo,
  stepTotal,
  onBack,
  onViewFile,
}: {
  p: Project;
  step: Step;
  stepNo: number;
  stepTotal: number;
  onBack: () => void;
  onViewFile: (f: ProjFile) => void;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  const sub: Partial<StepSub> = step.sub ?? {};
  const marks = sub.marks ?? 0;
  const pct = step.maxMarks > 0 ? Math.round((marks / step.maxMarks) * 100) : 0;

  return (
    <View style={styles.screen}>
      {/* White fills the status-bar inset so the transparent (edge-to-edge) bar shows the
          header's own white, not a cream T.bg seam above it. */}
      <View style={{ paddingTop: insets.top, backgroundColor: T.surface }}>
        <SubHeader
          title={`Feedback · ${step.title}`}
          // The ACTUAL grader (grade.graded_by), not evaluators[0] — with several
          // evaluators assigned, the first in the list is usually not who marked this
          // checkpoint. Falls back to the assigned list only when the grade omits it.
          sub={`Step ${stepNo} of ${stepTotal} · graded by ${sub.gradedBy ?? p.evaluators[0] ?? '—'}${sub.late ? ' · late' : ''}`}
          stepNo={stepNo}
          stepTotal={stepTotal}
          onBack={onBack}
        />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14 }}
      >
        {/* marks */}
        <View style={[styles.card, styles.marksCard]}>
          <Ring value={pct} size={66} stroke={7} color={ST.success}>
            <Text style={styles.ringText}>{pct}%</Text>
          </Ring>
          <View>
            <Text style={styles.marksBig}>
              {marks}
              <Text style={styles.marksMax}>/{step.maxMarks}</Text>
            </Text>
            <Text style={styles.marksLabel}>marks awarded</Text>
          </View>
        </View>

        {/* evaluator comments — fall back to "NA" when the grade carries no comment */}
        <View style={[styles.card, { backgroundColor: PT.soft, borderColor: `${PT.solid}33` }]}>
          {/* Name the grader on the comments card too — that's where a student looks when
              asking "who said this", and with multiple evaluators it isn't obvious. */}
          <Eyebrow color={PT.ink}>
            Evaluator comments{sub.gradedBy ? ` · ${sub.gradedBy}` : ''}
          </Eyebrow>
          {sub.feedback?.trim() ? (
            // Trimmed — faculty comments often carry leading/trailing blank lines, which
            // rendered as empty space above the actual text (#91).
            <Text style={styles.comments}>{sub.feedback.trim()}</Text>
          ) : (
            <Text style={[styles.comments, styles.commentsEmpty]}>NA</Text>
          )}
        </View>

        {/* rubric breakdown */}
        {step.rubric.length > 0 ? (
          <View>
            <Eyebrow style={{ marginBottom: 9 }}>Rubric breakdown</Eyebrow>
            <View style={{ gap: 10 }}>
              {step.rubric.map((r) => {
                const lvl = sub.rubricScores?.[r.id];
                // Points this criterion is worth = its weight of the step's max marks; each
                // level earns its percentage of that (mirrors web's "50% · 10 pts" + per-cell
                // "4 pts / 7 pts / 10 pts").
                const critPts = Math.round((r.weight / 100) * step.maxMarks);
                return (
                  <View key={r.id} style={styles.card}>
                    <View style={styles.rubricHead}>
                      <Text style={styles.rubricCriterion}>{r.criterion}</Text>
                      <Text style={styles.rubricWeight}>
                        {r.weight}% · {critPts} pts
                      </Text>
                    </View>
                    <View style={styles.levelRow}>
                      {r.levels.map((lv, di) => {
                        const on = di === lvl;
                        const lvPts = Math.round((lv.percentage / 100) * critPts);
                        // Web shows the descriptor text; fall back to the level name when a
                        // descriptor wasn't authored, so a cell is never blank.
                        const label = lv.description || lv.name;
                        return (
                          <View
                            key={di}
                            style={[
                              styles.levelCell,
                              {
                                borderColor: on ? ST.success : T.lineSoft,
                                backgroundColor: on ? ST.successSoft : T.surfaceAlt,
                              },
                            ]}
                          >
                            <Text
                              style={[styles.levelTag, { color: on ? ST.success : T.mutedSoft }]}
                            >
                              L{di + 1}
                            </Text>
                            <Text
                              style={[
                                styles.levelDesc,
                                {
                                  color: on ? T.ink : T.mutedSoft,
                                  fontFamily: on ? FONTS.sansSemibold : FONTS.sans,
                                },
                              ]}
                            >
                              {label}
                            </Text>
                            <Text style={[styles.levelPts, on ? { color: ST.success } : null]}>
                              {lvPts} pts
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* written submission */}
        {sub.text ? (
          <View>
            <Eyebrow style={{ marginBottom: 9 }}>Your written submission</Eyebrow>
            {/* Snug vertical padding — the WebView content now hugs its box (see
                RichTextView), so a smaller top/bottom inset reads clean, not empty. */}
            <View style={[styles.card, { paddingVertical: 13, paddingHorizontal: 16 }]}>
              {/* Response is stored as HTML (rich text) — render it (plain text renders too). */}
              <RichTextView html={sub.text} />
            </View>
          </View>
        ) : null}

        {/* files */}
        {(sub.files ?? []).length > 0 ? (
          <View>
            <Eyebrow style={{ marginBottom: 8 }}>Attached files</Eyebrow>
            {(sub.files ?? []).map((f, i) => (
              <FileRow key={i} f={f} onView={onViewFile} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  marksCard: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringText: { fontSize: 13, fontFamily: FONTS.monoBold, color: T.ink },
  marksBig: { fontSize: 24, fontFamily: FONTS.monoBold, color: T.ink },
  marksMax: { fontSize: 15, color: T.mutedSoft },
  marksLabel: { fontSize: 12, color: T.muted },
  comments: { fontSize: 13.5, color: T.ink, lineHeight: 22, marginTop: 7 },
  // "NA" placeholder when there's no evaluator comment — muted + italic so it reads as
  // "nothing here", not an actual one-word remark.
  commentsEmpty: { color: T.muted, fontStyle: 'italic' },
  rubricHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 9 },
  rubricCriterion: { flex: 1, fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  rubricWeight: { fontSize: 11, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  levelRow: { flexDirection: 'row', gap: 6 },
  levelCell: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 7,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  levelTag: { fontSize: 9, fontFamily: FONTS.monoBold, marginBottom: 2 },
  levelDesc: { fontSize: 10.5, textAlign: 'center', lineHeight: 14 },
  // Per-level points ("4 pts") under a hairline, mirroring web's cell footer.
  levelPts: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textAlign: 'center',
    marginTop: 6,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    alignSelf: 'stretch',
  },
});
