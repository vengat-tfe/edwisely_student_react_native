// Results — scored breakdown + coaching (prototype "Results"). Overview/
// Questions tabs, skill breakdown, and best-question coaching, all from the
// real GET /getCuriosityResults (FRONTEND_HANDOFF_FINAL.md §2.4) — the only
// place `nudge`/`stronger_rewrite`/`coach_takeaway` are revealed.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { showToast } from '@core/utils';

import {
  BloomDots,
  Eyebrow,
  HeroBackground,
  MetricBar,
  PdfReading,
  QCard,
  ReadingDrawer,
  Ring,
  cardStyle,
} from '../components';
import { useCuriosityResults } from '../hooks/useStuCuriosityAssessment';
import { Icon } from '../Icons';
import { FONTS, PRIMARY, T } from '../theme';
import type {
  CuriosityQuestionResult,
  CuriosityResultQuestion,
  StuCuriosityAssessmentStackParamList,
} from '../types';

type Nav = NativeStackNavigationProp<StuCuriosityAssessmentStackParamList, 'Results'>;
type Route = RouteProp<StuCuriosityAssessmentStackParamList, 'Results'>;

const fmtDuration = (totalSec: number): string =>
  `${Math.floor(totalSec / 60)}m ${String(totalSec % 60).padStart(2, '0')}s`;

// `best_submission_id` (not the unreliable `top_question` flag) marks the
// highest-scoring question — see FRONTEND_HANDOFF_FINAL.md §2.4.
const toQuestionResult = (
  q: CuriosityResultQuestion,
  bestSubmissionId: number,
): CuriosityQuestionResult => ({
  id: q.id,
  text: q.question_text,
  score: q.score,
  top: q.id === bestSubmissionId,
  verdict: q.verdict,
  relevance: q.relevance_score,
  depth: q.depth_score,
  bloom: q.blooms_score,
  nudge: q.nudge,
  stronger: q.stronger_rewrite,
});

export const ResultsScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { data: results, isError, error } = useCuriosityResults();

  const [tab, setTab] = useState<'overview' | 'questions'>('overview');
  const [openId, setOpenId] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const redirectedRef = useRef(false);

  // 409 "Results are available after you submit." — block the screen and bounce
  // back instead of the global error popup (same pattern as the live call).
  useEffect(() => {
    if (isError && !redirectedRef.current) {
      redirectedRef.current = true;
      showToast(typeof error.details === 'string' ? error.details : 'Something went wrong.');
      navigation.popToTop();
    }
  }, [isError, error, navigation]);

  if (isError || !results) {
    return (
      <View style={styles.screen}>
        <Loader
          label="Loading results…"
          color={PRIMARY.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      </View>
    );
  }

  const asked = results.questions_submitted;
  const avgScore = results.total_score;
  const avgBloom = Math.round(results.blooms_avg);
  const timeUsed = results.time_elapsed_seconds;
  const questions = results.questions.map((q) => toQuestionResult(q, results.best_submission_id));
  const bestQ = questions.find((q) => q.top) ?? questions[questions.length - 1];
  const best = bestQ?.score ?? 0;
  // Best question is expanded by default until the student toggles a card.
  const effectiveOpenId = openId ?? bestQ?.id ?? null;

  return (
    <View style={styles.screen}>
      <View style={[styles.hero, { paddingTop: insets.top + 14 }]}>
        <HeroBackground />
        <View style={styles.heroTopRow}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => navigation.popToTop()}
            style={styles.iconBtn}
          >
            <Icon.x size={16} color="#fff" />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroTitle}>Results</Text>
            <Text style={styles.heroSub}>
              {results.name} · {fmtDuration(timeUsed)}
            </Text>
          </View>
          <Touchable
            accessibilityLabel="Read the passage again"
            onPress={() => setReading(true)}
            style={styles.readingBtn}
          >
            <Icon.book size={14} color="#fff" />
            <Text style={styles.readingBtnText}>Reading</Text>
          </Touchable>
        </View>
        <View style={styles.heroScoreRow}>
          <Ring
            value={avgScore * 10}
            size={74}
            stroke={8}
            color="#fff"
            track="rgba(255,255,255,0.25)"
          >
            <Text style={styles.ringValue}>{avgScore.toFixed(1)}</Text>
          </Ring>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroEyebrow}>ASSESSMENT SUBMITTED</Text>
            <Text style={styles.heroHeadline}>
              {asked} question{asked !== 1 ? 's' : ''},{' '}
              <Text style={{ fontFamily: FONTS.serifItalic, letterSpacing: 0.3 }}>scored</Text>.
            </Text>
            <Text style={styles.heroMeta}>AVG SCORE · BEST {best.toFixed(2)}</Text>
          </View>
        </View>
      </View>

      <View style={styles.tabsRow}>
        {(
          [
            ['overview', 'Overview'],
            ['questions', `Your questions · ${asked}`],
          ] as const
        ).map(([id, label]) => (
          <Touchable
            key={id}
            onPress={() => setTab(id)}
            style={[styles.tabBtn, tab === id && styles.tabBtnActive]}
          >
            <Text style={[styles.tabLabel, tab === id && styles.tabLabelActive]}>{label}</Text>
          </Touchable>
        ))}
      </View>
      <View style={styles.tabsDivider} />

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {tab === 'overview' ? (
          <View style={{ gap: 14 }}>
            {bestQ ? (
              <View
                style={[
                  cardStyle({ backgroundColor: PRIMARY.soft, borderColor: `${PRIMARY.solid}33` }),
                ]}
              >
                <Text style={styles.insightText}>
                  Your sharpest question pulled the curve up — &ldquo;{bestQ.text}&rdquo;
                </Text>
              </View>
            ) : null}
            <View style={styles.statGrid}>
              {[
                [`${asked}`, 'Asked'],
                [best.toFixed(2), 'Best'],
                [avgScore.toFixed(2), 'Avg'],
                [`L${avgBloom}`, 'Bloom'],
              ].map(([value, label]) => (
                <View key={label} style={[cardStyle({ padding: 12 }), styles.statCell]}>
                  <Text style={styles.statValue}>{value}</Text>
                  <Text style={styles.statLabel}>{label}</Text>
                </View>
              ))}
            </View>
            <View style={cardStyle()}>
              <View style={styles.skillHead}>
                <Text style={styles.skillTitle}>Skill breakdown</Text>
                <Text style={styles.skillEyebrow}>· session average</Text>
              </View>
              <View style={{ gap: 12, marginTop: 4 }}>
                <MetricBar label="Relevance" value={results.relevance_avg} />
                <MetricBar label="Depth" value={results.depth_avg} />
                <BloomDots level={avgBloom} />
              </View>
            </View>
            {bestQ ? (
              <View>
                <Eyebrow style={{ marginBottom: 10 }}>Your best question</Eyebrow>
                <QCard
                  q={bestQ}
                  n={questions.indexOf(bestQ) + 1}
                  coaching
                  open={effectiveOpenId === bestQ.id}
                  onToggle={() => setOpenId((o) => (o === bestQ.id ? null : bestQ.id))}
                />
              </View>
            ) : null}
            <View style={[cardStyle({ backgroundColor: T.surfaceAlt }), styles.coachRow]}>
              <Icon.sparkles size={15} color={PRIMARY.solid} style={{ marginTop: 2 }} />
              <Text style={styles.coachText}>
                <Text style={styles.coachBold}>Coach takeaway: </Text>
                {results.coach_takeaway}
              </Text>
            </View>
            {results.faculty_feedback ? (
              <View style={[cardStyle({ backgroundColor: T.surfaceAlt }), styles.coachRow]}>
                <Icon.book size={15} color={PRIMARY.solid} style={{ marginTop: 2 }} />
                <Text style={styles.coachText}>
                  <Text style={styles.coachBold}>Faculty feedback: </Text>
                  {results.faculty_feedback}
                </Text>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={{ gap: 13 }}>
            {questions.map((q, i) => (
              <QCard
                key={q.id}
                q={q}
                n={i + 1}
                coaching
                open={effectiveOpenId === q.id}
                onToggle={() => setOpenId((o) => (o === q.id ? null : q.id))}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Touchable
          accessibilityLabel="Retake"
          onPress={() => navigation.navigate('Assessment', { assessmentId: params.assessmentId })}
          style={styles.retakeBtn}
        >
          <Icon.refresh size={14} color={T.muted} />
          <Text style={styles.retakeText}>Retake</Text>
        </Touchable>
        <Touchable
          accessibilityLabel="Done"
          onPress={() => navigation.popToTop()}
          style={styles.doneBtn}
        >
          <Text style={styles.doneText}>Done</Text>
          <Icon.check size={15} color="#fff" />
        </Touchable>
      </View>

      <ReadingDrawer open={reading} onClose={() => setReading(false)}>
        <View style={[styles.drawerHead, { paddingTop: insets.top + 14 }]}>
          <View style={styles.drawerIcon}>
            <Icon.book size={16} color={PRIMARY.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.drawerTitle}>The passage</Text>
            <Text style={styles.drawerSub}>{results.name.toUpperCase()}</Text>
          </View>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setReading(false)}
            style={styles.iconBtnLight}
          >
            <Icon.x size={16} color={T.muted} />
          </Touchable>
        </View>
        <PdfReading url={results.reading_url} />
      </ReadingDrawer>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  hero: { overflow: 'hidden', paddingBottom: 20, paddingHorizontal: 16 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontFamily: FONTS.serif, fontSize: 15, fontWeight: '700', color: '#fff' },
  heroSub: { fontSize: 10.5, color: 'rgba(255,255,255,0.9)', fontFamily: FONTS.mono },
  readingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  readingBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: '#fff' },
  heroScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringValue: { fontSize: 16, fontFamily: FONTS.monoBold, color: '#fff' },
  heroEyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: 'rgba(255,255,255,0.85)',
    letterSpacing: 0.5,
  },
  heroHeadline: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    color: '#fff',
    letterSpacing: -0.4,
    marginTop: 4,
  },
  heroMeta: {
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 5,
    fontFamily: FONTS.mono,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: T.surface,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: { borderBottomColor: PRIMARY.solid },
  tabLabel: { fontSize: 13, color: T.muted, fontFamily: FONTS.sansMedium },
  tabLabelActive: { color: T.ink, fontFamily: FONTS.sansBold },
  tabsDivider: { height: 1, backgroundColor: T.lineSoft },
  body: { padding: 16, paddingBottom: 28 },
  insightText: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink, lineHeight: 22 },
  statGrid: { flexDirection: 'row', gap: 8 },
  statCell: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 15, fontFamily: FONTS.monoBold, color: T.ink },
  statLabel: {
    fontSize: 8,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginTop: 3,
  },
  skillHead: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  skillTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  skillEyebrow: { fontSize: 10.5, color: T.mutedSoft, fontFamily: FONTS.mono },
  coachRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  coachText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  coachBold: { fontFamily: FONTS.sansBold, color: T.ink },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  retakeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
  },
  retakeText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  doneBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: 12,
    backgroundColor: PRIMARY.solid,
  },
  doneText: { fontFamily: FONTS.sansSemibold, fontSize: 14.5, color: '#fff' },
  drawerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  drawerIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: PRIMARY.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerTitle: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink, letterSpacing: -0.2 },
  drawerSub: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft, letterSpacing: 0.3 },
  iconBtnLight: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
