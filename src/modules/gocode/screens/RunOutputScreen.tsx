// Run output — a submission_type=1 response has NO test_results, only raw
// output/stderr/cmpinfo + metrics. We show exactly that (the prototype's per-case
// grid only applies to a graded Submit), keeping the UI honest.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, Touchable } from '@core/components';
import { useAppSelector } from '@store/hooks';

import { Eyebrow, PageHeader, PrimaryButton, cardStyle } from '../components';
import { Icon } from '../Icons';
import { STATUS_ACCEPTED } from '../constants';
import { useQuestionDetails } from '../hooks/useGoCode';
import { selectRunResult } from '../store/slice';
import { FONTS, ST, T, TONE } from '../theme';
import type { GoCodeStackParamList } from '../types';
import { verdictMeta } from '../utils';

type Nav = NativeStackNavigationProp<GoCodeStackParamList>;
type Rt = RouteProp<GoCodeStackParamList, 'RunOutput'>;

export const RunOutputScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const result = useAppSelector(selectRunResult(params.questionId));
  const details = useQuestionDetails(params.categoryLevelId, params.questionId);

  const accepted = result?.status_code === STATUS_ACCEPTED;
  const m = result ? verdictMeta(result.status_name, accepted) : null;

  return (
    <View style={styles.fill}>
      <PageHeader
        topInset={insets.top}
        title="Run results"
        subtitle={
          details.data
            ? `${details.data.title} · ${details.data.languages[0]?.language ?? ''}`
            : undefined
        }
        onBack={() => navigation.goBack()}
      />
      {!result ? (
        <EmptyState title="No run yet" body="Run your code from the editor to see output here." />
      ) : (
        <>
          <ScrollView
            contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}
            showsVerticalScrollIndicator={false}
          >
            <View style={[cardStyle, styles.headCard]}>
              <View
                style={[
                  styles.headIcon,
                  { backgroundColor: accepted ? ST.successSoft : ST.warningSoft },
                ]}
              >
                {accepted ? (
                  <Icon.check size={18} color={ST.success} />
                ) : (
                  <Icon.info size={18} color={ST.warning} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Eyebrow>Test run</Eyebrow>
                <Text style={[styles.verdict, { color: m?.fg }]}>{m?.label}</Text>
              </View>
              <Text style={styles.metrics}>
                {result.time_taken}s · {result.memory}KB
              </Text>
            </View>

            <OutBlock label="Input" value={details.data?.sample_input || '(none)'} tone="neutral" />
            <OutBlock
              label="Output"
              value={result.output || '(no output)'}
              tone={accepted ? 'good' : 'neutral'}
            />
            {result.error ? <OutBlock label="Stderr" value={result.error} tone="bad" /> : null}
            {result.cmpinfo ? (
              <OutBlock label="Compiler" value={result.cmpinfo} tone="bad" />
            ) : null}
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            <Touchable
              accessibilityLabel="Run again"
              onPress={() => navigation.goBack()}
              style={styles.runAgain}
            >
              <Icon.refresh size={13} color={TONE.solid} />
              <Text style={styles.runAgainText}>Back to editor</Text>
            </Touchable>
            <PrimaryButton
              label="Submit"
              leftIcon="check"
              onPress={() => navigation.goBack()}
              height={46}
              style={{ flex: 1.4 }}
            />
          </View>
        </>
      )}
    </View>
  );
};

const OutBlock = ({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'neutral' | 'good' | 'bad';
}): JSX.Element => {
  const fg = tone === 'good' ? ST.success : tone === 'bad' ? ST.danger : T.ink;
  const bg = tone === 'good' ? ST.successSoft : tone === 'bad' ? ST.dangerSoft : T.surfaceAlt;
  return (
    <View>
      <Text style={styles.outLabel}>{label.toUpperCase()}</Text>
      <View style={[styles.outBox, { backgroundColor: bg }]}>
        <Text style={[styles.outText, { color: fg }]}>{value}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: T.bg },
  headCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verdict: { fontFamily: FONTS.serif, fontSize: 16, marginTop: 2 },
  metrics: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  outLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  outBox: { borderRadius: 9, padding: 12 },
  outText: { fontFamily: FONTS.mono, fontSize: 12.5, lineHeight: 20 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  runAgain: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TONE.solid,
    backgroundColor: TONE.soft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  runAgainText: { fontFamily: FONTS.sansBold, fontSize: 14, color: TONE.ink },
});
