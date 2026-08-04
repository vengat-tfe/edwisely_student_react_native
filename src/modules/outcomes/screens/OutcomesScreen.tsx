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
import { useImproveLog, useLogTrack } from '../hooks/useImproveLog';
import type { ImproveLogRow } from '../types';
import { C, FONTS, LOG_STATUS, PRIMARY, ST, T, inkOn } from '../theme';

type Filter = 'all' | 'faculty' | 'self';
const FILTERS: { k: Filter; l: string }[] = [
  { k: 'all', l: 'All' },
  { k: 'faculty', l: 'From faculty' },
  { k: 'self', l: 'Self-practice' },
];

/** Outcome filter (web's second chip row, right of the stat strip). */
type Outcome = 'all' | 'acted' | 'improved';
const OUTCOMES: { k: Outcome; l: string }[] = [
  { k: 'all', l: 'All' },
  { k: 'acted', l: 'Acted on' },
  { k: 'improved', l: 'Improved' },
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

/**
 * Insight-row category → urgency badge, mapping the server's raw category
 * (e.g. "application_gap", "deep_weak") onto the web's tone labels URGENT / ATTENTION
 * / GOOD so the card shows the same tag the web does (QA BUG_013).
 */
const categoryMeta = (cat?: string): { label: string; color: string; soft: string } | null => {
  if (!cat) return null;
  const c = cat.toLowerCase();
  if (/urgent|critical|deep_?weak|severe/.test(c))
    return { label: 'URGENT', color: ST.danger, soft: ST.dangerSoft };
  if (/good|strong|steady|great|solid|top|mastered|on_?track/.test(c))
    return { label: 'GOOD', color: ST.success, soft: ST.successSoft };
  if (/gap|weak|declin|atten|watch|warn|risk|behind|stale|slip/.test(c))
    return { label: 'ATTENTION', color: ST.warning, soft: ST.warningSoft };
  // Unknown category — show it verbatim rather than hiding it.
  return { label: cat.toUpperCase(), color: C.teal.ink, soft: C.teal.soft };
};

export const OutcomesScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [logSrc, setLogSrc] = useState<Filter>('all');
  const [logOutcome, setLogOutcome] = useState<Outcome>('all');
  // The tapped log row → its detail sheet (BUG_012). Web opens a drawer with the
  // full status / topics / what-you-did / outcome + the linked track's progress.
  const [selected, setSelected] = useState<ImproveLogRow | null>(null);
  // "Open this catch-up track" → the catch-up runner. The parent navigator owns
  // the 'catchup' route, so this stays a plain route name (no cross-module import).
  const openTrack = (trackId: number): void => {
    setSelected(null);
    (navigation.getParent() as { navigate: (n: string, p?: object) => void } | undefined)?.navigate(
      'catchup',
      { screen: 'TrackRunner', params: { trackId } },
    );
  };
  // Jump to Catch-up → Course insights for this row's subject ("See related course
  // insights" on the web drawer). The parent navigator owns the 'catchup' route.
  const openInsights = (csm?: number): void => {
    setSelected(null);
    (navigation.getParent() as { navigate: (n: string, p?: object) => void } | undefined)?.navigate(
      'catchup',
      { screen: 'CatchupHome', params: { insightsCsm: csm } },
    );
  };
  // Fetch the full log once; filter by row kind client-side so switching filters is
  // instant (no per-tab refetch). faculty = raised insights, self = catch-up tracks.
  const q = useImproveLog('all');
  const allRows = q.data?.log ?? [];
  const bySource =
    logSrc === 'all'
      ? allRows
      : logSrc === 'faculty'
        ? allRows.filter((l) => l.kind === 'insight')
        : allRows.filter((l) => l.kind === 'track');
  // The outcome chips narrow the SAME list further (web behaviour) — they don't
  // change the stat strip, which always describes the source tab as a whole.
  const log =
    logOutcome === 'all'
      ? bySource
      : logOutcome === 'acted'
        ? bySource.filter((l) => l.acted)
        : bySource.filter((l) => l.improved);
  // "All" uses the server's stats; the filtered views derive theirs from the rows.
  const stats = !q.data
    ? undefined
    : logSrc === 'all'
      ? q.data.stats
      : {
          raised: bySource.length,
          acted_on: bySource.filter((l) => l.acted).length,
          improved: bySource.filter((l) => l.improved).length,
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
        {/* Source tabs first (they scope the stat strip below), exactly as on web. */}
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

        {/* Web's three-column stat strip: raised · acted on · led to improvement. */}
        {stats ? (
          <View style={styles.statRow}>
            {[
              { v: stats.raised, l: 'INSIGHTS RAISED' },
              { v: stats.acted_on, l: 'ACTED ON' },
              { v: stats.improved, l: 'LED TO IMPROVEMENT' },
            ].map((s) => (
              <View key={s.l} style={styles.statCell}>
                <Text style={styles.statValue}>{s.v}</Text>
                <Text style={styles.statLabel}>{s.l}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Outcome chips — narrow the rows without changing the strip above. */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {OUTCOMES.map((f) => {
            const on = logOutcome === f.k;
            return (
              <Touchable
                key={f.k}
                accessibilityLabel={`${f.l} outcomes`}
                onPress={() => setLogOutcome(f.k)}
                style={[
                  styles.outcomeChip,
                  on ? { borderColor: PRIMARY, backgroundColor: C.orange.soft } : null,
                ]}
              >
                <Text style={[styles.outcomeChipText, on ? { color: C.orange.ink } : null]}>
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
              {logOutcome !== 'all'
                ? 'Nothing here right now. Try a different outcome filter.'
                : 'No insights logged yet. Build a track from Catch-up tracks to see outcomes here.'}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {log.map((l) => {
              const st = LOG_STATUS[statusKeyFor(l)] ?? LOG_STATUS.pending!;
              const SI = Icon[st.icon];
              const isFaculty = l.kind === 'insight';
              const d = l.outcome_detail;
              // Derive the lift from the SAME rounded before/after we display, so the
              // sign and magnitude always agree with the numbers on screen. The server
              // `lift` was rounded independently (20→14 showed "5%" not 6%) and could
              // even carry the wrong sign (16→12 shown as a lift) — QA BUG_014.
              const beforeR = d?.before != null ? Math.round(d.before) : null;
              const afterR = d?.after != null ? Math.round(d.after) : null;
              const hasResult = beforeR != null && afterR != null;
              const liftPts = hasResult ? afterR - beforeR : 0;
              const delta = liftPts > 0 ? 1 : liftPts < 0 ? -1 : 0;
              const cat = categoryMeta(l.category);
              return (
                <Touchable
                  key={`${l.kind}-${l.id}`}
                  accessibilityLabel={l.title}
                  onPress={() => setSelected(l)}
                  style={styles.card}
                >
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
                    {cat ? (
                      <Text
                        style={[styles.catBadge, { color: cat.color, backgroundColor: cat.soft }]}
                      >
                        {cat.label}
                      </Text>
                    ) : null}
                    <View style={[styles.statusPill, { backgroundColor: st.soft }]}>
                      <SI size={10} color={st.color} />
                      <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
                    </View>
                  </View>
                  <Text style={styles.title}>{l.title}</Text>
                  <Text style={styles.action}>{actionFor(l)}</Text>
                  {l.topics.length > 0 ? (
                    <Text style={styles.topicsLine} numberOfLines={2}>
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
                        {`${delta < 0 ? 'Drop' : delta > 0 ? 'Lift' : 'No change'} ${liftPts > 0 ? '+' : ''}${liftPts}% `}
                        ({beforeR}% → {afterR}%)
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.detailHint}>
                    <Text style={styles.detailHintText}>View details</Text>
                    <Icon.chevronRight size={13} color={C.orange.solid} />
                  </View>
                </Touchable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <LogDetailSheet
        row={selected}
        onClose={() => setSelected(null)}
        onOpenInsights={openInsights}
        onOpenTrack={openTrack}
      />
    </View>
  );
};

/** The catch-up track this row produced, if any (insight rows link via remediation_id). */
const linkedTrackId = (row: ImproveLogRow): number | null => {
  if (row.kind === 'track') return row.id;
  return typeof row.remediation_id === 'number' ? row.remediation_id : null;
};

/** Step kind → the short tag the web shows on the right of each step row. */
const STEP_TAG: Record<string, string> = {
  read: 'READ',
  practice: 'PRACTICE',
  checkpoint: 'CHECKPOINT',
};

// Log-row detail sheet (BUG_012) — matches the web drawer: status, topics, what you
// did, outcome, and a jump to the related course insights. Built as an absolute-fill
// overlay (not a native Modal) so it composes with the app's root overlays.
const LogDetailSheet = ({
  row,
  onClose,
  onOpenInsights,
  onOpenTrack,
}: {
  row: ImproveLogRow | null;
  onClose: () => void;
  onOpenInsights: (csm?: number) => void;
  onOpenTrack: (trackId: number) => void;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  // Hooks must run before the early return — `null` keeps the query idle when closed.
  const trackId = row ? linkedTrackId(row) : null;
  const trackQ = useLogTrack(trackId);
  if (!row) return null;
  const st = LOG_STATUS[statusKeyFor(row)] ?? LOG_STATUS.pending!;
  const SI = Icon[st.icon];
  const isFaculty = row.kind === 'insight';
  const d = row.outcome_detail;
  const beforeR = d?.before != null ? Math.round(d.before) : null;
  const afterR = d?.after != null ? Math.round(d.after) : null;
  const hasResult = beforeR != null && afterR != null;
  const liftPts = hasResult ? (afterR as number) - (beforeR as number) : 0;

  return (
    <View style={styles.overlay}>
      <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
        <View />
      </Touchable>
      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.sheetHead}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.sheetTitle}>{row.title}</Text>
            <Text style={styles.sheetMeta}>
              {fmtWhen(row.when)} · {isFaculty ? 'From faculty' : 'Self-practice'}
            </Text>
          </View>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.sheetClose}>
            <Icon.x size={15} color={T.muted} />
          </Touchable>
        </View>

        <ScrollView
          style={{ flexShrink: 1 }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 }}
          showsVerticalScrollIndicator={false}
        >
          {row.sub ? <Text style={styles.sheetSub}>{row.sub}</Text> : null}

          <Text style={styles.sectionLabel}>Status</Text>
          <View style={[styles.statusPill, styles.sheetStatus, { backgroundColor: st.soft }]}>
            <SI size={11} color={st.color} />
            <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
          </View>

          {row.topics.length > 0 ? (
            <>
              <Text style={styles.sectionLabel}>Topics</Text>
              <View style={styles.chipWrap}>
                {row.topics.map((t) => (
                  <Text key={t.code} style={styles.topicChip}>
                    {t.name}
                  </Text>
                ))}
              </View>
            </>
          ) : null}

          <Text style={styles.sectionLabel}>What you did</Text>
          <Text style={styles.sheetValue}>{actionFor(row)}</Text>

          {hasResult ? (
            <>
              <Text style={styles.sectionLabel}>Outcome</Text>
              <Text
                style={[
                  styles.sheetValue,
                  { color: liftPts < 0 ? ST.danger : liftPts > 0 ? ST.success : T.muted },
                ]}
              >
                {`${liftPts < 0 ? 'Drop' : liftPts > 0 ? 'Lift' : 'No change'} ${liftPts > 0 ? '+' : ''}${liftPts}% `}
                ({beforeR}% → {afterR}%)
              </Text>
            </>
          ) : null}

          {/* Track progress — the linked catch-up's steps, with the finished ones
              ticked (web's "TRACK PROGRESS 13/13 steps · 100%" block). The step list
              comes from getTrack; done/total come from the log row when sent, else
              they're derived from the fetched steps so the bar is never blank. */}
          {trackId != null
            ? (() => {
                const steps = trackQ.data?.steps ?? [];
                const doneFromSteps = steps.filter((s) => s.state === 'done').length;
                const total = row.total ?? (steps.length || null);
                const done = row.done ?? (steps.length > 0 ? doneFromSteps : null);
                const pct =
                  done != null && total != null && total > 0
                    ? Math.round((done / total) * 100)
                    : null;
                // Nothing to show (step fetch failed AND the row carried no counts) →
                // skip the whole block rather than leave a bare "Track progress" label.
                if (trackQ.error && pct == null) return null;
                return (
                  <>
                    <View style={styles.progressHead}>
                      <Text style={styles.sectionLabel}>Track progress</Text>
                      {done != null && total != null ? (
                        <Text style={styles.progressMeta}>
                          {done}/{total} steps{pct != null ? ` · ${pct}%` : ''}
                        </Text>
                      ) : null}
                    </View>
                    {pct != null ? (
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${Math.min(100, Math.max(0, pct))}%`,
                              backgroundColor: pct >= 100 ? ST.success : C.orange.solid,
                            },
                          ]}
                        />
                      </View>
                    ) : null}
                    {trackQ.isPending ? (
                      <View style={styles.stepsLoading}>
                        <Loader label="Loading steps…" />
                      </View>
                    ) : steps.length > 0 ? (
                      <View style={styles.stepList}>
                        {steps.map((s) => {
                          const stepDone = s.state === 'done';
                          return (
                            <View key={s.id} style={styles.stepRow}>
                              <View
                                style={[
                                  styles.stepMark,
                                  stepDone
                                    ? { backgroundColor: ST.success, borderColor: ST.success }
                                    : null,
                                ]}
                              >
                                {stepDone ? <Icon.check size={10} color="#fff" /> : null}
                              </View>
                              <Text
                                style={[styles.stepTitle, stepDone ? styles.stepTitleDone : null]}
                                numberOfLines={2}
                              >
                                {s.title}
                              </Text>
                              <Text style={styles.stepTag}>{STEP_TAG[s.kind] ?? ''}</Text>
                            </View>
                          );
                        })}
                      </View>
                    ) : null}
                  </>
                );
              })()
            : null}
        </ScrollView>

        {trackId != null || row.csm != null ? (
          <View style={styles.sheetFooter}>
            {/* Primary action is the track itself when one is linked (web parity);
                the course-insights jump stays as the secondary / fallback. */}
            {trackId != null ? (
              <Touchable
                accessibilityLabel="Open this catch-up track"
                onPress={() => onOpenTrack(trackId)}
                style={styles.primaryBtn}
              >
                <Icon.trend size={14} color={inkOn(C.orange.solid)} />
                <Text style={styles.primaryBtnText}>Open this catch-up track</Text>
              </Touchable>
            ) : null}
            {row.csm != null ? (
              <Touchable
                accessibilityLabel="See related course insights"
                onPress={() => onOpenInsights(row.csm)}
                style={trackId != null ? styles.secondaryBtn : styles.primaryBtn}
              >
                {trackId != null ? null : <Icon.trend size={14} color={inkOn(C.orange.solid)} />}
                <Text style={trackId != null ? styles.secondaryBtnText : styles.primaryBtnText}>
                  See related course insights
                </Text>
              </Touchable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  body: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 30, gap: 16 },
  // Three-column stat strip (web: raised · acted on · led to improvement).
  statRow: { flexDirection: 'row', gap: 10 },
  statCell: { flex: 1, minWidth: 0 },
  statValue: { fontSize: 24, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 29 },
  statLabel: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 2,
  },
  filterRow: { gap: 7, paddingRight: 4 },
  outcomeChip: {
    height: 30,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outcomeChipText: { fontSize: 12, fontFamily: FONTS.sansMedium, color: T.muted },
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
  // Wraps: date + source + category + status can exceed one line on a narrow screen,
  // and an unknown category is rendered verbatim (arbitrary length) — wrapping keeps
  // every badge inside the card instead of pushing the status pill past the border.
  cardTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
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
  // Category / urgency badge on a log card (BUG_013)
  catBadge: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  detailHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 9,
    alignSelf: 'flex-end',
  },
  detailHintText: { fontSize: 11, fontFamily: FONTS.sansSemibold, color: C.orange.solid },
  // Detail sheet (BUG_012)
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18,16,14,0.4)',
    justifyContent: 'flex-end',
    zIndex: 40,
  },
  sheet: {
    maxHeight: '80%',
    backgroundColor: T.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  sheetTitle: { fontSize: 15, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 20 },
  sheetMeta: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 3 },
  sheetClose: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetSub: { fontSize: 12.5, color: T.muted, lineHeight: 19, marginTop: 12 },
  sectionLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 14,
    marginBottom: 7,
  },
  sheetStatus: { alignSelf: 'flex-start', marginLeft: 0 },
  sheetValue: { fontSize: 13, color: T.ink, lineHeight: 19 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  topicChip: {
    // Capped at the sheet width so a long topic name wraps inside its chip instead
    // of running past the edge.
    maxWidth: '100%',
    fontSize: 11.5,
    fontFamily: FONTS.mono,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 7,
    overflow: 'hidden',
  },
  // Linked-track progress + step list (web's TRACK PROGRESS block).
  progressHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  progressMeta: { fontSize: 11, fontFamily: FONTS.mono, color: T.muted },
  progressTrack: { height: 5, borderRadius: 5, backgroundColor: T.surfaceAlt, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 5 },
  stepsLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 24 },
  stepList: { marginTop: 12, gap: 2 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  stepMark: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTitle: { flex: 1, minWidth: 0, fontSize: 12.5, color: T.ink, lineHeight: 17 },
  stepTitleDone: { color: T.mutedSoft, textDecorationLine: 'line-through' },
  stepTag: { fontSize: 9, fontFamily: FONTS.mono, color: T.mutedSoft, letterSpacing: 0.3 },
  sheetFooter: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 12,
    backgroundColor: C.orange.solid,
  },
  primaryBtnText: { fontSize: 14, fontFamily: FONTS.sansSemibold, color: inkOn(C.orange.solid) },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  secondaryBtnText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.muted },
});
