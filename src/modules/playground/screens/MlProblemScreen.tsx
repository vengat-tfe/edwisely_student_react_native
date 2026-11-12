// One ML problem — the prototype's `PgmMlProb`.
//
// The statement, how it is scored, the guided-step checklist (which ticks itself off from what
// the student's notebook reported), their submissions, and the button into the notebook.
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppDispatch, useAppSelector } from '@store/hooks';

import { Icon } from '../Icons';
import { Card, Eyebrow, PageHeader, PrimaryButton } from '../components';
import { mlProblem, stepDone } from '../services/mlProblems';
import { ensureMl, selectPlaygroundState } from '../store/slice';
import { FONTS, T, TIER_C } from '../theme';
import type { PlaygroundStackParamList } from '../types';
import { ago } from '../utils';

type Nav = NativeStackNavigationProp<PlaygroundStackParamList>;

export const MlProblemScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { problemId } = useRoute<RouteProp<PlaygroundStackParamList, 'MlProblem'>>().params;
  const { ml } = useAppSelector(selectPlaygroundState);

  const p = mlProblem(problemId);
  const state = ml[p.id];

  // Create this problem's starter cells on first visit, so the notebook opens with content
  // rather than one frame of nothing.
  useEffect(() => {
    dispatch(ensureMl({ problemId: p.id, starter: p.starter() }));
  }, [dispatch, p]);

  const best = state?.best;
  const steps = p.steps
    ? p.steps.map((s) => ({ ...s, ok: stepDone(s, state?.facts ?? null) }))
    : null;
  const fmt = (v: number): string =>
    p.task === 'regression' ? v.toFixed(2) : `${Math.round(v * 100)}%`;

  return (
    <View style={styles.root}>
      <PageHeader
        title={p.title}
        subtitle={`${p.task} · ${p.mode.toLowerCase()} · ${p.level.toLowerCase()}`}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex1}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.statement}>{p.statement}</Text>

        <Card>
          <Eyebrow>How it&apos;s scored</Eyebrow>
          <Text style={styles.help}>{p.metricHelp}</Text>
          <View style={styles.tiers}>
            {p.tiers.map((t) => {
              const got = best != null && best >= t.threshold;
              return (
                <View
                  key={t.name}
                  style={[
                    styles.tier,
                    got
                      ? { borderColor: TIER_C[t.name], backgroundColor: `${TIER_C[t.name]}14` }
                      : null,
                  ]}
                >
                  <Text style={[styles.tierName, { color: TIER_C[t.name] }]}>
                    {got ? '✓ ' : ''}
                    {t.name.toUpperCase()}
                  </Text>
                  <Text style={styles.tierThreshold}>≥ {fmt(t.threshold)}</Text>
                  <Text style={styles.tierPoints}>+{t.points}</Text>
                </View>
              );
            })}
          </View>
        </Card>

        {steps ? (
          <Card style={styles.stepsCard}>
            {steps.map((s, i) => (
              <View
                key={s.t}
                style={[styles.stepRow, i < steps.length - 1 ? styles.stepBorder : null]}
              >
                <View style={[styles.stepDot, s.ok ? styles.stepDotOk : null]}>
                  {s.ok ? (
                    <Icon.check size={12} color="#fff" strokeWidth={2.6} />
                  ) : (
                    <Text style={styles.stepNo}>{i + 1}</Text>
                  )}
                </View>
                <Text style={styles.stepTitle}>{s.t}</Text>
              </View>
            ))}
          </Card>
        ) : null}

        <View style={styles.notice}>
          <Icon.grid size={16} color={T.muted} style={styles.noticeIcon} />
          <Text style={styles.noticeText}>
            Notebooks are easiest on a laptop or tablet. Everything still runs here, including
            Submit, and your work is kept on this device.
          </Text>
        </View>

        {state && state.subs.length > 0 ? (
          <View>
            <Eyebrow style={styles.subsEyebrow}>Your submissions · {state.subs.length}</Eyebrow>
            {state.subs.slice(0, 3).map((s) => (
              <View key={s.id} style={styles.subRow}>
                <Text style={[styles.subScore, { color: s.tier ? TIER_C[s.tier] : T.muted }]}>
                  {p.metric}{' '}
                  {p.task === 'regression' ? s.score.toFixed(3) : `${(s.score * 100).toFixed(1)}%`}
                  {s.tier ? ` · ${s.tier}` : ''}
                </Text>
                <Text style={styles.subWhen}>{ago(s.at).toUpperCase()}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <PrimaryButton
          label="Open notebook"
          icon={Icon.notebook}
          onPress={() => navigation.navigate('Notebook', { mode: 'ml', problemId: p.id })}
          style={styles.openBtn}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1, minWidth: 0 },
  scroll: { paddingTop: 14, paddingRight: 16, paddingBottom: 24, paddingLeft: 16, gap: 14 },

  // 14 / lineHeight 1.6 → 22
  statement: { fontFamily: FONTS.sans, fontSize: 14, lineHeight: 22, color: T.ink },
  help: { fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 19, color: T.muted, marginTop: 6 },

  tiers: { flexDirection: 'row', gap: 6, marginTop: 10 },
  tier: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.bg,
  },
  tierName: { fontFamily: FONTS.monoBold, fontSize: 11 },
  tierThreshold: { fontFamily: FONTS.monoBold, fontSize: 13, color: T.ink },
  tierPoints: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft },

  stepsCard: { padding: 0, overflow: 'hidden' },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  stepBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepDotOk: { backgroundColor: '#1A9462' },
  stepNo: { fontFamily: FONTS.monoBold, fontSize: 11, color: T.muted },
  stepTitle: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },

  notice: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: T.surfaceAlt,
  },
  noticeIcon: { marginTop: 1 },
  noticeText: { flex: 1, fontFamily: FONTS.sans, fontSize: 12.5, lineHeight: 19, color: T.muted },

  subsEyebrow: { marginBottom: 8 },
  subRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  subScore: { fontFamily: FONTS.monoBold, fontSize: 13 },
  subWhen: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },

  footer: {
    flexShrink: 0,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  openBtn: { width: '100%', height: 46 },
});
