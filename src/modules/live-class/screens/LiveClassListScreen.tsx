// Live Class list (§6.1) — mirrors the web /engage/live-class page:
//  • check-in banners on top (one per LIVE class with an unanswered open check-in)
//  • Upcoming / Past tabs with counts (Past loads lazily on first open)
//  • loading / "Couldn't load live classes · Retry" / empty states, then the class cards
// Refreshes on foreground, every 20 s near a class boundary (query refetchInterval), and on realtime
// events (channels mounted in routes.tsx). Statuses are recomputed against a ticking clock so a card
// flips to Live / Join enables without waiting for the next fetch.
import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader } from '@core/components';

import { GhostButton, Header, Tabs } from '../components/atoms';
import { CheckinBanner } from '../components/CheckinBanner';
import { ClassCard } from '../components/ClassCard';
import {
  useLiveClassActions,
  useLiveClasses,
  useNow,
  useRefreshOnForeground,
} from '../hooks/useLiveClass';
import { Icon } from '../Icons';
import { C, FONTS, ST, T } from '../theme';
import type { LiveClass, LiveClassScope, LiveClassStackParamList } from '../types';
import { pendingCheckin } from '../utils';

type Nav = NativeStackNavigationProp<LiveClassStackParamList>;

export const LiveClassListScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<LiveClassScope>('upcoming');
  const [pastVisited, setPastVisited] = useState(false);

  const upcomingQ = useLiveClasses('upcoming');
  const pastQ = useLiveClasses('past', pastVisited);
  const q = tab === 'upcoming' ? upcomingQ : pastQ;
  const now = useNow(15_000);
  const { join, checkIn } = useLiveClassActions();
  useRefreshOnForeground();

  const changeTab = (k: LiveClassScope): void => {
    if (k === 'past') setPastVisited(true);
    setTab(k);
  };

  const openDetails = useCallback(
    (c: LiveClass) => navigation.navigate('LiveClassDetail', { liveClassId: c.id, title: c.title }),
    [navigation],
  );
  const onJoin = useCallback((c: LiveClass) => void join(c.id), [join]);

  // One banner per live class whose open check-in this student hasn't answered (web parity).
  const checkins = useMemo(
    () =>
      (upcomingQ.data ?? []).flatMap((c) => {
        const ck = pendingCheckin(c, now);
        return ck ? [{ ...ck, title: c.title || 'Live class' }] : [];
      }),
    [upcomingQ.data, now],
  );

  const data = useMemo(() => q.data ?? [], [q.data]);
  // Pending only while the tab's query is actually fetching (Past is lazy until first opened).
  const loading = q.isPending && (tab === 'upcoming' || pastVisited);

  const header = (
    <View style={[styles.top, checkins.length > 0 ? styles.topSpaced : null]}>
      {checkins.map((ck) => (
        <CheckinBanner
          key={ck.id}
          classTitle={ck.title}
          closesAt={ck.closesAt}
          onCheckIn={() => void checkIn(ck.id)}
        />
      ))}
    </View>
  );

  return (
    <View style={styles.root}>
      <Header
        title="Live classes"
        subtitle="Online classes scheduled by your faculty"
        onBack={() => navigation.goBack()}
        topInset={insets.top}
      />
      <Tabs<LiveClassScope>
        active={tab}
        onChange={changeTab}
        tabs={[
          { k: 'upcoming', label: 'Upcoming', count: upcomingQ.data?.length },
          { k: 'past', label: 'Past', count: pastQ.data?.length },
        ]}
      />
      {loading ? (
        <>
          {checkins.length > 0 ? <View style={styles.topPad}>{header}</View> : null}
          <View style={styles.tabLoading}>
            <Loader fullscreen={false} label="Loading classes…" color={C.plum.solid} />
          </View>
        </>
      ) : (
        <FlatList
          data={q.isError && data.length === 0 ? [] : data}
          keyExtractor={(c) => String(c.id)}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          ListHeaderComponent={header}
          ItemSeparatorComponent={Separator}
          refreshControl={
            <RefreshControl
              refreshing={q.isRefetching}
              onRefresh={() => void q.refetch()}
              tintColor={C.plum.solid}
              colors={[C.plum.solid]}
            />
          }
          renderItem={({ item }) => (
            <ClassCard item={item} now={now} onJoin={onJoin} onDetails={openDetails} />
          )}
          ListEmptyComponent={
            q.isError ? (
              <Notice
                danger
                title="Couldn't load live classes"
                body="Something went wrong on our end — please try again."
                onRetry={() => void q.refetch()}
              />
            ) : tab === 'upcoming' ? (
              <Notice
                title="No upcoming live classes"
                body="When your faculty schedules an online class, it will show up here."
              />
            ) : (
              <Notice
                title="No past live classes"
                body="Classes you were invited to will appear here once they're over."
              />
            )
          }
        />
      )}
    </View>
  );
};

const Separator = (): JSX.Element => <View style={styles.sep} />;

const Notice = ({
  title,
  body,
  danger,
  onRetry,
}: {
  title: string;
  body: string;
  danger?: boolean;
  onRetry?: () => void;
}): JSX.Element => (
  <View style={styles.notice}>
    {danger ? (
      <Icon.info size={20} color={ST.danger} />
    ) : (
      <Icon.video size={20} color={T.mutedSoft} />
    )}
    <Text style={styles.noticeTitle}>{title}</Text>
    <Text style={styles.noticeBody}>{body}</Text>
    {onRetry ? <GhostButton label="Retry" onPress={onRetry} style={styles.retry} /> : null}
  </View>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  top: { gap: 10 },
  topSpaced: { marginBottom: 12 },
  topPad: { paddingTop: 16, paddingHorizontal: 16 },
  tabLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  list: { padding: 16 },
  sep: { height: 12 },
  notice: {
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 40,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    backgroundColor: T.surface,
  },
  noticeTitle: { fontSize: 15, lineHeight: 20, fontFamily: FONTS.sansSemibold, color: T.ink },
  noticeBody: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: FONTS.sans,
    color: T.muted,
    textAlign: 'center',
  },
  retry: { marginTop: 4 },
});
