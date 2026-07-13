// Logs & outcomes — every insight so far, what you did, and the change it made.
// Wired to GET /getImproveLog (student remediation Lambda), matching the web app:
// the source filters map to the API's ?tab= (From faculty → from_insights raised
// insights; Self-practice → my_practice catch-up tracks), and each row renders the
// prototype log card (date · source badge · status pill / title / action / outcome).
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, Loader, Touchable } from '@core/components';

import { PageHeader } from '../components';
import { Icon } from '../Icons';
import { useImproveLog } from '../hooks/useImproveLog';
import type { ImproveLogRow } from '../types';
import { C, FONTS, LOG_STATUS, PRIMARY, ST, T, inkOn } from '../theme';

type Filter = 'all' | 'faculty' | 'self';
const FILTERS: { k: Filter; l: string }[] = [
  { k: 'all', l: 'All' },
  { k: 'faculty', l: 'From faculty' },
  { k: 'self', l: 'Self-practice' },
];

/** API row → our status-pill key in LOG_STATUS. */
const statusKeyFor = (row: ImproveLogRow): string => {
  if (row.kind === 'insight') {
    if (row.improved) return 'improved';
    if (!row.acted) return 'not_acted';
    return row.outcome === 'declined' ? 'declined' : 'pending';
  }
  if (row.outcome === 'improved') return 'improved';
  if (row.outcome === 'declined') return 'declined';
  if (row.outcome === 'no-change') return 'no-change';
  return row.status === 'completed' ? 'pending' : 'in_progress';
};

/** The "what you did" line (web copy: Completed/Started catch-up track, Not acted…). */
const actionFor = (row: ImproveLogRow): string => {
  if (row.kind === 'track') {
    return row.status === 'completed'
      ? 'Completed catch-up track'
      : row.status === 'in_progress' || row.status === 'active'
        ? 'Started catch-up track'
        : 'Catch-up track built';
  }
  return row.sub ?? (row.acted ? 'Acted on' : 'Not acted on yet');
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 'YYYY-MM-DD HH:MM:SS' → '6 Jul'. */
const fmtWhen = (w?: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(w ?? '');
  if (!m) return w ?? '';
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''}`;
};

const pct = (n: number): string => `${Math.round(n)}%`;

export const OutcomesScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [logSrc, setLogSrc] = useState<Filter>('all');
  // Fetch the full log once; filter by row kind client-side so switching filters is
  // instant (no per-tab refetch). faculty = raised insights, self = catch-up tracks.
  const q = useImproveLog('all');
  const allRows = q.data?.log ?? [];
  const log =
    logSrc === 'all'
      ? allRows
      : logSrc === 'faculty'
        ? allRows.filter((l) => l.kind === 'insight')
        : allRows.filter((l) => l.kind === 'track');
  // "All" uses the server's stats; the filtered views derive theirs from the rows.
  const stats = !q.data
    ? undefined
    : logSrc === 'all'
      ? q.data.stats
      : {
          raised: log.length,
          acted_on: log.filter((l) => l.acted).length,
          improved: log.filter((l) => l.improved).length,
        };

  return (
    <View style={styles.root}>
      <PageHeader
        title="Logs & outcomes"
        subtitle="Every insight so far, what you did, and the change it made"
        onBack={() => navigation.goBack()}
        topInset={insets.top}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {stats ? (
          <View style={styles.summary}>
            <Icon.trophy size={15} color={ST.success} />
            <Text style={styles.summaryText}>
              <Text style={styles.summaryBold}>
                {stats.improved} of {stats.raised}
              </Text>{' '}
              insights led to a measured improvement.
            </Text>
          </View>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTERS.map((f) => {
            const on = logSrc === f.k;
            return (
              <Touchable
                key={f.k}
                accessibilityLabel={f.l}
                onPress={() => setLogSrc(f.k)}
                style={[
                  styles.filterChip,
                  {
                    borderColor: on ? PRIMARY : T.line,
                    backgroundColor: on ? PRIMARY : T.surface,
                  },
                ]}
              >
                <Text style={[styles.filterText, { color: on ? inkOn(PRIMARY) : T.ink }]}>
                  {f.l}
                </Text>
              </Touchable>
            );
          })}
        </ScrollView>

        {q.isPending ? (
          <View style={styles.tabLoading}>
            <Loader label="Loading your outcomes…" />
          </View>
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : log.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {'No insights logged yet. Build a track from Catch-up tracks to see outcomes here.'}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {log.map((l) => {
              const st = LOG_STATUS[statusKeyFor(l)] ?? LOG_STATUS.pending!;
              const SI = Icon[st.icon];
              const isFaculty = l.kind === 'insight';
              const d = l.outcome_detail;
              const hasResult = d?.before != null && d?.after != null;
              const delta = d?.lift == null ? 0 : d.lift > 0 ? 1 : d.lift < 0 ? -1 : 0;
              return (
                <View key={`${l.kind}-${l.id}`} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Text style={styles.dateText}>{fmtWhen(l.when)}</Text>
                    <Text
                      style={[
                        styles.sourceBadge,
                        isFaculty
                          ? { color: C.teal.ink, backgroundColor: C.teal.soft }
                          : { color: C.orange.ink, backgroundColor: C.orange.soft },
                      ]}
                    >
                      {isFaculty ? 'Faculty' : 'Self'}
                    </Text>
                    <View style={[styles.statusPill, { backgroundColor: st.soft }]}>
                      <SI size={10} color={st.color} />
                      <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
                    </View>
                  </View>
                  <Text style={styles.title}>{l.title}</Text>
                  <Text style={styles.action}>{actionFor(l)}</Text>
                  {l.topics.length > 0 ? (
                    <Text style={styles.topicsLine} numberOfLines={1}>
                      {l.topics.map((t) => t.name).join(' · ')}
                    </Text>
                  ) : null}
                  {hasResult ? (
                    <View
                      style={[
                        styles.outcomeBox,
                        {
                          backgroundColor:
                            delta > 0
                              ? ST.successSoft
                              : delta < 0
                                ? `${ST.danger}10`
                                : T.surfaceAlt,
                        },
                      ]}
                    >
                      {delta > 0 ? (
                        <Icon.arrowUp size={13} color={ST.success} />
                      ) : delta < 0 ? (
                        <Icon.arrowDown size={13} color={ST.danger} />
                      ) : (
                        <Icon.minus size={13} color={T.muted} />
                      )}
                      <Text
                        style={[
                          styles.outcomeText,
                          { color: delta > 0 ? ST.success : delta < 0 ? ST.danger : T.muted },
                        ]}
                      >
                        {d?.lift != null
                          ? `${delta < 0 ? 'Drop' : 'Lift'} ${d.lift > 0 ? '+' : ''}${Math.round(d.lift)}% `
                          : ''}
                        ({pct(d?.before as number)} → {pct(d?.after as number)})
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  body: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 30, gap: 16 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ST.successSoft,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  summaryText: { flex: 1, fontSize: 12, color: T.ink, lineHeight: 17 },
  summaryBold: { fontFamily: FONTS.sansBold },
  filterRow: { gap: 7, paddingRight: 4 },
  filterChip: {
    height: 32,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  tabLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  empty: { paddingVertical: 40, paddingHorizontal: 16, alignItems: 'center' },
  emptyText: { fontSize: 13, color: T.muted, textAlign: 'center', lineHeight: 20 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  dateText: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  sourceBadge: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  statusPill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  title: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 18 },
  action: { fontSize: 12, color: T.muted, marginTop: 5 },
  topicsLine: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 4 },
  outcomeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 9,
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 9,
  },
  outcomeText: { flex: 1, fontSize: 12, fontFamily: FONTS.sansSemibold },
});
