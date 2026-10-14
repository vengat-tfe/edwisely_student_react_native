// Aptitude solve flow — 1:1 with the prototype's AptitudeSolve, wired to the API
// (getQODDetailData + submitQOD). Single MCQ with optional figure/math, submit →
// grade + solution reveal, Celebration on a correct answer, and the "your progress"
// panel. Math/options render via MathText (KaTeX).
//
// The reveal comes from submitQOD's OWN RESPONSE, which carries the correct answer,
// the solution, `xp_earned`, `day_streak` and `leaderboard_rank` (handoff §5.4) — so
// there's no second round trip, and no dependence on the detail endpoint back-filling
// `answer`/`solution` after the fact. The detail query is still invalidated (the hook
// does it) so a re-entry shows the answered state from the server.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { showAlert } from '@core/utils';

import { Celebration, Chip, PageHeader, PrimaryButton } from '../components';
import { rankOfTotal } from '../format';
import { useQODDetail, useSubmitQOD } from '../hooks/useChallenges';
import { Icon } from '../Icons';
import { MathText, SolutionWebView } from '../MathText';
import { serverMessage } from '../services/challengesApi';
import { FONTS, inkOn, ORANGE, ST, T } from '../theme';
import type { MathContent, QodSubmitVM } from '../types';

const tone = ORANGE;

export const AptitudeSolveScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const onBack = (): void => navigation.goBack();

  const { data, isLoading, isError, refetch } = useQODDetail();
  const submitM = useSubmitQOD();

  const [sel, setSel] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  /** The graded outcome from submitQOD. Null until this session's submit lands (and on
   *  a re-entry into an already-answered question, where `data` carries it instead). */
  const [result, setResult] = useState<QodSubmitVM | null>(null);
  const startedAt = useRef(Date.now());

  // If the day's QOD is already answered, open straight into the revealed state.
  useEffect(() => {
    if (data?.isAnswered) {
      setSubmitted(true);
      setSel((prev) => (prev == null ? data.selectedIndex : prev));
    }
  }, [data?.isAnswered, data?.selectedIndex]);

  if (isLoading || !data) {
    return (
      <View style={styles.screen}>
        <View style={{ paddingTop: insets.top }}>
          <PageHeader title="Question of the day" onBack={onBack} />
        </View>
        {isError ? (
          <View style={styles.center}>
            <Text style={styles.errText}>Couldn&apos;t load today&apos;s question.</Text>
            <Touchable
              accessibilityLabel="Retry"
              onPress={() => void refetch()}
              style={styles.retry}
            >
              <Text style={styles.retryText}>Retry</Text>
            </Touchable>
          </View>
        ) : (
          <Loader />
        )}
      </View>
    );
  }

  // Prefer this session's submit response over the cached detail — it is the
  // authoritative, freshest grade.
  const correctIdx = result?.correctIndex ?? data.correctIndex;
  const solution = result?.solution ?? data.solution;
  const correct =
    submitted &&
    (result?.correctlyAnswered ??
      (data.correctlyAnswered || (correctIdx != null && sel === correctIdx)));
  const Sx = data.stats;
  // The streak AFTER this answer (the cached detail still holds the pre-submit value).
  const streakNow = result?.dayStreak ?? Sx.streak;
  const xpEarned = result?.xpEarned ?? data.xp;

  const submit = async (): Promise<void> => {
    if (sel == null) return;
    const timespent = Math.max(0, Math.round((Date.now() - startedAt.current) / 1000));
    try {
      // answer is the 1-based option number (option 1 → "1", option 2 → "2", …)
      const r = await submitM.mutateAsync({ id: data.id, answer: String(sel + 1), timespent });
      setResult(r);
      setSubmitted(true);
      if (r.correctlyAnswered) setCelebrate(true);
    } catch (e) {
      // A question can be answered ONCE, ever, and only on its own day — those come back
      // as the backend's own sentence ("Question has already been answered!!", "Question
      // time is closed…"), which is far more useful than generic copy. Offline is already
      // alerted by the api chokepoint, and `showAlert` is the shared popup.
      showAlert(serverMessage(e, "Couldn't submit your answer. Please try again."));
    }
  };

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: insets.top }}>
        <PageHeader
          title="Question of the day"
          subtitle={`Daily · +${data.xp} XP · ${Sx.streak}-day streak`}
          onBack={onBack}
        />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 13 }}
      >
        {/* meta chips */}
        <View style={styles.chipRow}>
          <Chip bg={tone.soft} color={tone.ink} mono>
            {data.topic}
          </Chip>
          <Chip bg={T.surfaceAlt} color={T.muted} mono>
            {data.difficulty}
          </Chip>
          <Chip
            bg={ORANGE.soft}
            color={ORANGE.ink}
            mono
            icon={<Icon.zap size={10} color={ORANGE.ink} />}
          >
            +{data.xp} XP
          </Chip>
        </View>

        {/* QUESTION hero */}
        <View style={styles.qCard}>
          <View
            style={[
              styles.qHead,
              { backgroundColor: tone.soft, borderBottomColor: `${tone.solid}22` },
            ]}
          >
            <View style={[styles.qHeadIcon, { backgroundColor: tone.solid }]}>
              <Icon.target size={14} color={inkOn(tone.solid)} />
            </View>
            <Text style={[styles.qHeadText, { color: tone.ink }]}>TODAY&apos;S QUESTION</Text>
          </View>
          <View style={{ padding: 16 }}>
            <MathText
              value={data.question.value}
              image={data.question.image}
              fontSize={17}
              pointerless={false}
            />
          </View>
        </View>

        {/* options */}
        <View style={{ gap: 9 }}>
          {data.options.map((opt: MathContent, i: number) => {
            const chosen = sel === i;
            const isAns = correctIdx != null && i === correctIdx;
            let bg: string = T.surface;
            let bd: string = T.line;
            if (submitted) {
              if (isAns) {
                bg = ST.successSoft;
                bd = ST.success;
              } else if (chosen) {
                bg = `${ST.warning}14`;
                bd = ST.warning;
              }
            } else if (chosen) {
              bd = tone.solid;
              bg = tone.soft;
            }
            const filled = chosen || (submitted && isAns);
            return (
              <Touchable
                key={i}
                accessibilityLabel={`Option ${String.fromCharCode(65 + i)}`}
                disabled={submitted}
                onPress={() => setSel(i)}
                style={[styles.opt, { backgroundColor: bg, borderColor: bd }]}
              >
                <View
                  style={[
                    styles.optMark,
                    {
                      borderColor: filled ? 'transparent' : T.line,
                      backgroundColor:
                        submitted && isAns ? ST.success : chosen ? tone.solid : 'transparent',
                    },
                  ]}
                >
                  {submitted && isAns ? (
                    <Icon.check size={14} color="#fff" />
                  ) : (
                    <Text style={[styles.optMarkText, { color: filled ? '#fff' : T.muted }]}>
                      {String.fromCharCode(65 + i)}
                    </Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <MathText value={opt.value} image={opt.image} fontSize={14.5} />
                </View>
              </Touchable>
            );
          })}
        </View>

        {submitted ? (
          <View
            style={[
              styles.explain,
              {
                backgroundColor: correct ? ST.successSoft : `${ST.warning}14`,
                borderColor: `${correct ? ST.success : ST.warning}55`,
              },
            ]}
          >
            <View style={styles.explainHead}>
              {correct ? (
                <>
                  <Icon.check size={15} color={ST.success} />
                  <Text style={[styles.explainTitle, { color: ST.success }]}>
                    Correct! Streak now {streakNow} days
                  </Text>
                </>
              ) : (
                <>
                  <Icon.x size={14} color={ST.warning} />
                  <Text style={[styles.explainTitle, { color: ST.warning }]}>Not quite</Text>
                </>
              )}
            </View>
            {solution ? (
              /^https?:\/\//i.test(solution) ? (
                <SolutionWebView url={solution} />
              ) : (
                <Text style={styles.explainText}>{solution}</Text>
              )
            ) : (
              <Text style={styles.explainText}>
                {correct
                  ? 'Nice work.'
                  : // A wrong answer still counts for the streak (handoff §4.1) — worth
                    // saying, so the student doesn't think they lost it.
                    `Your streak still counts — now ${streakNow} days. Review this topic and try tomorrow’s question.`}
              </Text>
            )}
          </View>
        ) : null}

        {/* actions */}
        <View style={styles.actions}>
          <View style={{ flex: 1 }}>
            {!submitted ? (
              <PrimaryButton
                label={submitM.isPending ? 'Submitting…' : 'Submit answer'}
                tone={tone}
                disabled={sel == null || submitM.isPending}
                onPress={() => void submit()}
                height={44}
              />
            ) : (
              <PrimaryButton
                label="Back to challenges"
                tone={tone}
                trailingIcon="arrowRight"
                onPress={onBack}
                height={44}
              />
            )}
          </View>
          {!submitted ? (
            <Touchable accessibilityLabel="Skip" onPress={onBack} style={styles.skipBtn}>
              <Text style={styles.skipText}>Skip</Text>
            </Touchable>
          ) : null}
        </View>

        {/* your progress */}
        <View style={styles.progCard}>
          <View style={styles.progHead}>
            <Icon.trend size={15} color={tone.solid} />
            <Text style={styles.progTitle}>Your progress</Text>
            <View style={[styles.rankPill, { backgroundColor: tone.soft }]}>
              <Icon.trophy size={11} color={tone.solid} />
              <Text style={[styles.rankText, { color: tone.ink }]}>
                {/* Dense, all-time, section-scoped; 0 XP ⇒ 0 ⇒ "Not ranked yet", never
                    "#0". After a submit the response's own ordinal ("3rd") is fresher. */}
                {result && result.rankLabel !== '-'
                  ? `${result.rankLabel} of ${data.rankTotal}`
                  : rankOfTotal(data.rankToday, data.rankTotal)}
              </Text>
            </View>
          </View>
          <View style={styles.weekRow}>
            {data.week.map((d: { label: string; active: boolean }, i: number) => (
              <View key={i} style={styles.weekCol}>
                <View
                  style={[
                    styles.weekCell,
                    {
                      backgroundColor: d.active ? tone.solid : T.surfaceAlt,
                      borderColor: d.active ? tone.solid : T.line,
                    },
                  ]}
                >
                  {d.active ? <Icon.check size={10} color={inkOn(tone.solid)} /> : null}
                </View>
                <Text style={styles.weekLabel}>{d.label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.progStats}>
            {[
              { v: String(Sx.streak), l: 'streak' },
              { v: `${Sx.accuracy}%`, l: 'accuracy' },
              { v: String(Sx.solved), l: 'solved' },
              { v: Sx.avgTime, l: 'avg' },
            ].map((s, i) => (
              <View key={i} style={{ flex: 1 }}>
                <Text style={styles.progStatV}>{s.v}</Text>
                <Text style={styles.progStatL}>{s.l}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* The XP and streak the SUBMIT actually awarded, not the question's advertised
          values (they match at 20/correct today, but the response is the source of truth). */}
      <Celebration
        show={celebrate}
        onClose={() => setCelebrate(false)}
        xp={xpEarned}
        accent={tone}
        title="Spot on!"
        subtitle={`${data.topic} — nailed it.`}
        streak={streakNow}
      />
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
  retryText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: ORANGE.solid },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  qCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    overflow: 'hidden',
  },
  qHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  qHeadIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qHeadText: { fontFamily: FONTS.monoBold, fontSize: 11, letterSpacing: 0.5 },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 15,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  optMark: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optMarkText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  explain: { borderWidth: 1, borderRadius: 12, padding: 13 },
  explainHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  explainTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5 },
  explainText: { fontFamily: FONTS.sans, fontSize: 13, color: T.ink, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 9 },
  skipBtn: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.muted },
  progCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  progHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 13 },
  progTitle: { fontFamily: FONTS.sansBold, fontSize: 13, color: T.ink },
  rankPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginLeft: 'auto',
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  rankText: { fontFamily: FONTS.monoBold, fontSize: 11 },
  weekRow: { flexDirection: 'row', gap: 5, marginBottom: 13 },
  weekCol: { flex: 1, alignItems: 'center', gap: 4 },
  weekCell: {
    width: '100%',
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekLabel: { fontFamily: FONTS.mono, fontSize: 8.5, color: T.mutedSoft },
  progStats: { flexDirection: 'row', gap: 10 },
  progStatV: { fontFamily: FONTS.monoBold, fontSize: 15, color: T.ink },
  progStatL: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    color: T.mutedSoft,
    textTransform: 'uppercase',
  },
});
