// Semester (Subject) campaign hub — overall progress + one card per owed subject; each
// opens that subject's form (web SemesterHub.tsx). Errors (not started / closed / not
// assigned) come back as the backend's refusal text and render inline.
import {
  ActivityIndicator,
  AppState,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useEffect, useRef, useState } from 'react';

import { FeedbackCard } from '../components/FeedbackCard';
import {
  Banner,
  Bar,
  DescriptionBlock,
  ErrorStrip,
  PageHeader,
  pctOf,
  SectionLabel,
} from '../components/FeedbackUIKit';
import {
  istInstantMs,
  sortedSubjects,
  subjectStatus,
  termLabel,
  unavailableMessage,
} from '../data';
import { useSemesterHub } from '../hooks/useFeedback';
import { useCoalesced, useFeedbackCampaignEvents } from '../hooks/useFeedbackRealtime';
import { Icon } from '../Icons';
import { FONTS, PRIMARY, T } from '../theme';
import type { FeedbackStackParamList, SemesterHubData, SubjectToAnswer } from '../types';

type Nav = NativeStackNavigationProp<FeedbackStackParamList, 'FeedbackSemHub'>;
type Route = RouteProp<FeedbackStackParamList, 'FeedbackSemHub'>;

const subjectSubtitle = (s: SubjectToAnswer, hub: SemesterHubData): string => {
  const st = subjectStatus(s, hub);
  const parts = [s.faculty_name || 'Faculty not assigned', `${s.question_count} questions`];
  if (st === 'reopened') parts.push('Reopened for another response');
  else if (st === 'done' && hub.response_lock_mode === 'editable_until_close' && !s.is_locked)
    parts.push('Editable until closed');
  return parts.join(' · ');
};

export const FeedbackSemHubScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { feedbackId } = useRoute<Route>().params;
  const insets = useSafeAreaInsets();
  const hubQ = useSemesterHub(feedbackId);
  const hub = hubQ.data;
  const [refreshing, setRefreshing] = useState(false);

  // Live: closed / audience changed while on the hub → silent refetch (coalesced).
  const refreshSoon = useCoalesced(() => {
    void hubQ.refetch();
  });
  useFeedbackCampaignEvents(feedbackId, refreshSoon);

  // The realtime nudge is best-effort and only reaches a focused hub, so a student removed
  // from a subject while inside its form (or while the app was backgrounded) would still see
  // that card. Re-sync when the hub regains focus and when the app returns to the foreground.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void hubQ.refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && navigation.isFocused()) void hubQ.refetch();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation]);

  // End time reached while the hub is open: pending subjects become missed.
  const hubDeadline = hub?.status === 'open' ? istInstantMs(hub.doe) : null;
  useEffect(() => {
    if (hubDeadline == null) return;
    const delay = hubDeadline - Date.now() + 1000;
    if (delay > 2_147_483_647) return;
    const t = setTimeout(() => void hubQ.refetch(), Math.max(0, delay));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hubDeadline]);

  const onRefresh = (): void => {
    setRefreshing(true);
    void hubQ.refetch().finally(() => setRefreshing(false));
  };

  const term = termLabel(hub?.term ?? null);
  const total = hub?.subject_total ?? 0;
  const done = hub?.subject_done ?? 0;
  const remaining = Math.max(0, total - done);
  const allDone = total > 0 && remaining === 0;

  return (
    <View style={styles.screen}>
      <PageHeader
        title={hub?.title ?? 'Semester feedback'}
        subtitle={`${term ? `${term} · ` : ''}review each subject`}
        onBack={() => navigation.goBack()}
      />
      {hubQ.isPending ? (
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={PRIMARY.solid} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 36 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={PRIMARY.solid}
              colors={[PRIMARY.solid]}
            />
          }
        >
          {hubQ.isError || !hub ? (
            <ErrorStrip
              message={unavailableMessage(hubQ.error)}
              onRetry={() => void hubQ.refetch()}
            />
          ) : (
            <>
              <DescriptionBlock text={hub.description} style={styles.desc} />

              <View style={styles.progCard}>
                <View style={styles.progHead}>
                  <Text style={styles.progTitle}>
                    {done} of {total} done
                  </Text>
                  <Text style={styles.progPct}>{pctOf(done, total)}%</Text>
                </View>
                <Bar value={pctOf(done, total)} height={8} />
                <Text style={styles.progNote}>
                  {allDone
                    ? 'All subject feedbacks are complete — thank you!'
                    : `Complete the remaining ${remaining} to finish your semester feedback.`}
                </Text>
              </View>

              <SectionLabel>Subjects</SectionLabel>
              <View style={styles.list}>
                {sortedSubjects(hub).map((s) => {
                  const st = subjectStatus(s, hub);
                  return (
                    <FeedbackCard
                      key={s.college_subject_mapping_id}
                      title={s.subject_name}
                      subtitle={subjectSubtitle(s, hub)}
                      icon={st === 'done' || st === 'closed' ? Icon.check : Icon.book}
                      status={st}
                      onPress={() =>
                        navigation.navigate('FeedbackResponse', {
                          feedbackId,
                          csmId: s.college_subject_mapping_id,
                        })
                      }
                    />
                  );
                })}
              </View>

              {allDone ? (
                <Banner tone="success" icon={Icon.check} style={styles.doneBanner}>
                  {"Every subject is done. There's nothing left to submit."}
                </Banner>
              ) : null}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  loader: { paddingVertical: 48, alignItems: 'center' },
  body: { paddingTop: 20, paddingHorizontal: 16 },
  desc: { marginBottom: 14 },
  progCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 22,
  },
  progHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  progTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink },
  progPct: { fontSize: 12, fontFamily: FONTS.monoBold, color: PRIMARY.ink },
  progNote: {
    marginTop: 10,
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: FONTS.sans,
    color: T.muted,
  },
  list: { gap: 10 },
  doneBanner: { marginTop: 18 },
});
