// Discussions home — the channel list (search + course/club sections). Tapping a channel
// opens its thread. Server data via TanStack Query; live channel-list updates via the
// realtime FEATURE FEED (+ the personal notify inbox). Failures surface via the global popup.
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader } from '@core/components';
import { useTranslation } from '@core/i18n';
import { realtime, useRealtimeSubscription, type RealtimeEnvelope } from '@core/realtime';
import { useQueryClient } from '@tanstack/react-query';

import { ChannelRow } from '../components/ChannelRow';
import { PageHeader } from '../components/common';
import { Icon } from '../Icons';
import { GROUP_ORDER, KIND_META } from '../constants';
import { discussionsKeys, invalidateChannels, useChannels } from '../hooks/useDiscussions';
import { DISCUSSIONS_FEATURE_ID, discussionsApi } from '../services/discussionsApi';
import { FONTS, PRIMARY, T } from '../theme';
import type { DiscussionsStackParamList } from '../types';

type Nav = NativeStackNavigationProp<DiscussionsStackParamList>;

/** Realtime types that change the channel list (feed + notify inbox). */
const FEED_TYPES = new Set([
  'chat.message.new',
  'channel.created',
  'channel.removed',
  'channel.archived',
  'channel.unarchived',
  'channel.updated',
]);

export const DiscussionsScreen = (): JSX.Element => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const qc = useQueryClient();

  const [query, setQuery] = useState('');

  // DSC_049: navigating away from the list resets any altered state (the search text)
  // back to default, so re-entering the screen starts clean instead of retaining the
  // previously typed search.
  useFocusEffect(
    useCallback(
      () => () => {
        setQuery('');
      },
      [],
    ),
  );

  const channelsQ = useChannels('all', '');
  const channels = channelsQ.data ?? [];

  // DSC_023 — every time the user lands on the channel list, refetch so it shows the
  // latest data from the API. The list screen stays mounted under the thread (native
  // stack), so navigating back doesn't remount/refetch on its own; drive it off focus.
  // The first focus is skipped — the query's own mount fetch already covers it.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void channelsQ.refetch();
    }, [channelsQ]),
  );

  // Apply a feed/notify event: refetch the channel list (REST is the source of truth).
  const applyFeed = useCallback(
    (e: RealtimeEnvelope) => {
      if (FEED_TYPES.has(e.type)) invalidateChannels(qc);
    },
    [qc],
  );

  // DSC_046: kick off the channel's latest-messages fetch the moment its row is tapped, so
  // the network round-trip overlaps the push transition instead of only starting once the
  // thread mounts. By the time the thread settles the fresh page is usually already in the
  // cache, so messages received while away no longer "pop in" a beat later. The thread's
  // own `refetchOnMount` de-dupes onto this in-flight request rather than firing a 2nd one.
  const prefetchThread = useCallback(
    (channelId: number) => {
      void qc.prefetchQuery({
        queryKey: discussionsKeys.messages(channelId),
        queryFn: () => discussionsApi.getMessages({ channelId }),
        staleTime: 0,
      });
    },
    [qc],
  );

  // FEATURE FEED — live channel-list updates for channels the user isn't currently viewing.
  useRealtimeSubscription(
    { featureId: DISCUSSIONS_FEATURE_ID, scope: 'feature' },
    { onEvent: applyFeed },
  );

  // NOTIFY inbox (back-compat) — some backend versions publish feed events here instead.
  useEffect(() => realtime.onNotify(applyFeed), [applyFeed]);

  const filtered = channels.filter(
    (c) => !query.trim() || c.name.toLowerCase().includes(query.toLowerCase()),
  );
  const noMatches = filtered.length === 0;

  return (
    <View style={styles.screen}>
      <PageHeader
        title={t('discussions.title')}
        subtitle={t('discussions.subtitle')}
        onBack={() => navigation.goBack()}
        topInset={insets.top}
      />

      {channelsQ.isPending ? (
        <View style={styles.center}>
          <Loader label={t('discussions.loading')} color={PRIMARY} />
        </View>
      ) : (
        <KeyboardAwareScrollView
          bottomOffset={24}
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={channelsQ.isRefetching}
              onRefresh={() => void channelsQ.refetch()}
              tintColor={PRIMARY}
            />
          }
        >
          <View style={styles.searchWrap}>
            <Icon.search size={15} color={T.mutedSoft} style={styles.searchIcon} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              // DSC_047: cap the search input at 20 characters.
              maxLength={20}
              placeholder={t('discussions.searchChannels')}
              placeholderTextColor={T.mutedSoft}
              style={styles.searchInput}
            />
          </View>

          {noMatches ? (
            <View style={styles.emptyBlock}>
              <Text style={styles.emptyTitle}>{t('discussions.noChannelsTitle')}</Text>
              <Text style={styles.emptyBody}>{t('discussions.noChannelsBody')}</Text>
            </View>
          ) : (
            GROUP_ORDER.map((kind) => {
              const list = filtered.filter((c) => c.kind === kind);
              if (list.length === 0) return null;
              const GroupIcon = KIND_META[kind].icon;
              return (
                <View key={kind} style={styles.group}>
                  <View style={styles.groupHead}>
                    <GroupIcon size={14} color={KIND_META[kind].tone.solid} />
                    <Text style={styles.groupTitle}>{t(KIND_META[kind].groupKey)}</Text>
                    <Text style={styles.groupCount}>{list.length}</Text>
                  </View>
                  <View style={{ gap: 9 }}>
                    {list.map((c) => (
                      <ChannelRow
                        key={c.id}
                        channel={c}
                        onPress={() => {
                          prefetchThread(c.id); // DSC_046: warm the cache during the transition
                          navigation.navigate('DiscussionThread', {
                            channelId: c.id,
                            channelName: c.name,
                          });
                        }}
                      />
                    ))}
                  </View>
                </View>
              );
            })
          )}
        </KeyboardAwareScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  body: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 30, gap: 18 },
  searchWrap: { justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 13, zIndex: 1 },
  searchInput: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    paddingVertical: 10,
    paddingLeft: 38,
    paddingRight: 12,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.surface,
  },
  group: { gap: 10 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  groupCount: { marginLeft: 'auto', fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  emptyBlock: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 6 },
  emptyTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink, textAlign: 'center' },
  emptyBody: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, textAlign: 'center' },
});
