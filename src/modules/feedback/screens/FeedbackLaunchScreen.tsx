// Deep-link entry (activity wall → Start). The wall only knows a campaign's id, not its
// type, so probe the semester hub: a Subject campaign answers → open the hub; anything else
// is refused → open the single-form response screen. Replaces itself, so Back leaves
// straight to wherever the student came from.
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useQuery } from '@tanstack/react-query';

import { PageHeader } from '../components/FeedbackUIKit';
import { FB_PAGE_SIZE } from '../data';
import { feedbackKeys, useSemesterHub } from '../hooks/useFeedback';
import { feedbackApi } from '../services/feedbackApi';
import { PRIMARY, T } from '../theme';
import type { FeedbackStackParamList } from '../types';

type Nav = NativeStackNavigationProp<FeedbackStackParamList, 'FeedbackLaunch'>;
type Route = RouteProp<FeedbackStackParamList, 'FeedbackLaunch'>;

// The Activity Wall's activity_id is the campaign's int tracker surrogate, not its UUID —
// resolve it through the list (getMyFeedbacks items carry tracker_activity_id). A UUID
// (any other entry point) is used as-is.
const MAX_RESOLVE_PAGES = 25;
const isTrackerId = (id: string): boolean => /^\d+$/.test(id);

const resolveFeedbackId = async (trackerId: number): Promise<string | null> => {
  for (let page = 1; page <= MAX_RESOLVE_PAGES; page += 1) {
    const res = await feedbackApi.getMyFeedbacks(page, FB_PAGE_SIZE);
    const hit = (res?.items ?? []).find((i) => i.tracker_activity_id === trackerId);
    if (hit) return hit.feedback_id;
    if (!res?.has_more) return null;
  }
  return null;
};

export const FeedbackLaunchScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { feedbackId: rawId } = useRoute<Route>().params;
  const needsResolve = isTrackerId(rawId);

  const resolveQ = useQuery({
    queryKey: [...feedbackKeys.root, 'resolve', rawId],
    queryFn: () => resolveFeedbackId(Number(rawId)),
    enabled: needsResolve,
    staleTime: 0,
    meta: { silent: true },
  });
  const feedbackId = needsResolve ? (resolveQ.data ?? '') : rawId;
  const hubQ = useSemesterHub(feedbackId, feedbackId !== '');

  useEffect(() => {
    // Not in this student's list (removed / never assigned) — land on the list, not an error.
    if (needsResolve && !resolveQ.isPending && !resolveQ.data) {
      navigation.replace('FeedbackList');
      return;
    }
    if (feedbackId === '' || hubQ.isPending) return;
    if (hubQ.data) navigation.replace('FeedbackSemHub', { feedbackId });
    else navigation.replace('FeedbackResponse', { feedbackId });
  }, [
    needsResolve,
    resolveQ.isPending,
    resolveQ.data,
    hubQ.isPending,
    hubQ.data,
    navigation,
    feedbackId,
  ]);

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
