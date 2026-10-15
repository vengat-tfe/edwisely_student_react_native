// Feedback home — search + status filter chips + ONE combined list (semester and other
// feedback together; web FeedbackHome.tsx, product decision 2026-09-21). Server-paged
// (infinite scroll) and server-searched; filter counts come from the server's
// status_counts over the whole set, never from the pages loaded so far.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Bar, Banner, ErrorStrip, PageHeader, pctOf } from '../components/FeedbackUIKit';
import { FeedbackCard } from '../components/FeedbackCard';
import {
  effectiveStatus,
  FILTER_EMPTY_MESSAGES,
  FILTER_LABELS,
  formatClosed,
  formatDue,
  formatOpens,
  iconForCampaign,
  LIST_FILTERS,
  termLabel,
  type ListFilter,
} from '../data';
import { feedbackKeys, useFeedbackList } from '../hooks/useFeedback';
import {
  useCoalesced,
  useFeedbackCampaignEvents,
  useFeedbackReopened,
} from '../hooks/useFeedbackRealtime';
import { Icon } from '../Icons';
import { ACCENT, FONTS, PRIMARY, T } from '../theme';
import type { FeedbackListItem, FeedbackStackParamList, FeedbackStatusCounts } from '../types';

type Nav = NativeStackNavigationProp<FeedbackStackParamList, 'FeedbackList'>;

const NO_COUNTS: FeedbackStatusCounts = {
  pending: 0,
  upcoming: 0,
  submitted: 0,
  missed: 0,
  closed: 0,
  reopened: 0,
};

const ItemCard = ({
  item,
  onOpen,
}: {
  item: FeedbackListItem;
  onOpen: (item: FeedbackListItem) => void;
}): JSX.Element => {
  const status = effectiveStatus(item);
  const isUpcoming = status === 'upcoming';
  const opens = formatOpens(item.start_time);
  // The campaign's own lifecycle, not the display bucket — a reopened response can still
  // belong to a closed campaign.
  const dateLabel =
    item.status === 'closed' ? formatClosed(item.closed_at, item.doe) : formatDue(item.doe);
  const bold = (s: string): JSX.Element => <Text style={styles.bold}>{s}</Text>;

  if (item.type === 'subject') {
    const total = item.subject_total ?? 0;
    const done = item.subject_done ?? 0;
    const term = termLabel(item.term);
    const lead = term ? `${term} · ` : '';
    return (
      <FeedbackCard
        title={item.title}
        description={item.description}
        subtitle={
          isUpcoming ? (
            `${lead}${opens ?? `${total} subjects to review`}`
          ) : (
            <>
              {lead}
              {total} subjects to review
              {dateLabel ? <> · {bold(dateLabel)}</> : null}
            </>
          )
        }
        icon={iconForCampaign(item.type, item.title)}
        status={status}
        isLarge
        disabled={isUpcoming}
        progressSlot={
          <View style={styles.progRow}>
            <View style={styles.flex1}>
              <Bar value={pctOf(done, total)} height={8} />
            </View>
            <Text style={styles.progText}>
              {done}/{total}
            </Text>
          </View>
        }
        onPress={() => onOpen(item)}
      />
    );
  }

  // editable_until_close keeps a submitted response re-openable while the campaign is open.
  const editableAfterSubmit =
    status === 'submitted' &&
    item.status === 'open' &&
    item.response_lock_mode === 'editable_until_close' &&
    !item.is_locked;
  const base = `${item.question_count ?? 0} questions`;
  return (
    <FeedbackCard
      title={item.title}
      description={item.description}
      subtitle={
        isUpcoming ? (
          (opens ?? base)
        ) : (
          <>
            {base}
            {dateLabel ? <> · {bold(dateLabel)}</> : null}
            {editableAfterSubmit ? ' · Editable until closed' : ''}
          </>
        )
      }
      icon={iconForCampaign(item.type, item.title)}
      status={status}
      disabled={isUpcoming}
      onPress={() => onOpen(item)}
    />
  );
};

export const FeedbackListScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<ListFilter>('all');
  const [queryInput, setQueryInput] = useState('');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Local echo keeps typing instant; the backend search fires 400ms after typing stops.
  useEffect(() => {
    const t = setTimeout(() => setSearch(queryInput.trim()), 400);
    return () => clearTimeout(t);
  }, [queryInput]);

  const qc = useQueryClient();
  const list = useFeedbackList(search);
  const { refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = list;

  // Returning from a campaign (submit/edit) re-syncs the list in place.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void refetch();
    }, [refetch]),
  );

  const pages = useMemo(() => list.data?.pages ?? [], [list.data]);
  const items = useMemo(() => pages.flatMap((p) => p?.items ?? []), [pages]);

  // ── realtime: live list without pull-to-refresh ──
  // Only campaign-level events (closed / audience changed) on the semester campaign — never
  // a classmate's submit — coalesced so a burst costs one request (same as the web).
  const refreshListSoon = useCoalesced(() => {
    void qc.invalidateQueries({ queryKey: feedbackKeys.lists });
  });
  const semesterFeedbackId = items.find((i) => i.type === 'subject')?.feedback_id ?? null;
  useFeedbackCampaignEvents(semesterFeedbackId, refreshListSoon);
  // A faculty reopen arrives on the personal inbox: re-sync the list, plus any open hub /
  // form of that campaign (the form screen never reseeds mid-edit, so drafts are safe).
  useFeedbackReopened((p) => {
    refreshListSoon();
    if (!p.feedback_id) return;
    void qc.invalidateQueries({ queryKey: feedbackKeys.hub(p.feedback_id) });
    void qc.invalidateQueries({
      queryKey: feedbackKeys.form(p.feedback_id, p.college_subject_mapping_id ?? null),
    });
  });
  const last = pages[pages.length - 1];
  const counts: Record<ListFilter, number> = {
    all: last?.total ?? 0,
    ...(last?.status_counts ?? NO_COUNTS),
  };
  const visible = filter === 'all' ? items : items.filter((i) => effectiveStatus(i) === filter);

  const loading = list.isPending;
  const error = list.isError;
  // getMyFeedbacks has no status filter — keep paging until a tab holds as many cards as
  // its server-side count says exist.
  const filterIncomplete = filter !== 'all' && !!hasNextPage && visible.length < counts[filter];
  useEffect(() => {
    if (filterIncomplete && !isFetchingNextPage && !error) void fetchNextPage();
  }, [filterIncomplete, isFetchingNextPage, error, fetchNextPage]);

  const loadMore = (): void => {
    if (hasNextPage && !isFetchingNextPage && !error) void fetchNextPage();
  };
  const onRefresh = (): void => {
    setRefreshing(true);
    void refetch().finally(() => setRefreshing(false));
  };

  const open = (item: FeedbackListItem): void => {
    if (item.type === 'subject')
      navigation.navigate('FeedbackSemHub', { feedbackId: item.feedback_id });
    else navigation.navigate('FeedbackResponse', { feedbackId: item.feedback_id });
  };

  const nothingAtAll = !loading && !error && items.length === 0;
  const nothingForFilter =
    !loading && !error && !filterIncomplete && items.length > 0 && visible.length === 0;

  const header = (
    <View>
      <View style={styles.search}>
        <Icon.search size={14} color={T.mutedSoft} />
        <TextInput
          value={queryInput}
          onChangeText={setQueryInput}
          placeholder="Search feedback by title…"
          placeholderTextColor={T.mutedSoft}
          returnKeyType="search"
          style={styles.searchInput}
        />
        {queryInput ? (
          <Touchable
            accessibilityLabel="Clear search"
            onPressIn={() => setQueryInput('')}
            onPress={() => {}}
            hitSlop={8}
          >
            <Icon.x size={14} color={T.mutedSoft} />
          </Touchable>
        ) : null}
      </View>

      {error && !loading ? (
        <View style={styles.gapBottom}>
          <ErrorStrip message="Could not load your feedback." onRetry={() => void refetch()} />
        </View>
      ) : null}

      {items.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          style={styles.chipScroll}
        >
          {LIST_FILTERS.map((f) => {
            const on = filter === f;
            return (
              <Touchable
                key={f}
                accessibilityLabel={FILTER_LABELS[f]}
                onPress={() => setFilter(f)}
                style={[
                  styles.chip,
                  {
                    borderColor: on ? ACCENT.solid : T.line,
                    backgroundColor: on ? ACCENT.soft : T.surface,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: on ? ACCENT.ink : T.muted }]}>
                  {FILTER_LABELS[f]} {counts[f]}
                </Text>
              </Touchable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );

  const footer = (
    <View>
      {loading && items.length === 0 ? (
        <View style={styles.loaderRow}>
          <ActivityIndicator size="large" color={PRIMARY.solid} />
        </View>
      ) : null}
      {(isFetchingNextPage || (filterIncomplete && visible.length === 0)) && !nothingAtAll ? (
        <View style={styles.spinnerRow}>
          <ActivityIndicator size="small" color={T.mutedSoft} />
        </View>
      ) : null}
      {nothingAtAll ? (
        <Text style={styles.emptyText}>
          {search ? `No feedback matches "${search}".` : 'No feedback is open for you right now.'}
        </Text>
      ) : null}
      {nothingForFilter && filter !== 'all' ? (
        <Text style={styles.emptyText}>{FILTER_EMPTY_MESSAGES[filter]}</Text>
      ) : null}
      <Banner tone="muted" icon={Icon.shield} style={styles.notice}>
        {
          "Feedback is not graded — there are no scores or results. You can view what you submitted, but responses can't be changed afterwards."
        }
      </Banner>
    </View>
  );

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Feedback"
        subtitle="Share your experience - responses are anonymous and help improve teaching & campus life"
        onBack={() => navigation.goBack()}
      />
      {/* ONE list for loading and loaded alike: swapping to a separate loading tree when a
          new search term starts would remount the search box (losing focus + keyboard). */}
      <FlatList
        data={visible}
        keyExtractor={(i) => String(i.feedback_id)}
        renderItem={({ item }) => <ItemCard item={item} onOpen={open} />}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 36 }]}
        keyboardShouldPersistTaps="handled"
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={PRIMARY.solid}
            colors={[PRIMARY.solid]}
          />
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  body: { paddingTop: 20, paddingHorizontal: 16 },
  sep: { height: 10 },
  gapBottom: { marginBottom: 16 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    marginBottom: 16,
  },
  searchInput: { flex: 1, fontSize: 14, fontFamily: FONTS.sans, color: T.ink, paddingVertical: 0 },
  chipScroll: { marginBottom: 16, marginHorizontal: -16 },
  chips: { gap: 6, paddingHorizontal: 16 },
  chip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 12, fontFamily: FONTS.sansMedium },
  bold: { fontFamily: FONTS.sansBold, color: T.ink },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progText: { fontSize: 12, fontFamily: FONTS.monoBold, color: PRIMARY.ink },
  loaderRow: { paddingVertical: 32, alignItems: 'center' },
  spinnerRow: { paddingVertical: 20, alignItems: 'center' },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: FONTS.sans,
    color: T.muted,
    paddingVertical: 12,
    paddingHorizontal: 2,
  },
  notice: { marginTop: 18, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14 },
});
