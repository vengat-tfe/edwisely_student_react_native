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
import { Bar, Chip, Diff, Eyebrow, PrimaryButton, SecHead, cardStyle } from '../components';
import { Icon } from '../Icons';
import { STATUS_ACCEPTED } from '../constants';
import { useCategoryQuestions } from '../hooks/useGoCode';
import { selectSubmitResult } from '../store/slice';
import { FONTS, ST, T, TONE } from '../theme';
import type { GoCodeStackParamList } from '../types';
import { verdictMeta } from '../utils';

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

  // Next problem = the first UNLOCKED question after the current one by order_index.
  // Only resolve once the list is loaded AND the current question is in it — never
  // guess an earlier problem when the list is missing (the cause of #15).
  const upNext = useMemo(() => {
    const list = questions.data?.questions ?? [];
    const cur = list.find((q) => q.question_id === params.questionId);
    if (!cur) return undefined;
    return list
      .filter((q) => q.order_index > cur.order_index && q.is_locked !== 1)
      .sort((a, b) => a.order_index - b.order_index)[0];
  }, [questions.data, params.questionId]);

  // Close / end-of-track returns to the level's problem list, not the GoCode home (#20).
  // Reset the stack explicitly to [GoCodeHome, TrackDetail] — a plain navigate()
  // popped past TrackDetail to the home on a deep stack, so set the stack directly.
  const goToTrack = (): void =>
    navigation.reset({
      index: 1,
      routes: [
        { name: 'GoCodeHome' },
        { name: 'TrackDetail', params: { categoryLevelId: params.categoryLevelId } },
      ],
    });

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
                <Text style={styles.perfValue}>{result.time_taken}s</Text>
              </View>
              <Bar
                value={Math.min(100, result.time_taken > 0 ? 70 : 90)}
                color={ST.success}
                style={{ marginTop: 6 }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.perfHead}>
                <Text style={styles.perfLabel}>MEMORY</Text>
                <Text style={styles.perfValue}>{result.memory}KB</Text>
              </View>
              <Bar value={64} color={ST.warning} style={{ marginTop: 6 }} />
            </View>
          </View>
        </View>

        {/* Per-case test list intentionally omitted to match the design (#27) — the
            accepted screen shows the pass count + performance, not each case. */}

        {/* MOCK — no achievements endpoint. */}
        <View style={cardStyle}>
          <View style={styles.achHead}>
            <Eyebrow>Achievement unlocked</Eyebrow>
            <Chip bg={TONE.soft} color={TONE.ink} mono>
              NEW
            </Chip>
          </View>
          <View style={styles.achRow}>
            <View style={styles.achIcon}>
              <Text style={styles.achEmoji}>🏅</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.achTitle}>First Acceptance</Text>
              <Text style={styles.achSub}>Solve a problem on your first submission.</Text>
            </View>
          </View>
        </View>

        {upNext ? (
          <View>
            <SecHead label="Up next in this track" />
            <Touchable
              accessibilityLabel={upNext.title}
              onPress={() =>
                navigation.replace('ProblemDetail', {
                  categoryLevelId: params.categoryLevelId,
                  questionId: upNext.question_id,
                })
              }
              style={[cardStyle, styles.upNext]}
            >
              <Text style={styles.upIndex}>{String(upNext.order_index).padStart(2, '0')}</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.upTitle}>{upNext.title}</Text>
                <View style={styles.upMetaRow}>
                  <Diff d={upNext.difficulty} />
                  {upNext.topics.slice(0, 1).map((t) => (
                    <Text key={t} style={styles.upTag}>
                      {t}
                    </Text>
                  ))}
                </View>
              </View>
              <Icon.chevronRight size={16} color={T.mutedSoft} />
            </Touchable>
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
            upNext
              ? navigation.replace('ProblemDetail', {
                  categoryLevelId: params.categoryLevelId,
                  questionId: upNext.question_id,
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
  achHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  achRow: { flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 10 },
  achIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: ST.warning,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achEmoji: { fontSize: 26 },
  achTitle: { fontFamily: FONTS.serif, fontSize: 15.5, color: T.ink },
  achSub: { fontSize: 12, color: T.muted, marginTop: 2 },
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
