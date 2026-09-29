// Submit success — maps a submission_type=2 response (score/points/streak/
// test_results/time/memory) to the celebration + performance + per-case results.
// The "Achievement unlocked" card is MOCK (no API). Handles non-accepted verdicts.
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, Touchable } from '@core/components';
import { useAppSelector } from '@store/hooks';

import { Celebration } from '../Celebration';
import { Bar, Diff, Eyebrow, PrimaryButton, SecHead, cardStyle } from '../components';
import { Icon } from '../Icons';
import { STATUS_ACCEPTED } from '../constants';
import { useCategoryQuestions } from '../hooks/useGoCode';
import { selectSubmitResult } from '../store/slice';
import { FONTS, ST, T } from '../theme';
import type { GoCodeStackParamList } from '../types';
import { formatMemory, formatRuntime, verdictMeta } from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'SubmitSuccess'>;

export const SubmitSuccessScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const result = useAppSelector(selectSubmitResult(params.questionId));
  const questions = useCategoryQuestions(params.categoryLevelId);
  const accepted = result?.status_code === STATUS_ACCEPTED && (result?.all_tests_passed ?? false);
  const [celebrate, setCelebrate] = useState(accepted);

  // GC_011 — "Up next" lists EVERY in-progress (status === 0), unlocked question in the
  // track — not just the single next one — excluding the question just submitted. The
  // "Next problem" button targets the first of them.
  const upNextList = useMemo(() => {
    const list = questions.data?.questions ?? [];
    return list
      .filter((q) => q.question_id !== params.questionId && q.status === 0 && q.is_locked !== 1)
      .sort((a, b) => a.order_index - b.order_index);
  }, [questions.data, params.questionId]);
  // ISS_018 — the "Next problem" BUTTON advances to the next UNSOLVED, unlocked question in
  // track order — not only an in-progress one. The problem after this is often a fresh
  // "to-do" (status < 0), which upNextList (in-progress only, status === 0) excludes, so the
  // button used to fall straight back to the track ("redirected to the questions page").
  // Falls back to the earliest unsolved when this was the last in order; only a fully-solved
  // track returns to the track. Applies across All / language / By-topic tracks alike.
  const nextProblem = useMemo(() => {
    const list = questions.data?.questions ?? [];
    const currentOrder =
      list.find((q) => q.question_id === params.questionId)?.order_index ?? -Infinity;
    const unsolved = list
      .filter((q) => q.question_id !== params.questionId && q.is_locked !== 1 && q.status <= 0)
      .sort((a, b) => a.order_index - b.order_index);
    return unsolved.find((q) => q.order_index > currentOrder) ?? unsolved[0];
  }, [questions.data, params.questionId]);

  // GC_021/022 — the submit step resets the stack to [Home, TrackDetail, SubmitSuccess], so
  // SubmitSuccess always sits directly on the track. A plain goBack() pops to it with the
  // normal back (left→right) animation — same as 3→2 — instead of a stack-replacing reset.
  const goToTrack = (): void => navigation.goBack();

  if (!result) {
    return (
      <View style={styles.fill}>
        <View style={[styles.closeBar, { paddingTop: insets.top + 12 }]}>
          <Touchable accessibilityLabel="Close" onPress={goToTrack} style={styles.closeBtn}>
            <Icon.x size={16} color={T.muted} />
          </Touchable>
        </View>
        <EmptyState title="No submission yet" body="Submit your code to see the result here." />
      </View>
    );
  }

  const m = verdictMeta(result.status_name, accepted);
  const passedCount = result.test_results.filter((t) => t.passed).length;

  return (
    <View style={styles.fill}>
      <Celebration
        visible={celebrate}
        onClose={() => setCelebrate(false)}
        xp={Math.round(result.points_earned)}
        title={accepted ? 'Accepted!' : m.label}
        subtitle={
          accepted
            ? `All ${result.test_results.length} tests passed · solution submitted.`
            : `${passedCount} / ${result.test_results.length} tests passed.`
        }
        streak={result.current_streak}
      />

      <View style={[styles.closeBar, { paddingTop: insets.top + 12 }]}>
        <Touchable accessibilityLabel="Close" onPress={goToTrack} style={styles.closeBtn}>
          <Icon.x size={16} color={T.muted} />
        </Touchable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            cardStyle,
            styles.resultCard,
            { borderColor: `${accepted ? ST.success : ST.danger}40` },
          ]}
        >
          <View
            style={[styles.resultBadge, { backgroundColor: accepted ? ST.success : ST.danger }]}
          >
            {accepted ? (
              <Icon.check size={36} color="#fff" strokeWidth={2.6} />
            ) : (
              <Icon.x size={32} color="#fff" />
            )}
          </View>
          <Eyebrow
            color={accepted ? ST.success : ST.danger}
            style={{ marginTop: 14, textAlign: 'center' }}
          >
            {passedCount} / {result.test_results.length} tests passed
          </Eyebrow>
          <Text style={styles.resultTitle}>{accepted ? 'Accepted.' : m.label}</Text>
          <View style={styles.statTiles}>
            {[
              ['Points', `+${Math.round(result.points_earned)}`],
              ['Streak', `${result.current_streak} 🔥`],
              ['Score', `${result.score}`],
            ].map(([l, v]) => (
              <View key={l} style={styles.statTile}>
                <Eyebrow>{l}</Eyebrow>
                <Text style={styles.statTileValue}>{v}</Text>
              </View>
            ))}
          </View>
          {accepted && Math.round(result.points_earned) === 0 ? (
            <Text style={styles.noPointsNote}>No additional points for this submission.</Text>
          ) : null}
        </View>

        <View style={cardStyle}>
          <Eyebrow>Performance</Eyebrow>
          <View style={styles.perfRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.perfHead}>
                <Text style={styles.perfLabel}>RUNTIME</Text>
                {/* Units follow the engine that graded this run (ms/MB on judge0). */}
                <Text style={styles.perfValue}>{formatRuntime(result)}</Text>
              </View>
              {/* GC_020 — the bar is a relative indicator (there's no absolute scale from
                  the judge). Show it EMPTY when nothing executed (e.g. a compile error), so a
                  0 runtime no longer renders as a partly-filled bar. */}
              <Bar
                value={(result.time_taken ?? 0) > 0 ? 70 : 0}
                color={ST.success}
                style={{ marginTop: 6 }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.perfHead}>
                <Text style={styles.perfLabel}>MEMORY</Text>
                <Text style={styles.perfValue}>{formatMemory(result)}</Text>
              </View>
              {/* GC_020 — empty when nothing executed. */}
              <Bar
                value={(result.memory ?? 0) > 0 ? 64 : 0}
                color={ST.warning}
                style={{ marginTop: 6 }}
              />
            </View>
          </View>
        </View>

        {/* Per-case test list intentionally omitted to match the design (#27) — the
            accepted screen shows the pass count + performance, not each case. */}

        {upNextList.length > 0 ? (
          <View>
            <SecHead label="Up next in this track" />
            <View style={{ gap: 10 }}>
              {upNextList.map((item) => (
                <Touchable
                  key={item.question_id}
                  accessibilityLabel={item.title}
                  onPress={() =>
                    navigation.replace('ProblemDetail', {
                      categoryLevelId: params.categoryLevelId,
                      questionId: item.question_id,
                    })
                  }
                  style={[cardStyle, styles.upNext]}
                >
                  <Text style={styles.upIndex}>{String(item.order_index).padStart(2, '0')}</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.upTitle}>{item.title}</Text>
                    <View style={styles.upMetaRow}>
                      <Diff d={item.difficulty} />
                      {item.topics.slice(0, 1).map((t) => (
                        <Text key={t} style={styles.upTag}>
                          {t}
                        </Text>
                      ))}
                    </View>
                  </View>
                  <Icon.chevronRight size={16} color={T.mutedSoft} />
                </Touchable>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Touchable
          accessibilityLabel="See solution"
          onPress={() =>
            navigation.navigate('Solution', {
              categoryLevelId: params.categoryLevelId,
              questionId: params.questionId,
            })
          }
          style={styles.solutionBtn}
        >
          <Text style={styles.solutionText}>See solution</Text>
        </Touchable>
        <PrimaryButton
          label="Next problem"
          rightIcon="arrowRight"
          onPress={() =>
            nextProblem
              ? navigation.replace('ProblemDetail', {
                  categoryLevelId: params.categoryLevelId,
                  questionId: nextProblem.question_id,
                })
              : goToTrack()
          }
          height={46}
          style={{ flex: 1.4 }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  closeBar: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultCard: { alignItems: 'center', padding: 22 },
  resultBadge: {
    width: 70,
    height: 70,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultTitle: {
    fontFamily: FONTS.serifItalic,
    fontSize: 26,
    color: T.ink,
    marginTop: 6,
    letterSpacing: -0.4,
  },
  statTiles: { flexDirection: 'row', gap: 8, marginTop: 16 },
  statTile: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    minWidth: 78,
    alignItems: 'center',
  },
  statTileValue: { fontFamily: FONTS.monoBold, fontSize: 17, color: T.ink, marginTop: 4 },
  noPointsNote: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 12 },
  perfRow: { flexDirection: 'row', gap: 16, marginTop: 12 },
  perfHead: { flexDirection: 'row', justifyContent: 'space-between' },
  perfLabel: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  perfValue: { fontSize: 11, fontFamily: FONTS.mono, color: T.ink },
  upNext: { flexDirection: 'row', gap: 11, alignItems: 'center' },
  upIndex: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.mutedSoft },
  upTitle: { fontFamily: FONTS.serif, fontSize: 15, color: T.ink },
  upMetaRow: { flexDirection: 'row', gap: 6, marginTop: 4, alignItems: 'center' },
  upTag: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  solutionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solutionText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: T.ink },
});
