// Machine-learning problems — the prototype's `PgmMlList`.
//
// Each row shows the three medals and the student's best metric so far. There is no loading
// state: the catalogue is in the app (services/mlProblems.ts) and progress comes from MMKV.
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';
import { useAppSelector } from '@store/hooks';

import { Icon } from '../Icons';
import { Card, PageHeader } from '../components';
import { ML_PROBLEMS, tierFor } from '../services/mlProblems';
import { selectPlaygroundState } from '../store/slice';
import { ED, FONTS, T, TIER_C } from '../theme';
import type { MlProblem, PlaygroundStackParamList } from '../types';

type Nav = NativeStackNavigationProp<PlaygroundStackParamList>;

const fmtBest = (p: MlProblem, best: number): string =>
  p.task === 'regression' ? `BEST ${best.toFixed(2)}` : `BEST ${Math.round(best * 100)}%`;

export const MlListScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { ml } = useAppSelector(selectPlaygroundState);

  return (
    <View style={styles.root}>
      <PageHeader
        title="Machine learning"
        subtitle="Notebook problems, scored on data you can't see"
        onBack={() => navigation.goBack()}
      />
      <View style={[styles.list, { paddingBottom: 28 + insets.bottom }]}>
        {ML_PROBLEMS.map((p) => {
          const state = ml[p.id];
          const best = state?.best;
          const tier = best != null ? tierFor(p, best) : null;
          return (
            <Touchable
              key={p.id}
              accessibilityLabel={p.title}
              onPress={() => navigation.navigate('MlProblem', { problemId: p.id })}
            >
              <Card>
                <View style={styles.head}>
                  <View style={styles.icon}>
                    <Icon.notebook size={18} color={ED.text} />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.title}>{p.title}</Text>
                    <Text style={styles.meta}>
                      {p.task.toUpperCase()} ·{' '}
                      {p.mode === 'Guided' ? `${p.steps?.length ?? 0} GUIDED STEPS` : 'OPEN-ENDED'}
                    </Text>
                  </View>
                  <Icon.chevronRight size={16} color={T.mutedSoft} />
                </View>
                <View style={styles.medals}>
                  {p.tiers.map((t) => {
                    const got = best != null && best >= t.threshold;
                    return (
                      <Text
                        key={t.name}
                        style={[
                          styles.medal,
                          got
                            ? { color: '#fff', backgroundColor: TIER_C[t.name] }
                            : { color: T.muted, backgroundColor: T.surfaceAlt },
                        ]}
                      >
                        {t.name[0]}
                      </Text>
                    );
                  })}
                  <Text style={[styles.best, { color: tier ? TIER_C[tier.name] : T.mutedSoft }]}>
                    {best != null ? fmtBest(p, best) : 'NOT ATTEMPTED'}
                  </Text>
                </View>
              </Card>
            </Touchable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1, minWidth: 0 },
  list: { paddingTop: 14, paddingRight: 16, paddingBottom: 28, paddingLeft: 16, gap: 11 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: ED.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // serif 17 — the design's problem title
  title: { fontFamily: FONTS.serif, fontSize: 17, lineHeight: 22, color: T.ink },
  meta: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, marginTop: 3 },
  medals: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 11 },
  medal: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  best: { marginLeft: 'auto', fontFamily: FONTS.monoBold, fontSize: 11 },
});
