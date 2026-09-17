// Discussions home — the channel list (search + course/club sections). Tapping a channel
// opens its thread. Server data via TanStack Query; live channel-list updates via the
// realtime FEATURE FEED (+ the personal notify inbox). Failures surface via the global popup.
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';
import { realtime, useRealtimeSubscription, type RealtimeEnvelope } from '@core/realtime';
import { useQueryClient } from '@tanstack/react-query';

import { ChannelRow } from '../components/ChannelRow';
import { PageHeader } from '../components/common';
import { Icon } from '../Icons';
import { GROUP_ORDER, KIND_META } from '../constants';
import {
  applyIncomingToList,
  discussionsKeys,
  invalidateChannels,
  useChannels,
} from '../hooks/useDiscussions';
import { DISCUSSIONS_FEATURE_ID, discussionsApi } from '../services/discussionsApi';
import { FONTS, PRIMARY, T } from '../theme';
import type { Channel, DiscussionsStackParamList, EvMessageNew } from '../types';

type Nav = NativeStackNavigationProp<DiscussionsStackParamList>;

/** Channel-lifecycle events that genuinely need a list refetch (rare — a faculty
 *  creates / removes / archives / renames a channel). A new *message* does NOT belong
 *  here: it's patched into the cache in place (see `applyFeed`), so a busy set of
 *  channels no longer refetches `getChannels` on every incoming message. */
const LIFECYCLE_TYPES = new Set([
  'channel.created',
  'channel.removed',
  'channel.archived',
  'channel.unarchived',
  'channel.updated',
]);

// Channel-list filter chips (parity with the faculty app). Every chip is backed by an
// existing field on the Channel list item — no API change. `all` / unread / mentions /
// pinned filter the ACTIVE (non-archived) channels within the existing kind-grouped
// layout (Option A); `archived` swaps the set to archived channels (folding the old
// collapsible "Archived" section behind its own chip so there's a single affordance).
type ChipKey = 'all' | 'unread' | 'mentions' | 'pinned' | 'archived';
// `as const` keeps each labelKey a string LITERAL so the strongly-typed t() accepts it
// (a plain `string` annotation widens it and fails typecheck); `satisfies` validates the shape.
const CHIPS = [
  { key: 'all', labelKey: 'discussions.filterAll' },
  { key: 'unread', labelKey: 'discussions.filterUnread' },
  { key: 'mentions', labelKey: 'discussions.filterMentions' },
  { key: 'pinned', labelKey: 'discussions.filterPinned' },
  { key: 'archived', labelKey: 'discussions.filterArchived' },
] as const satisfies readonly { key: ChipKey; labelKey: string }[];

export const DiscussionsScreen = (): JSX.Element => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const qc = useQueryClient();

  const [query, setQuery] = useState('');
  // Active filter chip (All by default).
  const [chip, setChip] = useState<ChipKey>('all');

  // DSC_049: navigating away from the list resets any altered state (search text + the
  // active filter chip) back to default, so re-entering the screen starts clean instead
  // of retaining the previous search / filter.
  useFocusEffect(
    useCallback(
      () => () => {
        setQuery('');
        setChip('all');
      },
      [],
    ),
  );

  const channelsQ = useChannels('all', '');
  const channels = channelsQ.data ?? [];

  // Pull-to-refresh uses its OWN flag, NOT `channelsQ.isRefetching` — otherwise the
  // background focus refetch (below) programmatically shows the RefreshControl spinner,
  // which on iOS insets the list content and leaves a blank gap at the top that only
  // clears when the user scrolls. This flag flips true only on a real user pull.
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void qc
      .refetchQueries({ queryKey: [...discussionsKeys.all, 'channels'] })
      .finally(() => setRefreshing(false));
  }, [qc]);

  // DSC_023 — every time the user lands on the channel list, refetch so it shows the
  // latest data from the API. The list screen stays mounted under the thread (native
  // stack), so navigating back doesn't remount/refetch on its own; drive it off focus.
  // The first focus is skipped — the query's own mount fetch already covers it.
  //
  // ⚠️ The refetch MUST go through the stable `qc`, NOT `channelsQ.refetch`. `channelsQ`
  // gets a fresh identity on every query-state change (isFetching/dataUpdatedAt), so
  // depending on it here made `useFocusEffect` re-run its callback after each refetch →
  // refetch → new `channelsQ` → re-run → an unbounded `getChannels` loop (non-stop on
  // iOS + Android). `qc` is stable, so the callback runs once per actual focus.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void qc.refetchQueries({ queryKey: [...discussionsKeys.all, 'channels'] });
    }, [qc]),
  );

  // Apply a feed event. A NEW MESSAGE patches the affected row in place (bump unread +
  // preview + float) — no `getChannels` refetch. Only channel-lifecycle events refetch,
  // and those are rare. The feature feed is focus-scoped (released while a thread is
  // open), so this fires only on the list; the open channel is reconciled by the
  // focus refetch on return.
  const applyFeed = useCallback(
    (e: RealtimeEnvelope) => {
      if (e.type === 'chat.message.new') {
        const p = e.payload as EvMessageNew;
        if (p?.channel_id == null) return;
        applyIncomingToList(qc, p.channel_id, {
          preview: p.preview ?? p.content,
          senderName: p.from_name ?? p.sender_name,
          createdAt: p.created_at,
        });
        return;
      }
      if (LIFECYCLE_TYPES.has(e.type)) invalidateChannels(qc);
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

  // Active vs archived split. Active channels feed All/Unread/Mentions/Pinned; archived
  // channels are their own chip (they carry no unread/mentions once archived).
  // Deliberately taken from the UNSEARCHED list: the chips and the search are independent
  // controls, so a chip's number is the full count for that status and typing a search
  // must not move it. Searching narrows the VISIBLE rows only (see `searched*` below).
  const activeChannels = channels.filter((c) => !c.isArchived);
  const archivedChannels = channels.filter((c) => c.isArchived);
  // Per-chip counts (client-computed from the fields already on each row).
  const counts: Record<ChipKey, number> = {
    all: activeChannels.length,
    unread: activeChannels.filter((c) => c.unreadCount > 0).length,
    mentions: activeChannels.filter((c) => c.hasMention).length,
    pinned: activeChannels.filter((c) => c.isPinned).length,
    archived: archivedChannels.length,
  };
  const matchesSearch = (c: Channel): boolean => {
    const q = query.trim().toLowerCase();
    return !q || c.name.toLowerCase().includes(q);
  };
  const searchedActive = activeChannels.filter(matchesSearch);
  const searchedArchived = archivedChannels.filter(matchesSearch);
  // The set the grouped list renders, per the active chip.
  const visible =
    chip === 'archived'
      ? searchedArchived
      : chip === 'unread'
        ? searchedActive.filter((c) => c.unreadCount > 0)
        : chip === 'mentions'
          ? searchedActive.filter((c) => c.hasMention)
          : chip === 'pinned'
            ? searchedActive.filter((c) => c.isPinned)
            : searchedActive;
  // Nothing matches anywhere (vs the current chip being empty) — picks the empty copy.
  const noneAtAll = searchedActive.length === 0 && searchedArchived.length === 0;

  const openChannel = (channelId: number, channelName: string): void => {
    prefetchThread(channelId); // DSC_046: warm the cache during the transition
    navigation.navigate('DiscussionThread', { channelId, channelName });
  };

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
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />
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

          {/* Filter chips (Option A: filter within the existing grouped layout). Backed
              by fields already on each channel; counts are client-computed. Horizontally
              scrollable so all five fit on narrow screens. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
            keyboardShouldPersistTaps="handled"
          >
            {CHIPS.map((c) => {
              const on = chip === c.key;
              return (
                <Touchable
                  key={c.key}
                  accessibilityLabel={t(c.labelKey)}
                  onPress={() => setChip(c.key)}
                  style={[styles.chip, on ? styles.chipOn : null]}
                >
                  <Text style={[styles.chipText, on ? styles.chipTextOn : null]}>
                    {t(c.labelKey)}
                  </Text>
                  <View style={[styles.chipCount, on ? styles.chipCountOn : null]}>
                    <Text style={[styles.chipCountText, on ? styles.chipCountTextOn : null]}>
                      {counts[c.key]}
                    </Text>
                  </View>
                </Touchable>
              );
            })}
          </ScrollView>

          {noneAtAll || visible.length === 0 ? (
            <View style={styles.emptyBlock}>
              <Text style={styles.emptyTitle}>{t('discussions.noChannelsTitle')}</Text>
              <Text style={styles.emptyBody}>
                {/* Three cases: nothing matches the search at all, the search matched but
                    not inside this chip, or the chip is simply empty. */}
                {noneAtAll
                  ? t('discussions.noChannelsBody')
                  : query.trim()
                    ? t('discussions.filterSearchEmpty')
                    : t('discussions.filterEmpty')}
              </Text>
            </View>
          ) : (
            GROUP_ORDER.map((kind) => {
              // Pinned channels float to the top of their group (stable sort keeps the
              // server order — recent activity — among channels with the same pin state).
              const list = visible
                .filter((c) => c.kind === kind)
                .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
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
                        onPress={() => openChannel(c.id, c.name)}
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
  chipsRow: { gap: 8, paddingRight: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  chipOn: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  chipText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: T.muted },
  chipTextOn: { color: '#fff' },
  chipCount: {
    minWidth: 18,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 9,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipCountOn: { backgroundColor: 'rgba(255,255,255,0.25)' },
  chipCountText: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.muted },
  chipCountTextOn: { color: '#fff' },
  group: { gap: 10 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  groupTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  groupCount: { marginLeft: 'auto', fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  emptyBlock: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 6 },
  emptyTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink, textAlign: 'center' },
  emptyBody: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, textAlign: 'center' },
});
