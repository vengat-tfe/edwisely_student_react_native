// Deep-link entry (activity wall → Start). The wall only knows a campaign's id, not its
// type, so probe the semester hub: a Subject campaign answers → open the hub; anything else
// is refused → open the single-form response screen. Replaces itself, so Back leaves
// straight to wherever the student came from.
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { PageHeader } from '../components/FeedbackUIKit';
import { useSemesterHub } from '../hooks/useFeedback';
import { PRIMARY, T } from '../theme';
import type { FeedbackStackParamList } from '../types';

type Nav = NativeStackNavigationProp<FeedbackStackParamList, 'FeedbackLaunch'>;
type Route = RouteProp<FeedbackStackParamList, 'FeedbackLaunch'>;

export const FeedbackLaunchScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { feedbackId } = useRoute<Route>().params;
  const hubQ = useSemesterHub(feedbackId);

  useEffect(() => {
    if (hubQ.isPending) return;
    if (hubQ.data) navigation.replace('FeedbackSemHub', { feedbackId });
    else navigation.replace('FeedbackResponse', { feedbackId });
  }, [hubQ.isPending, hubQ.data, navigation, feedbackId]);

  return (
    <View style={styles.screen}>
      <PageHeader title="Feedback" onBack={() => navigation.goBack()} />
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={PRIMARY.solid} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  loader: { paddingVertical: 48, alignItems: 'center' },
});
