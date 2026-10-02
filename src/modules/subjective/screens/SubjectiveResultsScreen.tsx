// Student subjective results — driven by getStudentSubjectiveTestResults (NOT the
// test payload), so it works on the 204 "results being generated" path where no
// Exam is loaded. Handles both graded and not-yet-graded (pending) states and
// shows the student's submitted answers + any uploaded files.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G } from 'react-native-svg';

import { ApiError } from '@core/api';
import { ErrorState, Loader, Touchable } from '@core/components';
import { showAlert } from '@core/utils';

import { ImageViewer } from '@modules/assessments';

import { QuestionBody } from '../components';
import { FileViewer } from '../FileViewer';
import { useSubjectiveResults } from '../hooks/useSubjective';
import { Icon } from '../Icons';
import { FONTS, PRIMARY, ST, T, TEAL, scoreColor } from '../theme';
import type { SubjectiveResult } from '../types';

interface Props {
  testId: number;
  onExit: () => void;
}

// Format a score / marks value with AT MOST 2 decimals and no trailing zeros
// (10 → "10", 7.5 → "7.5", 7.33333 → "7.33"). The backend can send long fractions.
const fmtNum = (n: number | null | undefined): string =>
  n == null ? '' : String(Math.round(n * 100) / 100);

// Friendly label for an uploaded answer file, from its URL's last path segment.
const fileLabel = (url: string, i: number): string => {
  const raw = (url.split('?')[0] ?? '').split('/').pop() ?? '';
  let base = raw;
  try {
    base = decodeURIComponent(raw);
  } catch {
    base = raw; // malformed %-encoding — fall back to the raw segment
  }
  return base || `Answer file ${i + 1}`;
};

const ResultRing = ({ pct }: { pct: number }): JSX.Element => {
  const size = 64;
  const r = 22;
  const stroke = 5;
  const circ = 2 * Math.PI * r;
  const off = circ - (Math.min(100, pct) / 100) * circ;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth={stroke}
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#fff"
            strokeWidth={stroke}
            strokeDasharray={`${circ}`}
            strokeDashoffset={off}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ fontFamily: FONTS.monoBold, fontSize: 16, color: '#fff' }}>{pct}%</Text>
      </View>
    </View>
  );
};

export const SubjectiveResultsScreen = ({ testId, onExit }: Props): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { data, isLoading, isError, error, refetch } = useSubjectiveResults(testId);
  const result: SubjectiveResult | undefined = data;
  const [sel, setSel] = useState<number | null>(null);
  // Uploaded answer file open in the in-app viewer (null = closed) — replaces opening
  // the raw URL in the browser (which rendered as plain text).
  const [viewUrl, setViewUrl] = useState<string | null>(null);
  // Inline question image open in the full-screen preview (SUB issue 28). The setter is passed
  // straight to QuestionBody (stable identity → the memoised RichText isn't re-rendered).
  const [imageViewer, setImageViewer] = useState<string | null>(null);

  // 204 = no results to show → alert, and on OK go back to the list page.
  const noResults = isError && error instanceof ApiError && error.status === 204;
  useEffect(() => {
    if (!noResults) return;
    const msg =
      error instanceof ApiError && typeof error.details === 'string'
        ? error.details
        : 'Your results aren’t available yet. Please check back later.';
    showAlert(msg, () => navigation.goBack(), 'Results');
  }, [noResults, error, navigation]);

  if (noResults) {
    return <View style={s.root} />;
  }
  if (isError) {
    return (
      <View style={[s.root, { paddingTop: 60 }]}>
        <ErrorState error={error} onRetry={() => void refetch()} />
      </View>
    );
  }
  if (isLoading || !result) {
    return (
      <View style={s.root}>
        <Loader
          label="Loading your results…"
          color={PRIMARY.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      </View>
    );
  }

  // Flat, in-display order across all sections (the detail pager walks this).
  const flat = result.sections.flatMap((sec) => sec.questions);

  // ── DETAIL (one question) ──
  if (sel != null) {
    const q = flat[sel];
    if (!q) return <View style={s.root} />;
    const graded = q.score != null;
    // Not graded AND never answered → show a clear "Not attempted" state instead
    // of "Awaiting grading" (there's nothing to grade).
    const notAttempted = !graded && !q.attempted;
    const pct = graded && q.marks > 0 ? Math.round(((q.score ?? 0) / q.marks) * 100) : 0;
    const col = graded ? scoreColor(pct) : T.mutedSoft;
    const bg = !graded
      ? T.surfaceAlt
      : pct >= 80
        ? ST.successSoft
        : pct >= 60
          ? ST.warningSoft
          : ST.dangerSoft;
    const first = sel === 0;
    const last = sel === flat.length - 1;
    return (
      <View style={[s.root, { paddingTop: insets.top }]}>
        <View style={s.head}>
          <Touchable accessibilityLabel="Back" onPress={() => setSel(null)} style={s.headBack}>
            <Icon.back size={16} color={T.muted} />
          </Touchable>
          <View style={{ flex: 1 }}>
            <Text style={s.headTitle}>Question {sel + 1}</Text>
            <Text style={s.headSub}>
              {q.topic} ·{' '}
              {graded ? `${fmtNum(q.score)} / ${fmtNum(q.marks)}` : `${fmtNum(q.marks)}`} marks
            </Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 13 }}>
          <View style={[s.scoreBand, { backgroundColor: bg }]}>
            <View style={[s.scoreBox, { backgroundColor: col }]}>
              <Text style={s.scoreBoxText}>{graded ? fmtNum(q.score) : '—'}</Text>
            </View>
            <View>
              <Text style={s.scoreTitle}>
                {graded
                  ? `Score: ${fmtNum(q.score)} of ${fmtNum(q.marks)}`
                  : notAttempted
                    ? 'Not attempted'
                    : 'Awaiting grading'}
              </Text>
              <Text style={s.scoreSub}>
                {graded
                  ? ''
                  : notAttempted
                    ? 'You didn’t answer this question'
                    : 'You answered this question'}
              </Text>
            </View>
          </View>

          <View style={s.card}>
            <Text style={s.label}>QUESTION</Text>
            <QuestionBody html={q.question} textStyle={s.qText} onImagePress={setImageViewer} />
          </View>

          <View style={s.card}>
            <Text style={s.label}>YOUR ANSWER</Text>
            {q.answer.trim() ? (
              <Text style={s.ansText}>{q.answer}</Text>
            ) : (
              <Text style={s.ansEmpty}>No text answer submitted.</Text>
            )}
            {q.answerUrls.map((url, i) => (
              <Touchable
                key={url}
                accessibilityLabel={`Open uploaded file ${i + 1}`}
                onPress={() => setViewUrl(url)}
                style={s.fileChip}
              >
                <Icon.file size={16} color={TEAL.ink} />
                <Text style={s.fileName} numberOfLines={1}>
                  {fileLabel(url, i)}
                </Text>
                <Icon.ext size={14} color={TEAL.ink} />
              </Touchable>
            ))}
          </View>

          {q.feedback.trim() ? (
            <View style={[s.panel, { backgroundColor: T.surfaceAlt }]}>
              <View style={s.row1}>
                <Icon.chat size={13} color={T.muted} />
                <Text style={[s.panelLabel, { color: T.muted }]}>FACULTY COMMENT</Text>
              </View>
              <Text style={s.facComment}>{q.feedback}</Text>
            </View>
          ) : null}

          {q.strengths.length > 0 ? (
            <View style={[s.panel, { backgroundColor: ST.successSoft }]}>
              <View style={s.row1}>
                <Icon.check size={13} color={ST.successInk} strokeWidth={2.2} />
                <Text style={[s.panelLabel, { color: ST.successInk }]}>STRENGTHS</Text>
              </View>
              {q.strengths.map((t, i) => (
                <View key={i} style={s.li}>
                  <View style={[s.dot, { backgroundColor: ST.success }]} />
                  <Text style={[s.liText, { color: ST.successInk }]}>{t}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {q.improve.length > 0 ? (
            <View style={[s.panel, { backgroundColor: PRIMARY.soft }]}>
              <View style={s.row1}>
                <Icon.upRight size={13} color={PRIMARY.solid} />
                <Text style={[s.panelLabel, { color: PRIMARY.ink }]}>AREAS FOR IMPROVEMENT</Text>
              </View>
              {q.improve.map((t, i) => (
                <View key={i} style={s.li}>
                  <View style={[s.dot, { backgroundColor: PRIMARY.solid }]} />
                  <Text style={[s.liText, { color: PRIMARY.ink }]}>{t}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {!graded ? (
            <View style={s.pendingNote}>
              <Icon.info size={15} color={T.mutedSoft} />
              <Text style={s.pendingText}>
                {notAttempted
                  ? 'You didn’t attempt this question, so there’s nothing to grade.'
                  : 'This question hasn’t been graded yet. Scores and feedback appear here once your faculty releases the results.'}
              </Text>
            </View>
          ) : null}
        </ScrollView>
        {/* Sticky pager — stays reachable even when the feedback above is very long. */}
        <View style={[s.footBar, { paddingBottom: insets.bottom + 11 }]}>
          <Touchable
            accessibilityLabel="Previous"
            disabled={first}
            onPress={() => setSel((i) => Math.max(0, (i ?? 0) - 1))}
            style={[s.navBtn, { opacity: first ? 0.4 : 1 }]}
          >
            <Icon.chevL size={15} color={T.ink} />
            <Text style={s.navText}>Previous</Text>
          </Touchable>
          {last ? (
            <Touchable
              accessibilityLabel="All questions"
              onPress={() => setSel(null)}
              style={[s.navBtn, s.navPrimary]}
            >
              <Icon.grid size={14} color="#fff" />
              <Text style={[s.navText, { color: '#fff' }]}>All questions</Text>
            </Touchable>
          ) : (
            <Touchable
              accessibilityLabel="Next"
              onPress={() => setSel((i) => Math.min(flat.length - 1, (i ?? 0) + 1))}
              style={[s.navBtn, s.navPrimary]}
            >
              <Text style={[s.navText, { color: '#fff' }]}>Next</Text>
              <Icon.chevR size={15} color="#fff" />
            </Touchable>
          )}
        </View>
        <FileViewer uri={viewUrl} onClose={() => setViewUrl(null)} />
        {imageViewer ? (
          <ImageViewer uri={imageViewer} onClose={() => setImageViewer(null)} />
        ) : null}
      </View>
    );
  }

  // ── OVERVIEW ──
  const pct = result.totalMarks > 0 ? Math.round((result.scored / result.totalMarks) * 100) : 0;
  // Header subtitle: "Graded by …" once an evaluator is known, else student/roll.
  const headerSub = result.facultyName
    ? `Graded by ${result.facultyName}${result.gradedOn ? ` · ${result.gradedOn}` : ''}`
    : `${result.studentName}${result.rollNumber ? ` · ${result.rollNumber}` : ''}`;
  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <View style={s.head}>
        <Touchable accessibilityLabel="Back" onPress={onExit} style={s.headBack}>
          <Icon.back size={16} color={T.muted} />
        </Touchable>
        <View style={{ flex: 1 }}>
          <Text style={s.headTitle}>{result.title}</Text>
          <Text style={s.headSub}>{headerSub}</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        {result.graded ? (
          <View style={s.hero}>
            <ResultRing pct={pct} />
            <View>
              <Text style={s.heroScore}>
                {fmtNum(result.scored)}
                <Text style={s.heroScoreSmall}>/{fmtNum(result.totalMarks)}</Text>
              </Text>
              {result.grade ? (
                <View style={s.gradePill}>
                  <Text style={s.gradePillText}>Grade {result.grade}</Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : (
          <View style={[s.card, s.row, { gap: 13, borderColor: '#C2810C52' }]}>
            <View style={s.pendingIcon}>
              <Icon.clock size={22} color={ST.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.receiptTitle}>Results are being prepared</Text>
              <Text style={s.receiptSub}>
                Your answers were submitted. Scores and feedback appear here once your faculty
                releases the results.
              </Text>
            </View>
          </View>
        )}

        {result.overallFeedback ? (
          <View style={s.card}>
            <View style={s.row}>
              <Icon.chat size={16} color={PRIMARY.solid} />
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={[s.label, { marginBottom: 6 }]}>OVERALL FEEDBACK</Text>
                <Text style={s.feedbackText}>{result.overallFeedback}</Text>
              </View>
            </View>
          </View>
        ) : null}

        {result.answerSheetUrl ? (
          <Touchable
            accessibilityLabel="Open answer sheet"
            onPress={() => setViewUrl(result.answerSheetUrl as string)}
            style={[s.card, s.fileChip, { marginTop: 0 }]}
          >
            <Icon.file size={16} color={TEAL.ink} />
            <Text style={s.fileName} numberOfLines={1}>
              Combined answer sheet
            </Text>
            <Icon.ext size={14} color={TEAL.ink} />
          </Touchable>
        ) : null}

        <View style={s.byqHead}>
          <Text style={s.byqTitle}>By question</Text>
          <Text style={s.byqHint}>tap a cell</Text>
        </View>
        {result.sections.map((sec, sIdx) => {
          // Continuous numbering across sections → matches the detail pager index.
          const offset = result.sections
            .slice(0, sIdx)
            .reduce((sum, s2) => sum + s2.questions.length, 0);
          return (
            <View key={sec.id} style={{ gap: 10 }}>
              {sec.name ? <Text style={s.sectionHead}>{sec.name.toUpperCase()}</Text> : null}
              <View style={s.qGrid}>
                {sec.questions.map((q, j) => {
                  const flatIdx = offset + j;
                  const graded = q.score != null;
                  const p =
                    graded && q.marks > 0 ? Math.round(((q.score ?? 0) / q.marks) * 100) : 0;
                  const col = graded ? scoreColor(p) : T.line;
                  return (
                    <Touchable
                      key={`${sec.id}-${q.id}`}
                      accessibilityLabel={`Question ${flatIdx + 1}`}
                      onPress={() => setSel(flatIdx)}
                      style={[s.qCell, { borderColor: graded ? `${col}55` : T.line }]}
                    >
                      <Text style={s.qCellN}>{flatIdx + 1}</Text>
                      <Text style={[s.qCellS, { color: graded ? col : T.mutedSoft }]}>
                        {graded ? `${fmtNum(q.score)}/${fmtNum(q.marks)}` : '—'}
                      </Text>
                    </Touchable>
                  );
                })}
              </View>
            </View>
          );
        })}

        {/* Proctoring log — shown only for MONITORED tests. Open-book attempts record no proctor
            events (proctoring is fully off — see disableMonitoring), so `proctorActions` is empty
            there and this stays hidden; a monitored test with events still shows it (SUB issue 19:
            remove the log for OPEN-BOOK only, keep it for monitored). */}
        {result.proctorActions.length > 0 ? (
          <View style={s.card}>
            <View style={s.row1}>
              <Icon.shield size={14} color={T.muted} />
              <Text style={s.label}>PROCTORING LOG</Text>
              <Text style={[s.byqHint, { marginLeft: 'auto' }]}>
                {result.proctorActions.length} event
                {result.proctorActions.length !== 1 ? 's' : ''}
              </Text>
            </View>
            {result.proctorActions.map((e, i) => (
              <View key={i} style={s.proctorRow}>
                <View style={s.proctorDot} />
                <Text style={s.proctorMsg} numberOfLines={1}>
                  {e.label}
                </Text>
                <Text style={s.proctorAt}>{e.at}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <Touchable accessibilityLabel="Back to dashboard" onPress={onExit} style={s.lgPrimary}>
          <Text style={s.lgPrimaryText}>Back to dashboard</Text>
        </Touchable>
      </ScrollView>
      <FileViewer uri={viewUrl} onClose={() => setViewUrl(null)} />
    </View>
  );
};

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  row: { flexDirection: 'row', alignItems: 'center' },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  head: {
    flexDirection: 'row',
    // Top-aligned so a long, multi-line test name reads cleanly beside the back button.
    alignItems: 'flex-start',
    gap: 11,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 13,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  headBack: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: { fontFamily: FONTS.serif, fontSize: 22, color: T.ink, lineHeight: 25 },
  headSub: { fontSize: 11, color: T.muted, marginTop: 2 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 14,
  },
  label: { fontFamily: FONTS.monoBold, fontSize: 10.5, color: T.mutedSoft, letterSpacing: 0.5 },
  qText: { fontSize: 14, color: T.ink, lineHeight: 21, marginTop: 8 },
  hero: {
    borderRadius: 16,
    padding: 18,
    backgroundColor: PRIMARY.solid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  heroScore: { fontFamily: FONTS.monoBold, fontSize: 26, color: '#fff' },
  heroScoreSmall: { fontFamily: FONTS.sansMedium, fontSize: 14, color: 'rgba(255,255,255,0.8)' },
  gradePill: {
    alignSelf: 'flex-start',
    marginTop: 7,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  gradePillText: { fontFamily: FONTS.sansSemibold, fontSize: 11, color: '#fff' },
  pendingIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: ST.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  receiptSub: { fontSize: 12.5, color: T.muted, marginTop: 3, lineHeight: 19 },
  feedbackText: { fontSize: 13, color: T.muted, lineHeight: 20 },
  byqHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  byqTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  byqHint: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  sectionHead: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: PRIMARY.ink,
    letterSpacing: 0.5,
  },
  qGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  qCell: {
    width: '18%',
    flexGrow: 1,
    height: 50,
    borderRadius: 11,
    borderWidth: 1,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  qCellN: { fontFamily: FONTS.monoBold, fontSize: 14, color: T.ink },
  qCellS: { fontFamily: FONTS.monoBold, fontSize: 9 },
  scoreBand: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 12 },
  scoreBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreBoxText: { fontFamily: FONTS.monoBold, fontSize: 16, color: '#fff' },
  scoreTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  scoreSub: { fontSize: 12, color: T.muted, marginTop: 1 },
  ansText: { fontSize: 13, color: T.muted, lineHeight: 21, marginTop: 8 },
  ansEmpty: { fontSize: 13, color: T.mutedSoft, fontStyle: 'italic', marginTop: 8 },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TEAL.soft,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 11,
  },
  fileName: { flex: 1, minWidth: 0, fontFamily: FONTS.sansSemibold, fontSize: 13, color: TEAL.ink },
  panel: { borderRadius: 11, padding: 12 },
  panelLabel: { fontFamily: FONTS.monoBold, fontSize: 10.5, letterSpacing: 0.4 },
  facComment: { fontSize: 13, color: T.ink, lineHeight: 20, marginTop: 6 },
  li: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 5 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  liText: { flex: 1, fontSize: 13, lineHeight: 20 },
  pendingNote: {
    flexDirection: 'row',
    gap: 11,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 12,
  },
  pendingText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  proctorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9 },
  proctorDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ST.warning },
  proctorMsg: { flex: 1, fontSize: 12.5, color: T.ink },
  proctorAt: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  // Sticky footer holding the pager below the scrollable detail content.
  footBar: {
    flexDirection: 'row',
    gap: 9,
    paddingHorizontal: 16,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  navBtn: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    backgroundColor: T.surface,
  },
  navPrimary: { backgroundColor: PRIMARY.solid, borderColor: PRIMARY.solid },
  navText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  lgPrimary: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PRIMARY.solid,
    borderRadius: 13,
  },
  lgPrimaryText: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: '#fff' },
});
