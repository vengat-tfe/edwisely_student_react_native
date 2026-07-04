// Logs & outcomes — every remediation track so far, and the change it made.
// Wired to GET /getImproveLog (student remediation Lambda). Fields the API doesn't
// send yet (per-row date, source) degrade gracefully; the source filter activates
// once the backend adds `source` to the log rows.
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, Loader, Touchable } from '@core/components';

import { PageHeader } from '../components';
import { Icon } from '../Icons';
import { useImproveLog } from '../hooks/useImproveLog';
import type { ImproveLogRow, LogSource } from '../types';
import { C, FONTS, LOG_STATUS, PRIMARY, ST, T, inkOn } from '../theme';

type Filter = 'all' | LogSource;
const FILTERS: { k: Filter; l: string }[] = [
  { k: 'all', l: 'All' },
  { k: 'faculty', l: 'From faculty' },
  { k: 'self', l: 'Self-practice' },
];

/** API `outcome` (+ progress `status`) → our status-pill key in LOG_STATUS. */
const statusKeyFor = (row: ImproveLogRow): string => {
  if (row.outcome === 'improved') return 'improved';
  if (row.outcome === 'declined') return 'declined';
  if (row.outcome === 'no-change') return 'no-change';
  // outcome === 'pending' → still being worked, or not yet rechecked
  return row.status === 'in_progress' || row.status === 'stuck' ? 'in_progress' : 'pending';
};

const pct = (n: number): string => `${Math.round(n)}%`;

export const OutcomesScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [logSrc, setLogSrc] = useState<Filter>('all');
  const q = useImproveLog();

  const rows = q.data?.log ?? [];
  const stats = q.data?.stats;
  // `source` isn't sent yet → faculty/self filters stay empty until the backend adds it.
  const log = logSrc === 'all' ? rows : rows.filter((l) => l.source === logSrc);

  return (
    <View style={styles.root}>
      <PageHeader
        title="Logs & outcomes"
        subtitle="Every insight so far, what you did, and the change it made"
        onBack={() => navigation.goBack()}
        topInset={insets.top}
      />

      {q.isPending ? (
        <Loader label="Loading your outcomes…" />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : (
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
                  {stats.improved} of {stats.tracks}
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

          {log.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                {rows.length === 0
                  ? 'No catch-up tracks yet. Build one from Catch-up tracks to see your outcomes here.'
                  : 'Nothing here yet.'}
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {log.map((l) => {
                const st = LOG_STATUS[statusKeyFor(l)]!;
                const SI = Icon[st.icon];
                const topicsLine =
                  l.topics.map((t) => t.name).join(' · ') || l.shape.replace(/-/g, ' ');
                const hasResult = l.before != null && l.after != null;
                const delta = l.lift == null ? 0 : l.lift > 0 ? 1 : l.lift < 0 ? -1 : 0;
                return (
                  <View key={l.track_id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <Text style={styles.shapeBadge}>{l.shape.replace(/-/g, ' ')}</Text>
                      {l.source ? (
                        <Text
                          style={[
                            styles.sourceBadge,
                            l.source === 'faculty'
                              ? { color: C.teal.ink, backgroundColor: C.teal.soft }
                              : { color: C.orange.ink, backgroundColor: C.orange.soft },
                          ]}
                        >
                          {l.source === 'faculty' ? 'Faculty' : 'Self'}
                        </Text>
                      ) : null}
                      <View style={[styles.statusPill, { backgroundColor: st.soft }]}>
                        <SI size={10} color={st.color} />
                        <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
                      </View>
                    </View>
                    <Text style={styles.title}>{l.title}</Text>
                    <Text style={styles.action}>{topicsLine}</Text>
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
                          {pct(l.before as number)} → {pct(l.after as number)}
                          {l.lift != null
                            ? `  (${l.lift > 0 ? '+' : ''}${Math.round(l.lift)})`
                            : ''}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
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
  shapeBadge: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    color: T.mutedSoft,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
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
