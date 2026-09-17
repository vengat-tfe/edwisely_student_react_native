// Remedial Outcomes & Logs — every insight so far, what you did, and the change it
// made. Wired to GET /getImproveLog (student remediation Lambda), matching the web app:
// one fetch PER source segment (All / From insights / From faculty / My practice) via the
// endpoint's `tab` param, then the outcome filters (All / Acted on / Improved) narrow that
// segment client-side. Each row renders the web log card (clock · title · source/severity/
// status chips · subject + topics · outcome + action).
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, Skeleton, Touchable } from '@core/components';
import { showAlert } from '@core/utils';

import { PageHeader } from '../components';
import { Icon } from '../Icons';
import { useCourseRefs, useImproveLog, useLogNotes, useLogTrack } from '../hooks/useImproveLog';
import type { CourseRef, ImproveLogRow, LogSource, LogTab } from '../types';
import { C, FONTS, LOG_STATUS, PRIMARY, ST, T, inkOn } from '../theme';

/**
 * Source segments. Each one is its OWN server fetch (`GET /getImproveLog?tab=`), as on web —
 * the endpoint both filters the rows and returns that segment's stats. It has to be the
 * server's job: `source` is present only on faculty rows, so a client-side split can't tell a
 * self-built track from anything else, and the three stat numbers differ per tab in ways no
 * row count reproduces (all 119/74/10 vs faculty 54/12/2 on the same account).
 */
type Filter = 'all' | 'insights' | 'faculty' | 'practice';
const FILTERS: { k: Filter; l: string; tab: LogTab }[] = [
  { k: 'all', l: 'All', tab: 'all' },
  { k: 'insights', l: 'From insights', tab: 'from_insights' },
  { k: 'faculty', l: 'From faculty', tab: 'from_faculty' },
  { k: 'practice', l: 'My practice', tab: 'my_practice' },
];
const tabFor = (f: Filter): LogTab => FILTERS.find((x) => x.k === f)?.tab ?? 'all';

/**
 * Outcome filters (web parity) — these narrow whatever the active segment returned, using the
 * `acted` / `improved` flags every row carries. Client-side on purpose: the endpoint's `tab`
 * param selects a SOURCE, so outcome is the one axis the server doesn't offer.
 */
type Outcome = 'all' | 'acted' | 'improved';
const OUTCOMES: { k: Outcome; l: string }[] = [
  { k: 'all', l: 'All' },
  { k: 'acted', l: 'Acted on' },
  { k: 'improved', l: 'Improved' },
];

/**
 * The insight's kind badge — web prints the API's own `type` in caps (DO_REMEDIATION,
 * ATTENTION, GOOD), so print exactly that rather than mapping it to friendlier wording. New
 * types the backend invents therefore show up on their own, with no client change needed.
 * Colour is the one thing we choose: amber for anything that wants action, green for `good`.
 */
const TYPE_COLOR: Record<string, string> = {
  urgent: ST.danger,
  attention: ST.warning,
  do_remediation: ST.warning,
  opportunity: ST.info,
  good: ST.success,
};
const typeBadge = (row: ImproveLogRow): { label: string; color: string } | null => {
  const raw = (row.type ?? '').toString().trim();
  if (!raw) return null;
  return {
    label: raw.toUpperCase(),
    // Sampled from the web capture: URGENT red, ATTENTION and DO_REMEDIATION amber,
    // OPPORTUNITY teal, GOOD green. A type we don't know yet falls back to amber — it still
    // reads as "worth a look" rather than disappearing into the card.
    color: TYPE_COLOR[raw.toLowerCase()] ?? ST.warning,
  };
};

/**
 * The track action web puts on a card: Start / Resume catch-up, or View results once it's done.
 * Only for rows that actually have a track behind them. An insight names its own action
 * (`action.primary.label`), so that wins over our wording when the server sends it.
 */
const trackAction = (row: ImproveLogRow): string | null => {
  if (linkedTrackId(row) == null) return null;
  // "View results" is for a completed PRACTICE TEST (canViewResults, below) — a completed
  // catch-up track opens the same track detail either way, so it reads "View details".
  if (row.status === 'completed') return 'View details';
  const label = row.action?.primary?.label?.trim();
  if (label) return label;
  return row.status === 'in_progress' || row.status === 'active'
    ? 'Resume catch-up'
    : 'Start catch-up';
};

/** Topic chips shown before the "+N more" toggle takes over — one, as on web. */
const TOPIC_CHIPS = 1;

/** Where a row originated → the source badge + which segment it belongs to. */
const sourceOf = (row: ImproveLogRow): LogSource => {
  const s = (row.source ?? '').toString().toLowerCase();
  if (s === 'faculty') return 'faculty';
  if (s === 'insights' || s === 'insight') return 'insights';
  if (s === 'self' || s === 'you' || s === 'practice' || s === 'my_practice') return 'you';
  // Fallback for payloads without an explicit source: a raised insight is a system
  // insight; a track the student ran is their own practice.
  return row.kind === 'insight' ? 'insights' : 'you';
};

const SOURCE_BADGE: Record<LogSource, string> = {
  insights: 'Insights',
  faculty: 'From Faculty',
  you: 'You',
};

/**
 * API row → our status-pill key in LOG_STATUS.
 *
 * `outcome` is the server's verdict and wins over everything — for EVERY kind of row. It used
 * to be consulted only for a few values, with an insight's `acted` flag checked first, and that
 * flag disagrees with the outcome in practice: an insight can sit at `outcome: 'in_progress'`
 * (the student's linked track is under way) while `acted: false`, and it was mislabelled NOT
 * ACTED. The flags below are now only a fallback for a row that states no outcome at all.
 */
const statusKeyFor = (row: ImproveLogRow): string => {
  const outcome = row.outcome;
  if (outcome === 'dismissed') return 'dismissed';
  if (outcome === 'not_acted') return 'not_acted';
  // 'info' is an insight with nothing to do — `dest: 'none'`, no linked track, no practice.
  // Web shows these as COMPLETED, which is the honest reading: the student didn't fail to act,
  // there was never an action. Without this they fell to the `!acted` fallback and read NOT ACTED.
  if (outcome === 'completed' || outcome === 'info') return 'completed';
  if (outcome === 'improved') return 'improved';
  if (outcome === 'declined') return 'declined';
  if (outcome === 'no-change') return 'no-change';
  // A track that finished with no clear improved/declined/no-change verdict (outcome:
  // 'pending') is still COMPLETED — a track's own status is the source of truth for
  // whether it's done, matching what the "what you did" line (actionFor) already reads.
  if (outcome === 'pending' && row.status === 'completed') return 'completed';
  // 'pending' otherwise reads as In progress (requirement): acted on, no measured result yet.
  if (outcome === 'in_progress' || outcome === 'pending') return 'in_progress';
  if (row.kind === 'insight') {
    if (row.improved) return 'improved';
    if (!row.acted) return 'not_acted';
  }
  return 'in_progress';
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
  return row.sub ?? (row.acted ? 'Worked on this insight' : 'Not acted on yet');
};

/** The sheet's "What you did" line — a concise action, never repeating the sub. */
const whatYouDid = (row: ImproveLogRow): string => {
  if (row.kind === 'track') return actionFor(row);
  if (!row.acted) return 'Not acted on yet';
  if (row.practice?.completed) return 'Completed a practice set';
  if (row.practice_test_id != null) return 'Started a practice set';
  return 'Worked on this insight';
};

/** A percent shown EXACTLY as the API sends it — no rounding; only a trailing `.0` is
 *  dropped for tidiness (25.0 → "25", 39.5 → "39.5", 14.5 → "14.5"). */
const fmtPct = (n: number): string => String(Number(n.toFixed(2)));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 'YYYY-MM-DD HH:MM:SS' → '10 Aug, 01:53 PM' (falls back to '10 Aug' with no time). */
const fmtWhen = (w?: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(w ?? '');
  if (!m) return w ?? '';
  const day = `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''}`;
  if (m[4] == null) return day;
  let hh = Number(m[4]);
  const ap = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  return `${day}, ${String(hh).padStart(2, '0')}:${m[5]} ${ap}`;
};

/** The catch-up track this row produced, if any. Insight rows link via remediation_id —
 *  but that's only reliably populated inside action.primary (row-level remediation_id is
 *  sometimes null even when the row has a real linked track), so prefer that. */
const linkedTrackId = (row: ImproveLogRow): number | null => {
  if (row.kind === 'track') return row.id;
  const primaryId = row.action?.primary?.remediation_id;
  if (typeof primaryId === 'number') return primaryId;
  return typeof row.remediation_id === 'number' ? row.remediation_id : null;
};

/** A row that should route to the Adaptive Practice topic picker: its primary action is
 *  `dest: 'practice'` (no bound test yet) and it carries a subject (payload.csm or row.csm)
 *  to open. `openTest` then deep-links to TopicPicker with that csm + its topics. */
const canPickPractice = (row: ImproveLogRow): boolean =>
  row.action?.primary?.dest === 'practice' &&
  (row.action?.primary?.payload?.csm ?? row.csm ?? null) != null;

export const OutcomesScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [logSrc, setLogSrc] = useState<Filter>('all');
  const [outcome, setOutcome] = useState<Outcome>('all');
  // The tapped log row → its detail sheet. Web opens a drawer with the full status /
  // topics / what-you-did / outcome + the linked track's progress.
  const [selected, setSelected] = useState<ImproveLogRow | null>(null);
  // A row's note → the centred notes popup (improved / not-acted rows that carry one).
  const [noteRow, setNoteRow] = useState<ImproveLogRow | null>(null);

  // Subject id-triple lookup for `dest: 'course_study'` deep-links — the log row only carries
  // `csm`, but CourseDetail needs section + account too. Fetched once, resolved by csm.
  const courseRefsQ = useCourseRefs();
  const refByCsm = useMemo(() => {
    const m = new Map<number, CourseRef>();
    (courseRefsQ.data ?? []).forEach((r) => m.set(r.csm, r));
    return m;
  }, [courseRefsQ.data]);

  const parentNavigate = (name: string, params?: object): void => {
    (navigation.getParent() as { navigate: (n: string, p?: object) => void } | undefined)?.navigate(
      name,
      params,
    );
  };
  // push, not navigate: every top-level module shares ONE root stack, so if practice-tests is
  // already in history (the Home "Quizzes" quick action, say) navigate() would pop back to THAT
  // entry — Back would then skip this screen entirely. push always stacks a fresh entry on top.
  // Same reasoning as the course page's viewPracticeResults.
  const parentPush = (name: string, params?: object): void => {
    (navigation.getParent() as { push?: (n: string, p?: object) => void } | undefined)?.push?.(
      name,
      params,
    );
  };
  // "Open this catch-up track" → the catch-up runner (parent owns the 'catchup' route).
  const openTrack = (trackId: number): void => {
    setSelected(null);
    parentNavigate('catchup', { screen: 'TrackRunner', params: { trackId } });
  };
  // "See related course insights" → Catch-up → Course insights for this row's subject.
  const openInsights = (csm?: number): void => {
    setSelected(null);
    parentNavigate('catchup', { screen: 'CatchupHome', params: { insightsCsm: csm } });
  };
  // "Read up" (dest: 'course_study') → the subject's Course page, Study tab, focused on the
  // unit that holds the insight's topic. The log row carries only `csm`, so the section +
  // account come from the getCourses lookup (refByCsm); the topic code drives the unit focus.
  const openCourseStudy = (row: ImproveLogRow): void => {
    setSelected(null);
    const payload = row.action?.primary?.payload;
    const csm = payload?.csm ?? row.csm;
    if (csm == null) return;
    const ref = refByCsm.get(csm);
    if (ref == null) {
      showAlert('Course details are still loading — please try again in a moment.');
      return;
    }
    const topics = payload?.topics ?? row.topics ?? [];
    parentNavigate('course', {
      screen: 'CourseDetail',
      params: {
        csmId: csm,
        sectionId: ref.sectionId,
        accountId: ref.accountId ?? undefined,
        name: row.subject_name ?? payload?.scope_label ?? '',
        semesterId: ref.semesterId ?? undefined,
        initialTab: 'study',
        focusTopicCode: topics[0]?.code,
      },
    });
  };
  // Whether a `course_study` row can deep-link yet (its subject's id-triple is resolved).
  const courseReady = (row: ImproveLogRow): boolean => {
    if (row.action?.primary?.dest !== 'course_study') return false;
    const csm = row.action?.primary?.payload?.csm ?? row.csm;
    return csm != null && refByCsm.has(csm);
  };
  /**
   * "View results" on a row whose practice set is finished. The practice-tests module already
   * owns the full results screen — TestRunner boots straight to its 'results' phase for a
   * completed practiceId (backed by getQuizAnalysis) — so deep-link there rather than growing a
   * second results view here. Same target the course page's Practice tab uses.
   */
  const openResults = (row: ImproveLogRow): void => {
    setSelected(null);
    if (row.practice_test_id == null) return;
    const topics = (row.topics ?? []).map((t) => ({
      topic_id: 0,
      topic_code: t.code,
      topic_name: t.name,
      topic_type: t.type,
    }));
    parentPush('practice-tests', {
      screen: 'TestRunner',
      params: {
        practiceId: row.practice_test_id,
        csm: row.csm ?? 0,
        subjectName: row.subject_name ?? '',
        scopeLabel:
          row.action?.primary?.payload?.scope_label ??
          (row.topics.length > 0
            ? row.topics.map((t) => t.name).join(', ')
            : (row.subject_name ?? 'Practice')),
        topics,
        totalQuestions: row.practice?.total,
      },
    });
  };

  // "Start practice" → two paths. When the row already has a bound test (practice_test_id)
  // we boot it directly (the test screen), not the practice dashboard — TestRunner boots
  // from the id via getNextQuestion; topics/scope are passed for the results + retake
  // display. Otherwise, when the insight's primary action is `dest: 'practice'`, we open
  // the Adaptive Practice topic picker for this subject (csm) with its topics pre-checked
  // — the student picks/confirms, then startTest runs there.
  const openTest = (row: ImproveLogRow): void => {
    setSelected(null);
    if (row.practice_test_id != null) {
      const topics = (row.topics ?? []).map((t) => ({
        topic_id: 0,
        topic_code: t.code,
        topic_name: t.name,
        topic_type: t.type,
      }));
      const scopeLabel =
        row.action?.primary?.payload?.scope_label ??
        (row.topics.length > 0
          ? row.topics.map((t) => t.name).join(', ')
          : (row.subject_name ?? 'Practice'));
      parentNavigate('practice-tests', {
        screen: 'TestRunner',
        params: {
          practiceId: row.practice_test_id,
          csm: row.csm ?? 0,
          subjectName: row.subject_name ?? '',
          scopeLabel,
          topics,
        },
      });
      return;
    }
    // dest: 'practice' → topic-selection page. `csm` opens the subject; the payload's
    // topics (falling back to the row's) pre-check those topics — when none are present
    // the subject simply opens with nothing selected ("only csm" case).
    const payload = row.action?.primary?.payload;
    const csm = payload?.csm ?? row.csm;
    if (csm == null) return;
    const topics = payload?.topics ?? row.topics ?? [];
    parentNavigate('practice-tests', {
      screen: 'TopicPicker',
      params: {
        csm,
        subjectName: row.subject_name ?? payload?.scope_label ?? '',
        preselectCodes: topics.map((t) => t.code),
      },
    });
  };

  // One fetch per segment, keyed by tab — switching re-queries, and a tab already seen
  // comes straight back from the query cache.
  const q = useImproveLog(tabFor(logSrc));
  // Returning from a track/practice (steps completed) → pull fresh stats + card counts.
  const refetchLog = q.refetch;
  useFocusEffect(
    useCallback(() => {
      void refetchLog();
    }, [refetchLog]),
  );
  // Rows and stats both come from the active tab's own response — no source filtering, and
  // no deriving the stat strip from what happens to be on screen. The stats describe the whole
  // segment, so they stay put while the outcome filter narrows the list below them.
  const rows = q.data?.log ?? [];
  const log =
    outcome === 'all' ? rows : rows.filter((l) => (outcome === 'acted' ? l.acted : l.improved));
  const stats = q.data?.stats;

  return (
    <View style={styles.root}>
      <PageHeader
        title="Remedial Outcomes & Logs"
        subtitle="Every insight so far, what you did, and the change it made"
        onBack={() => navigation.goBack()}
        topInset={insets.top}
      />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {/* Source segments (they scope the stat strip below), exactly as on web. */}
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

        {/* Outcome filters (All · Acted on · Improved), as on web. Outlined rather than filled
            so the two rows read as different axes and not one long list of segments. */}
        <View style={styles.outcomeFilterRow}>
          {OUTCOMES.map((o) => {
            const on = outcome === o.k;
            return (
              <Touchable
                key={o.k}
                accessibilityLabel={o.l}
                onPress={() => setOutcome(o.k)}
                style={[
                  styles.outcomeFilterChip,
                  {
                    borderColor: on ? PRIMARY : T.line,
                    backgroundColor: on ? C.orange.soft : T.surface,
                  },
                ]}
              >
                <Text style={[styles.outcomeFilterText, { color: on ? C.orange.ink : T.muted }]}>
                  {o.l}
                </Text>
              </Touchable>
            );
          })}
        </View>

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

        {q.isPending ? (
          <OutcomesSkeleton />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        ) : log.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {logSrc !== 'all'
                ? 'Nothing in this segment yet.'
                : 'No insights logged yet. Build a track from Catch-up tracks to see outcomes here.'}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {log.map((l) => (
              <LogCard
                key={`${l.kind}-${l.id}`}
                row={l}
                onOpen={() => setSelected(l)}
                onNotes={() => setNoteRow(l)}
                onStartPractice={() => openTest(l)}
                canOpenCourse={courseReady(l)}
                onOpenCourse={() => openCourseStudy(l)}
                onOpenTrack={() => {
                  const id = linkedTrackId(l);
                  if (id != null) openTrack(id);
                }}
                onViewResults={() => openResults(l)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <LogDetailSheet
        row={selected}
        onClose={() => setSelected(null)}
        onOpenInsights={openInsights}
        onOpenTrack={openTrack}
        onStartPractice={openTest}
        onViewResults={openResults}
      />
      <NotesPopup row={noteRow} onClose={() => setNoteRow(null)} />
    </View>
  );
};

// ── Log card ─────────────────────────────────────────────────────────
// The index tile (web parity): a clock, a 2-line title with source/category/status
// chips, the subject + topics, and the outcome line + right-side action. "Not acted"
// rows are static (no View-details, no body tap); their inline action (Notes / Start
// practice) still works.
const LogCard = ({
  row,
  onOpen,
  onNotes,
  onStartPractice,
  canOpenCourse,
  onOpenCourse,
  onOpenTrack,
  onViewResults,
}: {
  row: ImproveLogRow;
  onOpen: () => void;
  onNotes: () => void;
  onStartPractice: () => void;
  canOpenCourse: boolean;
  onOpenCourse: () => void;
  onOpenTrack: () => void;
  onViewResults: () => void;
}): JSX.Element => {
  const [showAllTopics, setShowAllTopics] = useState(false);
  const hiddenTopics = Math.max(0, row.topics.length - TOPIC_CHIPS);
  const st = LOG_STATUS[statusKeyFor(row)] ?? LOG_STATUS.pending!;
  const src = sourceOf(row);
  const kind = typeBadge(row);
  const hasNote = !!row.note?.trim();

  // Practice: "Start practice" is offered when the row has an actual practice test
  // (practice_test_id) OR its insight action is `dest: 'practice'` (routes to the topic
  // picker), as long as it isn't completed yet. Once completed we show its result pill.
  const practiceDone = !!row.practice?.completed;
  const canStartPractice =
    (row.practice_test_id != null || canPickPractice(row)) &&
    !practiceDone &&
    linkedTrackId(row) == null;
  // A finished practice set has a results page to open — needs the bound test id to boot it.
  const canViewResults = practiceDone && row.practice_test_id != null;

  // The measured lift shown on the tile (web "Lift +2% (38% → 40%)"). Shown EXACTLY as the
  // API sends it — no rounding (#2). Prefer the server's `lift`; fall back to after − before.
  const d = row.outcome_detail;
  const before = d?.before ?? null;
  const after = d?.after ?? null;
  const hasResult = before != null && after != null;
  const liftVal = d?.lift != null ? d.lift : hasResult ? (after as number) - (before as number) : 0;
  const delta = liftVal > 0 ? 1 : liftVal < 0 ? -1 : 0;
  // An "outcome section" (✓ Acted on + a result pill) shows only when there's a result
  // to report — a measured lift or a completed practice — so an in-progress track keeps
  // just its "Started catch-up track" line and View details.
  const showOutcome = hasResult || practiceDone;

  // Right-side action slot (single element): the track action web shows on the card
  // (Start / Resume catch-up, View results) > Start practice > Read up (course_study) >
  // Notes > View details. A track row can't offer practice, so the two never compete.
  const track = trackAction(row);
  const rightAction = track ? (
    <Touchable accessibilityLabel={track} onPress={onOpenTrack} style={styles.pillBtn}>
      <Icon.trend size={13} color={C.orange.ink} />
      <Text style={styles.pillBtnText}>{track}</Text>
    </Touchable>
  ) : canViewResults ? (
    <Touchable accessibilityLabel="View results" onPress={onViewResults} style={styles.pillBtn}>
      <Icon.trend size={13} color={C.orange.ink} />
      <Text style={styles.pillBtnText}>View results</Text>
    </Touchable>
  ) : canStartPractice ? (
    <Touchable accessibilityLabel="Start practice" onPress={onStartPractice} style={styles.pillBtn}>
      <Icon.book size={13} color={C.orange.ink} />
      <Text style={styles.pillBtnText}>Start practice</Text>
    </Touchable>
  ) : canOpenCourse ? (
    <Touchable accessibilityLabel="Read up in course" onPress={onOpenCourse} style={styles.pillBtn}>
      <Icon.book size={13} color={C.orange.ink} />
      <Text style={styles.pillBtnText}>Read up</Text>
    </Touchable>
  ) : hasNote ? (
    <Touchable accessibilityLabel="Notes" onPress={onNotes} style={styles.pillBtn}>
      <Icon.pencil size={12} color={C.orange.ink} />
      <Text style={styles.pillBtnText}>Notes</Text>
    </Touchable>
  ) : (
    <View style={styles.detailHint}>
      <Text style={styles.detailHintText}>View details</Text>
      <Icon.chevronRight size={13} color={C.orange.solid} />
    </View>
  );

  const body = (
    <>
      <View style={styles.cardTop}>
        {/* Chips flow in a line and wrap together when they run out of room; the date
            stays pinned to the trailing edge and never moves. */}
        <View style={styles.chipsWrap}>
          {/* Only INSIGHTS gets a source chip, as on web — "From Faculty" and "You" are already
              implied by which segment you're looking at, so the chips were noise the web card
              doesn't carry. */}
          {src === 'insights' ? (
            <Text
              style={[styles.sourceBadge, { color: C.orange.ink, backgroundColor: C.orange.soft }]}
            >
              {SOURCE_BADGE.insights}
            </Text>
          ) : null}
          {/* Order is web's: source, then the API's `type` in caps, then the status pill. The
              type renders as bare coloured text with no fill, which keeps it distinct from the
              filled pill beside it. */}
          {kind ? <Text style={[styles.catBadge, { color: kind.color }]}>{kind.label}</Text> : null}
          {/* The status pill always shows, NOT ACTED included — web does, and the old
              "hide it when there's no actionable dest" rule silently swallowed it on every
              faculty track, since those rows carry no `action` object at all. */}
          <View style={[styles.statusPill, { backgroundColor: st.soft }]}>
            <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
          </View>
        </View>
        <Text style={styles.dateText}>{fmtWhen(row.when)}</Text>
      </View>

      <Text style={styles.title} numberOfLines={2}>
        {row.title}
      </Text>
      <Text style={styles.action} numberOfLines={2}>
        {actionFor(row)}
      </Text>

      {/* Subject, then the topics as chips with a count — web parity. Collapsed it shows the
          first chip and "+N more"; tapping that expands every topic and turns it into "less".
          The old single joined line hid how many topics a row covers, which is the count the
          card is meant to carry (a row here can hold 60+). */}
      {row.subject_name || row.topics.length > 0 ? (
        <View style={styles.subjectRow}>
          {row.subject_name ? (
            <Text style={styles.subjectName} numberOfLines={1}>
              {row.subject_name}
            </Text>
          ) : null}
          {(showAllTopics ? row.topics : row.topics.slice(0, TOPIC_CHIPS)).map((t, i) => (
            <Text key={`${t.code}-${i}`} style={styles.topicChipSm}>
              {t.name}
            </Text>
          ))}
          {hiddenTopics > 0 ? (
            <Touchable
              accessibilityLabel={
                showAllTopics ? 'Show fewer topics' : `Show ${hiddenTopics} more topics`
              }
              onPress={() => setShowAllTopics((v) => !v)}
            >
              <Text style={styles.topicMore}>
                {showAllTopics ? 'less' : `+${hiddenTopics} more`}
              </Text>
            </Touchable>
          ) : null}
        </View>
      ) : null}

      {/* Outcome — the measured lift ("Lift +2% (38% → 40%)") or the completed-practice
          result ("Practice: 3/5 correct · 60%"). */}
      {showOutcome ? (
        <View style={styles.outcomeWrap}>
          {hasResult ? (
            <View
              style={[
                styles.outcomeBox,
                {
                  backgroundColor:
                    delta > 0 ? ST.successSoft : delta < 0 ? `${ST.danger}10` : T.surfaceAlt,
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
                {`${delta < 0 ? 'Drop' : delta > 0 ? 'Lift' : 'No change'} ${liftVal > 0 ? '+' : ''}${fmtPct(liftVal)}% `}
                ({fmtPct(before as number)}% → {fmtPct(after as number)}%)
              </Text>
            </View>
          ) : row.practice ? (
            <View style={[styles.outcomeBox, { backgroundColor: ST.successSoft }]}>
              <Icon.trend size={13} color={ST.success} />
              <Text style={[styles.outcomeText, { color: ST.success }]}>
                Practice: {row.practice.correct}/{row.practice.total} correct ·{' '}
                {Math.round(row.practice.performance)}%
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {rightAction ? <View style={styles.cardBottom}>{rightAction}</View> : null}
    </>
  );

  // EVERY card opens its detail drawer, as on web. Not-acted rows used to render as a static
  // View, which is why a faculty track (they arrive `outcome: 'not_acted'` until opened) showed
  // its action chip — that's its own Touchable — but did nothing when the body was tapped.
  return (
    <Touchable accessibilityLabel={row.title} onPress={onOpen} style={styles.card}>
      {body}
    </Touchable>
  );
};

/** Step kind → the short tag the web shows on the right of each step row. */
const STEP_TAG: Record<string, string> = {
  read: 'READ',
  practice: 'PRACTICE',
  checkpoint: 'CHECKPOINT',
};

// Log-row detail sheet — matches the web drawer: subject, status, topics, what you
// did, outcome, and the linked track's progress + notes. Built as an absolute-fill
// overlay (not a native Modal) so it composes with the app's root overlays.
const LogDetailSheet = ({
  row,
  onClose,
  onOpenInsights,
  onOpenTrack,
  onStartPractice,
  onViewResults,
}: {
  row: ImproveLogRow | null;
  onClose: () => void;
  onOpenInsights: (csm?: number) => void;
  onOpenTrack: (trackId: number) => void;
  onStartPractice: (row: ImproveLogRow) => void;
  onViewResults: (row: ImproveLogRow) => void;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  // Hooks must run before the early return — `null` keeps the queries idle when closed.
  const trackId = row ? linkedTrackId(row) : null;
  const trackQ = useLogTrack(trackId);
  const notesQ = useLogNotes(trackId);
  if (!row) return null;
  const st = LOG_STATUS[statusKeyFor(row)] ?? LOG_STATUS.pending!;
  // Each status carries its own glyph in LOG_STATUS (clock / check / arrow / minus…). Web's
  // drawer pills show it; the card's compact pills stay text-only.
  const StatusIcon = Icon[st.icon];
  const src = sourceOf(row);
  const d = row.outcome_detail;
  const before = d?.before ?? null;
  const after = d?.after ?? null;
  const hasResult = before != null && after != null;
  // Exact API values — no rounding (#2). Prefer the server's `lift`; fall back to after − before.
  const liftVal = d?.lift != null ? d.lift : hasResult ? (after as number) - (before as number) : 0;
  const trackNote = trackId != null ? notesQ.data?.body?.trim() : null;
  const isPractice =
    (row.practice_test_id != null || canPickPractice(row)) &&
    !row.practice?.completed &&
    trackId == null;
  // Finished practice → the drawer offers the results page, matching the card's own chip so
  // the two never disagree about what this row's action is.
  const showResults = !!row.practice?.completed && row.practice_test_id != null && trackId == null;

  return (
    <View style={styles.overlay}>
      <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
        <View />
      </Touchable>
      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.sheetHead}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.sheetTitle}>{row.title}</Text>
            {row.subject_name ? (
              <Text style={styles.sheetSubject} numberOfLines={1}>
                {row.subject_name}
              </Text>
            ) : null}
            <Text style={styles.sheetMeta}>
              {fmtWhen(row.when)} · {SOURCE_BADGE[src]}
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
            <StatusIcon size={11} color={st.color} />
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
          <Text style={styles.sheetValue}>{whatYouDid(row)}</Text>

          {/* Outcome — ALWAYS present, as on web. With a measured before/after it's the lift
              line; until then it's the row's outcome as a pill ("In progress"), because a track
              under way has an outcome, just not a number yet. It used to be gated on the numbers
              existing, so the section vanished on every in-progress row. */}
          <Text style={styles.sectionLabel}>Outcome</Text>
          {hasResult ? (
            <Text
              style={[
                styles.sheetValue,
                { color: liftVal < 0 ? ST.danger : liftVal > 0 ? ST.success : T.muted },
              ]}
            >
              {`${liftVal < 0 ? 'Drop' : liftVal > 0 ? 'Lift' : 'No change'} ${liftVal > 0 ? '+' : ''}${fmtPct(liftVal)}% `}
              ({fmtPct(before as number)}% → {fmtPct(after as number)}%)
            </Text>
          ) : (
            <View style={[styles.statusPill, styles.sheetStatus, { backgroundColor: st.soft }]}>
              <StatusIcon size={11} color={st.color} />
              <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
            </View>
          )}

          {/* Round-2 §2.H — practice-test result for a card the student launched
              practice from (rendered like the track outcome block). */}
          {row.practice ? (
            <>
              <Text style={styles.sectionLabel}>Practice test</Text>
              <Text
                style={[
                  styles.sheetValue,
                  { color: row.practice.completed ? ST.success : T.muted },
                ]}
              >
                {row.practice.completed ? 'Completed' : 'In progress'} · {row.practice.correct}/
                {row.practice.total} correct · {Math.round(row.practice.performance)}%
              </Text>
            </>
          ) : null}

          {/* Track progress — the linked catch-up's steps, with the finished ones
              ticked. The bar is driven by the COMPLETED step count so an in-progress
              track never fills past the steps actually done (never crosses them). */}
          {trackId != null
            ? (() => {
                const steps = trackQ.data?.steps ?? [];
                const doneFromSteps = steps.filter((s) => s.state === 'done').length;
                const total = steps.length || row.total || null;
                // Prefer the count derived from the fetched steps so the fill matches
                // the ticks exactly; fall back to the row's count when steps aren't in.
                const done = steps.length > 0 ? doneFromSteps : (row.done ?? null);
                const pct =
                  done != null && total != null && total > 0
                    ? Math.round((done / total) * 100)
                    : null;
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
                        <Skeleton width="100%" height={14} color={T.surfaceAlt} />
                        <Skeleton width="80%" height={14} color={T.surfaceAlt} />
                        <Skeleton width="90%" height={14} color={T.surfaceAlt} />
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

                    {/* "Your notes from this track" — the student's saved note. */}
                    {trackNote ? (
                      <>
                        <View style={styles.notesLabelRow}>
                          <Icon.pencil size={12} color={T.mutedSoft} />
                          <Text style={[styles.sectionLabel, styles.notesLabel]}>
                            Your notes from this track
                          </Text>
                        </View>
                        <View style={styles.notesBox}>
                          <Text style={styles.notesBoxText}>{trackNote}</Text>
                        </View>
                      </>
                    ) : null}
                  </>
                );
              })()
            : null}
        </ScrollView>

        {trackId != null || row.csm != null || isPractice || showResults ? (
          <View style={styles.sheetFooter}>
            {trackId != null ? (
              <>
                {/* Track rows: open the track (primary), then Close — no "See related
                    course insights" here (web parity). The label is the row's own action, so a
                    faculty track that hasn't been started reads "Start catch-up" here exactly
                    as it does on the card. */}
                <Touchable
                  accessibilityLabel={trackAction(row) ?? 'Open this catch-up track'}
                  onPress={() => onOpenTrack(trackId)}
                  style={styles.primaryBtn}
                >
                  <Icon.trend size={14} color={inkOn(C.orange.solid)} />
                  <Text style={styles.primaryBtnText}>
                    {trackAction(row) ?? 'Open this catch-up track'}
                  </Text>
                </Touchable>
                <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Close</Text>
                </Touchable>
              </>
            ) : showResults ? (
              <Touchable
                accessibilityLabel="View results"
                onPress={() => onViewResults(row)}
                style={styles.primaryBtn}
              >
                <Icon.trend size={14} color={inkOn(C.orange.solid)} />
                <Text style={styles.primaryBtnText}>View results</Text>
              </Touchable>
            ) : isPractice ? (
              <Touchable
                accessibilityLabel="Start practice"
                onPress={() => onStartPractice(row)}
                style={styles.primaryBtn}
              >
                <Icon.book size={14} color={inkOn(C.orange.solid)} />
                <Text style={styles.primaryBtnText}>Start practice</Text>
              </Touchable>
            ) : row.csm != null ? (
              <Touchable
                accessibilityLabel="See related course insights"
                onPress={() => onOpenInsights(row.csm)}
                style={styles.primaryBtn}
              >
                <Icon.trend size={14} color={inkOn(C.orange.solid)} />
                <Text style={styles.primaryBtnText}>See related course insights</Text>
              </Touchable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
};

// Centred notes popup — for improved / not-acted rows that carry a note. Title stays on
// a single line (truncated); the note body fills the space below.
const NotesPopup = ({
  row,
  onClose,
}: {
  row: ImproveLogRow | null;
  onClose: () => void;
}): JSX.Element | null => {
  if (!row) return null;
  return (
    <View style={styles.popupOverlay}>
      <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
        <View />
      </Touchable>
      <View style={styles.popupCard}>
        <View style={styles.popupHead}>
          <Icon.pencil size={14} color={C.orange.solid} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.popupTitle}>Your notes</Text>
            <Text style={styles.popupSubtitle} numberOfLines={1}>
              {row.title}
            </Text>
          </View>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.sheetClose}>
            <Icon.x size={15} color={T.muted} />
          </Touchable>
        </View>
        <ScrollView
          style={styles.popupBody}
          contentContainerStyle={{ padding: 16 }}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.popupNoteText}>{row.note?.trim()}</Text>
        </ScrollView>
      </View>
    </View>
  );
};

// Screen-shaped shimmer while the log loads (skeleton, not a spinner — CONVENTIONS).
const OutcomesSkeleton = (): JSX.Element => (
  <View style={{ gap: 10 }}>
    {[0, 1, 2, 3].map((i) => (
      <View key={i} style={styles.card}>
        <View style={styles.cardTop}>
          <Skeleton width={60} height={11} color={T.surfaceAlt} />
          <Skeleton width={54} height={16} radius={5} color={T.surfaceAlt} />
          <Skeleton
            width={90}
            height={20}
            radius={999}
            color={T.surfaceAlt}
            style={{ marginLeft: 'auto' }}
          />
        </View>
        <Skeleton width="85%" height={16} color={T.surfaceAlt} style={{ marginTop: 4 }} />
        <Skeleton width="55%" height={13} color={T.surfaceAlt} style={{ marginTop: 8 }} />
        <Skeleton width="70%" height={12} color={T.surfaceAlt} style={{ marginTop: 10 }} />
      </View>
    ))}
  </View>
);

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
  filterChip: {
    height: 32,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  // Outcome filters — a shorter, lighter row under the source segments (three fixed chips, so
  // no horizontal scroll needed).
  outcomeFilterRow: { flexDirection: 'row', gap: 7 },
  outcomeFilterChip: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outcomeFilterText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold },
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
  // Header: a wrapping chip group (left) + the date pinned to the trailing edge (right).
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  // Source + category + status flow in a line; when they run out of room they wrap to
  // the next line together, without pushing the date.
  chipsWrap: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  dateText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    flexShrink: 0,
    paddingTop: 4,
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
  action: { fontSize: 12, color: T.muted, marginTop: 5, lineHeight: 17 },
  // Subject + topic chips + the more/less toggle flow on one wrapping row; the chips wrap to
  // the next line rather than truncating, so a long topic name stays readable.
  subjectRow: {
    marginTop: 7,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
  },
  subjectName: { fontSize: 11.5, fontFamily: FONTS.monoMedium, color: C.orange.solid },
  topicChipSm: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.muted,
    backgroundColor: T.chip,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  topicMore: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textDecorationLine: 'underline',
  },
  // Category / urgency badge on a log card.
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
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
  },
  // Outcome section (result pill).
  outcomeWrap: { marginTop: 9 },
  // Measured lift/drop pill on a card.
  outcomeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 7,
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 9,
  },
  outcomeText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  noTopics: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  // Right-side pill action (Start practice / Notes).
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: C.orange.soft,
  },
  pillBtnText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: C.orange.ink },
  detailHint: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  detailHintText: { fontSize: 11, fontFamily: FONTS.sansSemibold, color: C.orange.solid },
  // Detail sheet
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
  sheetSubject: { fontSize: 12, fontFamily: FONTS.monoMedium, color: C.orange.solid, marginTop: 4 },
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
  // Linked-track progress + step list.
  progressHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  progressMeta: { fontSize: 11, fontFamily: FONTS.mono, color: T.muted },
  progressTrack: { height: 5, borderRadius: 5, backgroundColor: T.surfaceAlt, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 5 },
  stepsLoading: { paddingVertical: 16, gap: 10 },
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
  // "Your notes from this track" block.
  notesLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  notesLabel: { marginTop: 14, marginBottom: 7 },
  notesBox: {
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  notesBoxText: { fontSize: 13, color: T.ink, lineHeight: 20 },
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
  secondaryBtnText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  // Centred notes popup
  popupOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18,16,14,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    zIndex: 45,
  },
  popupCard: {
    width: '100%',
    maxHeight: '70%',
    backgroundColor: T.surface,
    borderRadius: 16,
    overflow: 'hidden',
  },
  popupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  popupTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  popupSubtitle: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  popupBody: { flexShrink: 1 },
  popupNoteText: { fontSize: 14, color: T.ink, lineHeight: 21 },
});
