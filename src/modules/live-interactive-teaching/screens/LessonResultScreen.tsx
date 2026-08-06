// Standalone live-assessment results — deep-linked from the Activity Wall "View Results"
// (feature 2) for a session that's already completed. Unlike LessonScreen this runs NO live
// runner: no code, no lobby, no Firestore, no useLiveAssessment. It just fetches the final
// per-student results by test_id (= the wall's activity_id) and renders the shared ResultsView.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader } from '@core/components';

import { PageHeader, PrimaryButton, ScreenWash } from '../components';
import { liveApi } from '../services/liveAssessmentApi';
import type { LiveResultData } from '../services/liveTypes';
import { T, TEAL } from '../theme';
import type { LiveInteractiveTeachingStackParamList } from '../types';

import { ResultsView } from './LessonScreen';

type Nav = NativeStackNavigationProp<LiveInteractiveTeachingStackParamList>;
type Rt = RouteProp<LiveInteractiveTeachingStackParamList, 'LessonResult'>;

export const LessonResultScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const insets = useSafeAreaInsets();
  const tone = TEAL;

  const [result, setResult] = useState<LiveResultData | null>(null);
  const [loading, setLoading] = useState(true);

  // Back exits the whole module back to the Activity Wall (mirrors LessonScreen's goHome).
  const goHome = (): void =>
    (navigation.getParent() as { goBack: () => void } | undefined)?.goBack();

  useEffect(() => {
    let alive = true;
    void liveApi
      .getResult(params.testId)
      .then((r) => {
        if (alive) setResult(r?.data ?? null);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [params.testId]);

  return (
    <View style={styles.flex}>
      <ScreenWash soft={tone.soft} />
      <PageHeader title="Results" subtitle={params.title} onBack={goHome} tone={tone} />
      {result ? (
        <ResultsView data={result} tone={tone} />
      ) : (
        <Loader label={loading ? 'Loading your results…' : 'Results aren’t available yet'} />
      )}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 18 }]}>
        <PrimaryButton label="Back to home" tone={tone} onPress={goHome} height={46} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: T.bg },
  footer: { paddingHorizontal: 18, paddingTop: 6 },
});
