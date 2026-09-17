// Catch-up tracks — landing screen with two tabs (Course insights / Catch-up
// tracks) and a "Start a new track" picker sheet. 1:1 with the prototype
// InsightsScreen (view≠log); data + flow match the web app:
//   tracks   → GET /getTracks (tap a card to resume via GET /getTrack)
//   picker   → GET /getCatchupSubjects → GET /getWeakTopics?csm= → POST /buildTrack
//   insights → GET /getCourseInsights?csm= per subject (a focus area's action either
//              builds a track or, when the server flags mode:'resume', opens the
//              live track that already covers it)
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { ErrorState, Loader, Touchable } from '@core/components';
import { storage } from '@core/storage';
import { hideLoader, showAlert, showLoader } from '@core/utils';

import { Bar, PageHeader, PrimaryButton, Segmented } from '../components';
import { Icon } from '../Icons';
import { catchupApi } from '../services/catchupApi';
import {
  catchupKeys,
  useAllTopics,
  useCatchupSubjects,
  useCourseInsights,
  useSubjects,
  useTracks,
  useWeakTopics,
} from '../hooks/useCatchup';
import type {
  BuildTrackBody,
  CatchupSubject,
  FocusArea,
  InsightAction,
  InsightHighlight,
  Subject,
  TopicRef,
  TrackSummary,
} from '../apiTypes';
import { C, FONTS, INSIGHT_KIND, ST, T, inkOn } from '../theme';
import type { CatchupStackParamList } from '../types';

type Nav = NativeStackNavigationProp<CatchupStackParamList>;
type Rt = RouteProp<CatchupStackParamList, 'CatchupHome'>;

/** Persisted so the Course-insights subject survives an app kill + reopen. */
const SEL_CSM_KEY = 'catchup.insights.selCsm';
/** Module-level (survives this screen unmounting/remounting on a Home round-trip, unlike a
 *  component ref) — the stored selection is read back only ONCE per app process, right after
 *  a real cold start. Any later mount within the same running session (e.g. Home → back,
 *  which fully unmounts this screen) starts fresh instead of restoring the old chip. */
let consumedStoredSelCsm = false;

/** Server error message (carried in ApiError.details for in-body errors). */
const errText = (e: unknown): string => {
  const d = (e as { details?: unknown })?.details;
  return typeof d === 'string' && d ? d : 'Something went wrong — please try again';
};

/** "BACSE106_Operating Systems" → { code:'BACSE106', name:'Operating Systems' }. */
const splitSubjectName = (full: string): { code: string | null; name: string } => {
  const i = full.indexOf('_');
  return i > 0 ? { code: full.slice(0, i), name: full.slice(i + 1) } : { code: null, name: full };
};

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
/** 'YYYY-MM-DD HH:MM:SS' → '8 Aug 2026' (the card due date). Null when unparseable/absent. */
const fmtDueDate = (s?: string | null): string | null => {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  const [, y, mo, d] = m;
  return `${parseInt(d!, 10)} ${MONTHS_SHORT[parseInt(mo!, 10) - 1] ?? ''} ${y}`;
};

/** How many topic chips a track card shows before collapsing to "+N more". */
const TRACK_TOPIC_CHIPS = 2;

/**
 * Close-the-loop resume flip: the server marks an insight action `mode:'resume'`
 * with the `remediation_id` of a live track that already covers the topic. Then the
 * CTA must OPEN that track, not build a second one. (The server also guards this —
 * buildTrack returns the existing track — but honouring the flag keeps the button
 * label honest and skips a wasted round-trip.)
 */
const resumeTrackId = (action?: InsightAction | null): number | null =>
  action?.mode === 'resume' && typeof action.remediation_id === 'number'
    ? action.remediation_id
    : null;

// One "my tracks" card (GET /getTracks). Tapping resumes the runner (GET /getTrack).
const TrackCard = ({
  track,
  onPress,
}: {
  track: TrackSummary;
  onPress: () => void;
}): JSX.Element => {
  const done = track.status === 'completed';
  const topics = track.topics;
  // Urgency flag (URGENT / NEEDS ATTENTION) — a SOLID pill, independent of the due date.
  const flag = track.flag ? INSIGHT_KIND[track.flag] : undefined;
  // Progress-status pill (NOT STARTED / IN PROGRESS / STUCK), each with its own tinted
  // background; a faculty track that expired unopened reads "Not attempted".
  const statusMeta: { label: string; color: string; bg: string } | null = done
    ? null
    : track.not_attempted
      ? { label: 'Not attempted', color: ST.warning, bg: ST.warningSoft }
      : track.status === 'stuck'
        ? { label: 'Stuck', color: ST.danger, bg: ST.dangerSoft }
        : track.status === 'in_progress' || track.status === 'active'
          ? { label: 'In progress', color: C.orange.ink, bg: C.orange.soft }
          : track.status === 'not_started'
            ? { label: 'Not started', color: T.muted, bg: T.chip }
            : null;
  const dueDate = fmtDueDate(track.due_at);
  return (
    <Touchable accessibilityLabel={track.title} onPress={onPress} style={styles.trackCard}>
      <View style={styles.trackTop}>
        {/* Wrapping tile group. Urgent wraps to a second line (before the subject)
            when the row runs out of space; the due date stays pinned top-right. */}
        <View style={styles.trackTiles}>
          <Text
            style={[
              styles.trackSource,
              track.source === 'faculty'
                ? { color: C.teal.ink, backgroundColor: C.teal.soft }
                : { color: C.orange.ink, backgroundColor: C.orange.soft },
            ]}
          >
            {track.source === 'faculty' ? 'From Faculty' : 'Self'}
          </Text>
          {statusMeta ? (
            <Text
              style={[
                styles.trackTile,
                { color: statusMeta.color, backgroundColor: statusMeta.bg },
              ]}
            >
              {statusMeta.label}
            </Text>
          ) : null}
          {!done && flag ? (
            <Text
              style={[styles.trackTile, { color: inkOn(flag.color), backgroundColor: flag.color }]}
            >
              {flag.label}
            </Text>
          ) : null}
          {track.subject_name ? (
            <Text style={styles.trackSubject}>{track.subject_name}</Text>
          ) : null}
        </View>
        {/* Fixed trailing slot — due date (red), "Past due" when expired, or the
            completed track's lift chip. Never leaves the top-right corner. */}
        <View style={styles.trackTrailing}>
          {done && track.lift != null ? (
            // QA: a declining outcome is a "drop", not a "lift".
            (() => {
              const declining = track.lift < 0;
              const chipColor = declining ? ST.danger : ST.success;
              return (
                <View
                  style={[
                    styles.liftChip,
                    declining ? { backgroundColor: `${ST.danger}14` } : null,
                  ]}
                >
                  {declining ? (
                    <Icon.arrowDown size={10} color={chipColor} />
                  ) : (
                    <Icon.trend size={10} color={chipColor} />
                  )}
                  <Text style={[styles.liftText, { color: chipColor }]}>
                    {track.lift > 0 ? '+' : ''}
                    {/* The API's own value, unrounded — a 27.88% drop must not read as 28%.
                        A whole number still prints bare (30, not 30.00). */}
                    {track.lift}% {declining ? 'drop' : 'lift'}
                  </Text>
                </View>
              );
            })()
          ) : !done && track.expired ? (
            <Text style={styles.trackDue}>Past due</Text>
          ) : !done && dueDate ? (
            <Text style={styles.trackDue}>{`Due ${dueDate}`}</Text>
          ) : null}
        </View>
      </View>
      <Text style={styles.trackTitle} numberOfLines={2}>
        {track.title}
      </Text>
      {/* Web parity: the first few topics as chips, then "+N more" — not one
          truncated line, so the student can read at least two topic names. The chips
          carry no numberOfLines, so a long name wraps inside its chip (capped at the
          card width) rather than being cut off mid-word. */}
      {topics.length > 0 ? (
        <View style={styles.trackTopicRow}>
          {topics.slice(0, TRACK_TOPIC_CHIPS).map((t, ti) => (
            <Text key={`${t.code}-${ti}`} style={styles.trackTopicChip}>
              {t.name}
            </Text>
          ))}
          {topics.length > TRACK_TOPIC_CHIPS ? (
            <Text style={styles.trackTopicMore}>+{topics.length - TRACK_TOPIC_CHIPS} more</Text>
          ) : null}
        </View>
      ) : null}
      <View style={{ marginTop: 10 }}>
        <Bar value={track.pct} color={done ? ST.success : C.orange.solid} height={6} />
        <Text style={styles.trackSteps}>
          {track.done}/{track.total} steps{done ? ' · completed' : ''}
        </Text>
      </View>
    </Touchable>
  );
};

// Strengths / Opportunities list inside a course card. The web shows these as full
// columns with a count in the header and "Nothing here right now." when empty; on
// mobile the compact check-rows are kept, with long lists capped ("+N more").
const HighlightSection = ({
  label,
  color,
  items,
}: {
  label: string;
  color: string;
  items: InsightHighlight[];
}): JSX.Element => {
  const shown = items.slice(0, 6);
  return (
    <View style={styles.strengthsWrap}>
      <View style={styles.strengthsHead}>
        <Text style={[styles.strengthsLabel, { color }]}>{label}</Text>
        <Text style={styles.sectionCount}>{items.length}</Text>
      </View>
      {items.length === 0 ? <Text style={styles.sectionEmpty}>Nothing here right now.</Text> : null}
      {/* Web parity (#5): highlight the topic TITLE (bold ink), headline as a sub-line, and
          the mastery as a coloured pill — mirroring the Focus-areas item layout above,
          instead of one flat "name — headline · %" muted string. */}
      <View style={{ gap: 9 }}>
        {shown.map((h, hi) => {
          const m = h.mastery != null ? h.mastery : null;
          return (
            <View key={`${h.topic.code}-${hi}`} style={styles.focusItem}>
              <View style={styles.focusItemHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.focusTopic}>{h.topic.name}</Text>
                </View>
                {m != null ? (
                  <Text style={[styles.masteryPill, { color, backgroundColor: `${color}14` }]}>
                    {m}% MASTERY
                  </Text>
                ) : null}
              </View>
              <Text style={styles.signalText}>{h.headline}</Text>
            </View>
          );
        })}
      </View>
      {items.length > shown.length ? (
        <Text style={styles.moreText}>+{items.length - shown.length} more topics</Text>
      ) : null}
    </View>
  );
};

export const CatchupScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const route = useRoute<Rt>();
  const qc = useQueryClient();
  // A "See related course insights" jump (from Logs & outcomes) lands here with a csm.
  const paramCsm = route.params?.insightsCsm;
  const [sub, setSub] = useState<'insights' | 'tracks'>(paramCsm != null ? 'insights' : 'tracks');
  // Both tabs' ScrollViews stay mounted (see the render below) — reset both to the top on
  // every switch so returning to a tab never lands mid-scroll from a previous visit.
  const insightsScrollRef = useRef<ScrollView>(null);
  const tracksScrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    insightsScrollRef.current?.scrollTo({ y: 0, animated: false });
    tracksScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [sub]);

  // start-a-new-track picker
  const [picker, setPicker] = useState(false);
  const [pStep, setPStep] = useState<'subject' | 'topics'>('subject');
  const [pSubject, setPSubject] = useState<CatchupSubject | null>(null);
  const [pSel, setPSel] = useState<string[]>([]); // selected topic codes
  // Weak-topics vs. All-topics tab in the topic step (web parity — BUG_003/004).
  const [pMode, setPMode] = useState<'weak' | 'all'>('weak');
  /**
   * Topics carried in from an Insights & actions card (dest 'improve'). They are
   * pre-selected in the picker, and kept here so `startFromPicker` can still resolve
   * one that isn't in the weak/all list — a card topic need not be in either.
   */
  const [pSeed, setPSeed] = useState<TopicRef[]>([]);
  /** The source card's id → sent as `source_card_id` on the build (close-the-loop). */
  const [pCardId, setPCardId] = useState<number | null>(null);

  // My catch-up tracks (GET /getTracks) — only fetched while the Tracks tab is active.
  // SC-046 note: the runner's finalize path already invalidates this key (TrackRunnerScreen
  // finishStep/completeTrack), so returning to this tab refetches and the card progress updates.
  const tracksQ = useTracks(sub === 'tracks');
  // The API's `active` array is "unfinished", which mixes work the student can still do with
  // work whose deadline has gone. Web splits those: only live tracks stay under Active, while
  // past-due / not-attempted ones sit under Completed (they can be reviewed but not scored, and
  // the runner already opens them read-only). Inside Completed, web leads with the past-due /
  // not-attempted ones and puts the genuinely finished tracks — the ones carrying a lift/drop
  // chip — after them. Then order by due date: Active soonest-first, the closed ones
  // most-recent-first. `due_at` is 'YYYY-MM-DD HH:MM:SS' (space→'T' for iOS Date.parse);
  // no-due-date self-practice tracks fall to the end.
  const { activeTracks, completedTracks } = useMemo(() => {
    const dueMs = (s?: string | null): number | null => {
      if (!s) return null;
      const t = Date.parse(s.replace(' ', 'T'));
      return Number.isNaN(t) ? null : t;
    };
    const byDue = (recentFirst: boolean) => (a: TrackSummary, b: TrackSummary) => {
      const am = dueMs(a.due_at);
      const bm = dueMs(b.due_at);
      if (am == null && bm == null) return 0;
      if (am == null) return 1; // no due date → end of the group
      if (bm == null) return -1;
      return recentFirst ? bm - am : am - bm;
    };
    const unfinished = tracksQ.data?.active ?? [];
    return {
      activeTracks: unfinished.filter((t) => !t.expired).sort(byDue(false)),
      completedTracks: [
        ...unfinished.filter((t) => t.expired).sort(byDue(true)),
        ...(tracksQ.data?.completed ?? []),
      ],
    };
  }, [tracksQ.data?.active, tracksQ.data?.completed]);

  // Subjects (GET /getCourses) — the Course-insights tab only. It is the sole source
  // of sectionId/accountId, which "Open subject" needs; the picker uses the list below.
  const subjectsQ = useSubjects(sub === 'insights');
  const subjects = subjectsQ.data ?? [];

  // Picker subjects (GET /getCatchupSubjects) — carries each subject's weak-topic
  // count so the rows read "3 weak topics observed" / "On track" (web parity).
  const pickerSubjectsQ = useCatchupSubjects(picker);
  // Memoised: an effect below depends on this list, and a fresh [] each render
  // would re-run it every time.
  const pickerSubjectsData = pickerSubjectsQ.data;
  const pickerSubjects = useMemo(() => pickerSubjectsData ?? [], [pickerSubjectsData]);
  const weakQ = useWeakTopics(pStep === 'topics' ? (pSubject?.csm ?? null) : null);
  // Memoised: the weak-code set below derives from this, and a fresh [] each render
  // would rebuild it every time.
  const weakTopicsData = weakQ.data?.topics;
  const weakTopics = useMemo(() => weakTopicsData ?? [], [weakTopicsData]);

  // "All topics" tab (BUG_003/004) — units → groups → topics for the chosen subject.
  // Fetched lazily only when the All-topics tab is active (like the web app).
  const allQ = useAllTopics(pStep === 'topics' && pMode === 'all' ? (pSubject?.csm ?? null) : null);
  // Flatten to unit sections (for grouped rendering) and a code→TopicRef map (for build).
  const allUnits = (allQ.data ?? []).flatMap((c) => c.units ?? []);
  const allTopicByCode = new Map<string, TopicRef>();
  allUnits.forEach((u) =>
    (u.syllabus_groups ?? []).forEach((g) =>
      (g.topics ?? []).forEach((t) =>
        allTopicByCode.set(t.topic_code, {
          type: t.topic_type,
          code: t.topic_code,
          name: t.topic_name,
        }),
      ),
    ),
  );
  const allTopicsCount = allTopicByCode.size;

  // Course insights — like the web app: pick a course chip first, then fetch that
  // course's GET /getCourseInsights?csm=. The choice is restored from a nav param (Logs
  // jump) or, once per app process, from MMKV — so an app kill + reopen keeps it, but
  // leaving to Home and back (which fully unmounts this screen) does NOT; that mount finds
  // consumedStoredSelCsm already true and starts fresh (see the module-level flag above).
  const [selCsm, setSelCsmState] = useState<number | null>(() => {
    if (paramCsm != null) return paramCsm;
    if (consumedStoredSelCsm) return null;
    consumedStoredSelCsm = true;
    return storage.getNumber(SEL_CSM_KEY) ?? null;
  });
  const setSelCsm = (csm: number | null): void => {
    setSelCsmState(csm);
    if (csm == null) storage.remove(SEL_CSM_KEY);
    else storage.setNumber(SEL_CSM_KEY, csm);
  };
  // Re-selecting via a fresh nav param (arriving here while already mounted).
  useEffect(() => {
    if (paramCsm != null) {
      setSelCsm(paramCsm);
      setSub('insights');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramCsm]);
  const selSubject = subjects.find((s) => s.csm === selCsm) ?? null;
  const insightsQ = useCourseInsights(selCsm, sub === 'insights');

  // Default the Course-insights subject to the FIRST one (e.g. Java Programming) when the
  // user arrives WITHOUT a flow jump and nothing valid is cached — so this tab always lands
  // on a subject instead of the "Pick a subject" empty state. A cached/valid choice is kept
  // (survives leaving + returning); a flow param (paramCsm) always wins and is handled above.
  useEffect(() => {
    if (paramCsm != null || subjects.length === 0) return;
    const valid = selCsm != null && subjects.some((s) => s.csm === selCsm);
    if (!valid) setSelCsm(subjects[0]!.csm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjects.length, selCsm, paramCsm]);

  // Keep the selected chip in view: on a flow jump the chosen subject can be off-screen in
  // the horizontal chip bar, so scroll it into focus. `chipX` is filled by each chip's
  // onLayout; the effect handles later selection changes, and the onLayout handles the first
  // mount (which runs before layout, so `chipX` is still empty when the effect first fires).
  const chipScrollRef = useRef<ScrollView>(null);
  const chipX = useRef<Record<number, number>>({});
  const chipScrolled = useRef(false);
  const scrollChipIntoView = (csm: number | null): void => {
    const idx = subjects.findIndex((s) => s.csm === csm);
    const x = idx >= 0 ? chipX.current[idx] : undefined;
    if (x != null) chipScrollRef.current?.scrollTo({ x: Math.max(0, x - 16), animated: true });
  };
  useEffect(() => {
    scrollChipIntoView(selCsm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selCsm, subjects.length]);

  const openTrack = (trackId: number, expired?: boolean): void =>
    navigation.navigate('TrackRunner', { trackId, expired });

  /** Web parity (BUG_008): jump to the subject's course page from Course insights. */
  const openSubject = (s: Subject): void => {
    if (s.sectionId == null) {
      showAlert("This subject can't be opened right now.");
      return;
    }
    (navigation.getParent() as { navigate: (n: string, p?: object) => void } | undefined)?.navigate(
      'course',
      {
        screen: 'CourseDetail',
        params: {
          csmId: s.csm,
          sectionId: s.sectionId,
          accountId: s.accountId ?? undefined,
          name: s.name,
          semesterId: s.semesterId ?? undefined,
        },
      },
    );
  };

  /** POST /buildTrack → open the runner, which fetches GET /getTrack?track_id= (web-app flow). */
  const buildAndStart = (body: BuildTrackBody): void => {
    showLoader('Building your track…');
    catchupApi
      .buildTrack(body)
      .then((runner) => {
        // Do NOT seed the runner cache — navigate and let the runner load via GET /getTrack?track_id=
        // fresh, exactly like the web (buildTrack → getTrack). Invalidate both the list and this
        // track so the runner reflects the server's latest.
        void qc.invalidateQueries({ queryKey: catchupKeys.track(runner.id) });
        void qc.invalidateQueries({ queryKey: catchupKeys.tracks() });
        setPicker(false);
        openTrack(runner.id);
      })
      .catch((e) => {
        // A JS alert overlay renders BELOW a native <Modal>, so an alert fired while
        // the picker sheet is open sits behind it — the first tap only closes the
        // sheet and a second is needed to dismiss the alert (QA issue 9). Close the
        // sheet first, then surface the error once the modal has finished animating.
        setPicker(false);
        if (isOfflineError(e)) return; // the global offline alert already fired
        setTimeout(() => showAlert(errText(e)), 320);
      })
      .finally(hideLoader);
  };

  /**
   * "Start a catch-up" intent from a home Insights & actions card (dest 'improve').
   * Per the close-the-loop contract this is NOT an auto-build: it opens the picker
   * on the topic step with the card's topics PRE-SELECTED, so the student confirms
   * (or edits) before a track is created. Fires once per intent; the params are
   * cleared immediately so returning here doesn't re-open the sheet.
   */
  const buildCsm = route.params?.buildCsm;
  const buildTopics = route.params?.buildTopics;
  const buildCardId = route.params?.buildCardId;
  const seededRef = useRef<number | null>(null);
  useEffect(() => {
    if (buildCsm == null || !buildTopics?.length) {
      // Params cleared (below) → arm for the NEXT intent, so tapping the same card
      // again after cancelling the sheet re-opens it.
      seededRef.current = null;
      return;
    }
    if (seededRef.current === buildCsm) return;
    seededRef.current = buildCsm;
    navigation.setParams({ buildCsm: undefined, buildTopics: undefined, buildCardId: undefined });
    // The card carries only a csm; the picker header needs a name, which arrives with
    // getCatchupSubjects. Seed a minimal subject now and let the effect below fill in
    // the real name once that list resolves.
    setPSubject({ csm: buildCsm, name: '', code: null, weakCount: null, onTrack: null });
    setPSeed(buildTopics);
    setPCardId(typeof buildCardId === 'number' ? buildCardId : null);
    setPSel(buildTopics.map((t) => t.code));
    setPMode('weak');
    setPStep('topics');
    setPicker(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildCsm, buildTopics, buildCardId]);

  // Fill in the seeded subject's real name once getCatchupSubjects resolves.
  useEffect(() => {
    if (!picker || pSubject == null || pSubject.name !== '') return;
    const match = pickerSubjects.find((s) => s.csm === pSubject.csm);
    if (match) setPSubject(match);
  }, [picker, pSubject, pickerSubjects]);

  const openPicker = (): void => {
    setPStep('subject');
    setPSubject(null);
    setPSel([]);
    setPSeed([]);
    setPCardId(null);
    setPMode('weak');
    setPicker(true);
  };
  const chooseSubject = (s: CatchupSubject): void => {
    setPSubject(s);
    setPSel([]);
    setPSeed([]);
    setPCardId(null);
    setPMode('weak');
    setPStep('topics'); // triggers useWeakTopics(csm)
  };
  /**
   * Course insights → "Choose topics to practice": the SAME picker sheet, opened
   * straight on the topic step for the subject already being viewed (web parity —
   * the insights card offers this next to "Open subject"). The subject step is
   * skipped, so weakCount/onTrack aren't needed here.
   */
  const openPickerForSubject = (csm: number, name: string): void => {
    setPSubject({ csm, name, code: null, weakCount: null, onTrack: null });
    setPSel([]);
    setPSeed([]);
    setPCardId(null);
    setPMode('weak');
    setPStep('topics');
    setPicker(true);
  };
  // Switching the Weak/All tab clears the selection (the two tabs list different
  // topics) — except the seeded card topics, which stay checked in both tabs.
  const changeMode = (m: 'weak' | 'all'): void => {
    if (m === pMode) return;
    setPMode(m);
    setPSel(pSeed.map((t) => t.code));
  };
  const toggleSel = (code: string): void =>
    setPSel((sm) => (sm.includes(code) ? sm.filter((x) => x !== code) : [...sm, code]));
  const startFromPicker = (): void => {
    if (!pSubject || pSel.length === 0) return;
    // Pass the topic trio back verbatim ({type, code, name}) — exactly what web sends.
    // Resolve each selected code against the active tab's list, falling back to the
    // seeded card topics so a card topic that isn't in weak/all still builds.
    const seedByCode = new Map(pSeed.map((t) => [t.code, t]));
    const listByCode =
      pMode === 'weak'
        ? new Map(weakTopics.map((t) => [t.code, { type: t.type, code: t.code, name: t.name }]))
        : allTopicByCode;
    const topics = pSel
      .map((code) => listByCode.get(code) ?? seedByCode.get(code))
      .filter((t): t is TopicRef => t != null);
    if (topics.length === 0) return;
    buildAndStart({
      csm: pSubject.csm,
      topics,
      ...(pCardId != null ? { source_card_id: pCardId } : null),
    });
  };

  /** Resume the linked track when the server flagged one, else build (focus area / all). */
  const startFromAction = (action: InsightAction | undefined, fallback: BuildTrackBody): void => {
    const resumeId = resumeTrackId(action);
    if (resumeId != null) {
      openTrack(resumeId);
      return;
    }
    buildAndStart(action?.params ?? fallback);
  };
  const startFromFocus = (csm: number, f: FocusArea): void =>
    startFromAction(f.action, { csm, topics: [f.topic] });

  /** Codes the server reports as weak — badges the matching All-topics rows. */
  const weakCodes = useMemo(() => new Set(weakTopics.map((t) => t.code)), [weakTopics]);

  // One selectable topic checkbox row — shared by the Weak and All-topics tabs.
  const topicRow = (code: string, name: string, sub: string | null, weak = false): JSX.Element => {
    const on = pSel.includes(code);
    return (
      <Touchable
        key={code}
        accessibilityLabel={name}
        onPress={() => toggleSel(code)}
        style={[
          styles.topicRow,
          {
            borderColor: on ? C.orange.solid : T.line,
            backgroundColor: on ? C.orange.soft : T.surface,
          },
        ]}
      >
        <View
          style={[
            styles.topicCheck,
            on
              ? { backgroundColor: C.orange.solid, borderWidth: 0 }
              : { borderWidth: 2, borderColor: T.line },
          ]}
        >
          {on ? <Icon.check size={12} color={inkOn(C.orange.solid)} /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.topicTextRow}>
            <Text
              style={[styles.topicText, { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium }]}
            >
              {name}
            </Text>
            {/* Web parity: an "All topics" row the server also reports as weak carries
                a small weak badge, so the two tabs stay cross-referenced. */}
            {weak ? <Text style={styles.weakBadge}>weak</Text> : null}
          </View>
          {sub ? <Text style={styles.topicSub}>{sub}</Text> : null}
        </View>
      </Touchable>
    );
  };

  // Seeded card topics the active tab doesn't list — rendered as their own group so a
  // pre-selected topic is always visible and uncheckable, never a hidden selection.
  const seedOnly = pSeed.filter((t) =>
    pMode === 'weak' ? !weakTopics.some((w) => w.code === t.code) : !allTopicByCode.has(t.code),
  );

  // The active tab has a usable topic list (drives the pinned CTA visibility). Seeded
  // topics alone are enough to build, so they also enable the CTA.
  const topicsReady =
    seedOnly.length > 0 ||
    (pMode === 'weak'
      ? !weakQ.isPending && !weakQ.error && weakTopics.length > 0
      : !allQ.isPending && !allQ.error && allTopicsCount > 0);

  return (
    <View style={styles.root}>
      <PageHeader
        title="Catch-up tracks"
        subtitle="What's going wrong, and step-by-step ways to catch up"
        onBack={() => navigation.goBack()}
        topInset={insets.top}
      />

      <View style={styles.segWrap}>
        <Segmented
          options={[
            { id: 'insights', label: 'Course insights' },
            { id: 'tracks', label: 'Catch-up tracks' },
          ]}
          value={sub}
          onChange={(id) => setSub(id as 'insights' | 'tracks')}
        />
      </View>

      {/* Both tabs stay mounted, each in its own ScrollView; switching only toggles
          visibility, which keeps switching instant — remounting on every switch
          re-rendered every card and felt like a hang. Both scroll to the top on every
          switch (see the effect above) so returning to a tab never lands mid-scroll. */}
      <View style={{ flex: 1 }}>
        <ScrollView
          ref={insightsScrollRef}
          style={[styles.tabScroll, sub !== 'insights' && styles.hiddenTab]}
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <>
            <Text style={styles.intro}>
              {
                "A per-course read on where you're strong and what's slipping, drawn from your recent quizzes and practice."
              }
            </Text>
            {subjectsQ.isPending ? (
              <View style={styles.tabLoading}>
                <Loader label="Loading your courses…" />
              </View>
            ) : subjectsQ.error ? (
              <ErrorState error={subjectsQ.error} onRetry={() => void subjectsQ.refetch()} />
            ) : (
              <>
                {/* Course chips — pick one to fetch its insights (web-app flow). */}
                <ScrollView
                  ref={chipScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  {subjects.map((s, si) => {
                    const on = selCsm === s.csm;
                    return (
                      // Wrapper carries onLayout (Touchable forwards neither ref nor onLayout)
                      // so we can scroll the selected chip into view. csm can repeat across
                      // sections → combine with index for a unique key.
                      <View
                        key={`${s.csm}-${si}`}
                        onLayout={(e) => {
                          chipX.current[si] = e.nativeEvent.layout.x;
                          if (selCsm === s.csm && !chipScrolled.current) {
                            chipScrolled.current = true;
                            scrollChipIntoView(s.csm);
                          }
                        }}
                      >
                        <Touchable
                          accessibilityLabel={s.name}
                          onPress={() => setSelCsm(s.csm)}
                          style={[
                            styles.courseChip,
                            {
                              borderColor: on ? C.orange.solid : T.line,
                              backgroundColor: on ? C.orange.soft : T.surface,
                            },
                          ]}
                        >
                          <View style={styles.chipDot} />
                          <Text
                            style={[
                              styles.chipText,
                              on ? { color: C.orange.ink, fontFamily: FONTS.sansSemibold } : null,
                            ]}
                            numberOfLines={1}
                          >
                            {s.name}
                          </Text>
                        </Touchable>
                      </View>
                    );
                  })}
                </ScrollView>

                {selCsm == null || !selSubject ? (
                  // Default (no course chosen) — the web app's empty state.
                  <View style={styles.pickCard}>
                    <View style={styles.pickIconBox}>
                      <Icon.bulb size={22} color={C.orange.solid} />
                    </View>
                    <Text style={styles.pickTitle}>Pick a subject to see insights</Text>
                    <Text style={styles.pickBody}>
                      Select one of your subjects above to see focus areas, strengths, and
                      opportunities tailored to your progress.
                    </Text>
                  </View>
                ) : insightsQ.isPending ? (
                  <View style={styles.tabLoading}>
                    <Loader label="Reading this course…" />
                  </View>
                ) : insightsQ.error ? (
                  <ErrorState error={insightsQ.error} onRetry={() => void insightsQ.refetch()} />
                ) : (
                  (() => {
                    const data = insightsQ.data!;
                    const { code, name } = splitSubjectName(selSubject.name);
                    const onTrack = data.focus_areas.length === 0;
                    const headline = data.headline?.trim();
                    return (
                      <View style={styles.insightsWrap}>
                        {/* Header card — subject + headline + subject-level actions (#5). */}
                        <View style={styles.focusCard}>
                          <View style={styles.focusHead}>
                            {code ? <Text style={styles.focusCode}>{code}</Text> : null}
                            <Text style={styles.focusCourse}>{name}</Text>
                            {!onTrack ? <Text style={styles.attnBadge}>Attention</Text> : null}
                          </View>
                          {/* An on-track subject comes back with an empty headline; an
                            empty <Text> still takes a line + margin, which read as a
                            stray gap above "Open subject". Render it only when set. */}
                          {headline ? <Text style={styles.focusHeadline}>{headline}</Text> : null}
                          {/* Web parity: open the subject's course page (BUG_008). */}
                          <Touchable
                            accessibilityLabel="Open subject"
                            onPress={() => openSubject(selSubject)}
                            // Without a headline the title sits right on the button —
                            // restore a little breathing room.
                            style={[styles.openSubjectBtn, headline ? null : { marginTop: 8 }]}
                          >
                            <Icon.book size={13} color={C.orange.ink} />
                            <Text style={styles.openSubjectText}>Open subject</Text>
                            <Icon.arrowRight size={12} color={C.orange.ink} />
                          </Touchable>
                          {/* Web parity: pick your own topics for this subject — the same
                            picker sheet as "Start a catch-up", opened on the topic step. */}
                          <Touchable
                            accessibilityLabel="Choose topics to practice"
                            onPress={() => openPickerForSubject(selSubject.csm, name)}
                            style={styles.openSubjectBtn}
                          >
                            <Icon.plus size={13} color={C.orange.ink} />
                            <Text style={styles.openSubjectText}>Choose topics to practice</Text>
                          </Touchable>
                          {!onTrack ? (
                            /* Web-app action: one track over every focus area (action_all).
                             Resume-aware — label arrives as "Resume catch-up" when a live
                             track already covers these topics. */
                            <PrimaryButton
                              label={data.action_all?.label ?? 'Start practice on all focus areas'}
                              leftIcon="zap"
                              tone={C.orange}
                              onPress={() =>
                                startFromAction(data.action_all, {
                                  csm: selSubject.csm,
                                  topics: data.focus_areas.map((f) => f.topic),
                                })
                              }
                              height={34}
                              fontSize={12}
                              style={{
                                alignSelf: 'flex-start',
                                marginTop: 12,
                                paddingHorizontal: 13,
                              }}
                            />
                          ) : null}
                        </View>

                        {/* Focus areas — its own tile (#5); empty state matches the web. */}
                        <View style={styles.focusCard}>
                          <View style={styles.focusLabelRow}>
                            <Text style={styles.focusLabel}>Focus areas</Text>
                            <Text style={styles.sectionCount}>{data.focus_areas.length}</Text>
                          </View>
                          {data.focus_areas.length === 0 ? (
                            <Text style={styles.sectionEmpty}>Nothing here right now.</Text>
                          ) : (
                            <View style={{ gap: 9 }}>
                              {data.focus_areas.map((f, fi) => {
                                const mastery = f.evidence?.mastery ?? 0;
                                return (
                                  // topic.code can repeat → combine with index for a unique key.
                                  <View key={`${f.topic.code}-${fi}`} style={styles.focusItem}>
                                    <View style={styles.focusItemHead}>
                                      <View style={{ flex: 1, minWidth: 0 }}>
                                        <Text style={styles.focusTopic}>{f.topic.name}</Text>
                                        {f.unit ? (
                                          <Text style={styles.focusUnit}>{f.unit}</Text>
                                        ) : null}
                                      </View>
                                      {/* Mastery pill — shown only when > 0% (QA), always
                                          red. The reason chip (Declining / Very weak) was
                                          removed per QA. */}
                                      {mastery > 0 ? (
                                        <Text
                                          style={[
                                            styles.masteryPill,
                                            { color: ST.danger, backgroundColor: ST.dangerSoft },
                                          ]}
                                        >
                                          {mastery}% MASTERY
                                        </Text>
                                      ) : null}
                                    </View>
                                    <Text style={styles.signalText}>{f.headline}</Text>
                                    <PrimaryButton
                                      // "Resume catch-up" when the server flagged a live
                                      // track for this topic, else "Start a catch-up".
                                      label={f.action?.label ?? 'Start a catch-up'}
                                      leftIcon={resumeTrackId(f.action) != null ? 'play' : 'zap'}
                                      tone={C.orange}
                                      onPress={() => startFromFocus(selSubject.csm, f)}
                                      height={32}
                                      fontSize={12}
                                      style={{
                                        alignSelf: 'flex-start',
                                        marginTop: 10,
                                        paddingHorizontal: 13,
                                      }}
                                    />
                                  </View>
                                );
                              })}
                            </View>
                          )}
                        </View>

                        {/* Strengths & Opportunities — each its own tile (#5). */}
                        <View style={styles.focusCard}>
                          <HighlightSection
                            label="Strengths"
                            color={ST.success}
                            items={data.strengths}
                          />
                        </View>
                        <View style={styles.focusCard}>
                          <HighlightSection
                            label="Opportunities"
                            color={C.teal.ink}
                            items={data.opportunities}
                          />
                        </View>
                        {/* No "Watch outs" section — the backend has deferred that signal
                            (`watch_outs` is always []) and the web app doesn't render it. */}
                      </View>
                    );
                  })()
                )}
              </>
            )}
          </>
        </ScrollView>

        <ScrollView
          ref={tracksScrollRef}
          style={[styles.tabScroll, sub !== 'tracks' && styles.hiddenTab]}
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
        >
          <>
            <PrimaryButton
              label="Start a catch-up"
              leftIcon="plus"
              tone={C.orange}
              onPress={openPicker}
              style={{ width: '100%' }}
            />
            {tracksQ.isPending ? (
              <View style={styles.tabLoading}>
                <Loader label="Loading your tracks…" />
              </View>
            ) : tracksQ.error ? (
              <ErrorState error={tracksQ.error} onRetry={() => void tracksQ.refetch()} />
            ) : activeTracks.length === 0 && completedTracks.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Text style={styles.emptyText}>
                  No catch-up tracks yet. Tap “Start a catch-up” to build one.
                </Text>
              </View>
            ) : (
              <>
                {activeTracks.length > 0 ? (
                  <View>
                    <Text style={styles.suggestLabel}>Active</Text>
                    <View style={{ gap: 10 }}>
                      {activeTracks.map((t) => (
                        <TrackCard
                          key={t.id}
                          track={t}
                          onPress={() => openTrack(t.id, t.expired)}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}
                {completedTracks.length > 0 ? (
                  <View>
                    <Text style={styles.suggestLabel}>Completed</Text>
                    <View style={{ gap: 10 }}>
                      {completedTracks.map((t) => (
                        <TrackCard
                          key={t.id}
                          track={t}
                          onPress={() => openTrack(t.id, t.expired)}
                        />
                      ))}
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </>
        </ScrollView>
      </View>

      {/* ── Start-a-new-track picker sheet ── */}
      <Modal
        visible={picker}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setPicker(false)}
      >
        <View style={styles.sheetOverlay}>
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setPicker(false)}
            style={StyleSheet.absoluteFill}
          >
            <View />
          </Touchable>
          <View style={styles.sheet}>
            <View style={styles.sheetHead}>
              {pStep === 'topics' ? (
                <Touchable
                  accessibilityLabel="Back"
                  onPress={() => setPStep('subject')}
                  style={styles.sheetHeadBtn}
                >
                  <Icon.chevronLeft size={15} color={T.muted} />
                </Touchable>
              ) : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.sheetTitle}>
                  {pStep === 'subject' ? 'Start a catch-up' : 'Choose topics'}
                </Text>
                <Text style={styles.sheetSub}>
                  {pStep === 'subject'
                    ? 'Pick a subject to catch up on.'
                    : pSubject?.name
                      ? `${pSubject.name} · we'll auto-build a short track.`
                      : "We'll auto-build a short track for what you pick."}
                </Text>
              </View>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setPicker(false)}
                style={styles.sheetHeadBtn}
              >
                <Icon.x size={14} color={T.muted} />
              </Touchable>
            </View>

            <ScrollView
              style={{ flexShrink: 1 }}
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingTop: 14,
                paddingBottom: 16 + insets.bottom,
              }}
              showsVerticalScrollIndicator={false}
            >
              {pStep === 'subject' ? (
                pickerSubjectsQ.isPending ? (
                  <View style={styles.sheetLoading}>
                    <Loader label="Loading subjects…" />
                  </View>
                ) : pickerSubjectsQ.error ? (
                  <ErrorState
                    error={pickerSubjectsQ.error}
                    onRetry={() => void pickerSubjectsQ.refetch()}
                  />
                ) : pickerSubjects.length === 0 ? (
                  <Text style={styles.sheetEmpty}>No subjects found.</Text>
                ) : (
                  <View style={{ gap: 9 }}>
                    {pickerSubjects.map((s, si) => {
                      // Web parity: "N weak topics observed" / "on track". weakCount is
                      // null only on the /getCourses fallback — then stay generic.
                      const subtitle =
                        s.weakCount == null
                          ? 'Pick topics to catch up on'
                          : s.weakCount > 0
                            ? `${s.weakCount} weak ${s.weakCount === 1 ? 'topic' : 'topics'} observed`
                            : 'On track';
                      const weak = s.weakCount != null && s.weakCount > 0;
                      return (
                        <Touchable
                          // csm can repeat across sections → combine with index for a key.
                          key={`${s.csm}-${si}`}
                          accessibilityLabel={s.name}
                          onPress={() => chooseSubject(s)}
                          style={styles.subjectRow}
                        >
                          <View style={styles.subjectBadge}>
                            <Text style={styles.subjectBadgeText}>
                              {s.name.trim().slice(0, 2).toUpperCase()}
                            </Text>
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.subjectName}>{s.name}</Text>
                            <Text
                              style={[
                                styles.subjectSub,
                                weak ? { color: ST.warning } : null,
                                s.weakCount === 0 ? { color: ST.success } : null,
                              ]}
                            >
                              {subtitle}
                            </Text>
                          </View>
                          <Icon.chevronRight size={16} color={T.muted} />
                        </Touchable>
                      );
                    })}
                  </View>
                )
              ) : (
                // ── Topic step: Weak-topics vs All-topics tabs (BUG_003/004) ──
                <>
                  {/* Topics carried in from an insight card that AREN'T in the active
                      tab's list — shown here, pre-checked, so nothing silently drops. */}
                  {seedOnly.length > 0 ? (
                    <View style={{ marginBottom: 14 }}>
                      <Text style={styles.topicsLabel}>From your insight</Text>
                      <View style={{ gap: 8 }}>
                        {seedOnly.map((t) => topicRow(t.code, t.name, null, weakCodes.has(t.code)))}
                      </View>
                    </View>
                  ) : null}

                  <View style={styles.modeToggle}>
                    {(['weak', 'all'] as const).map((m) => {
                      const on = pMode === m;
                      return (
                        <Touchable
                          key={m}
                          accessibilityLabel={m === 'weak' ? 'Weak topics' : 'All topics'}
                          onPress={() => changeMode(m)}
                          style={[styles.modeTab, on ? styles.modeTabOn : null]}
                        >
                          <Text style={[styles.modeTabText, on ? styles.modeTabTextOn : null]}>
                            {m === 'weak' ? 'Weak topics' : 'All topics'}
                          </Text>
                        </Touchable>
                      );
                    })}
                  </View>

                  {pMode === 'weak' ? (
                    weakQ.isPending ? (
                      <View style={styles.sheetLoading}>
                        <Loader label="Finding weak topics…" />
                      </View>
                    ) : weakQ.error ? (
                      <ErrorState error={weakQ.error} onRetry={() => void weakQ.refetch()} />
                    ) : weakTopics.length === 0 ? (
                      <Text style={styles.sheetEmpty}>
                        {
                          "No weak topics observed — you're on track. Switch to All topics to practice anything."
                        }
                      </Text>
                    ) : (
                      <>
                        <Text style={styles.topicsLabel}>Topics to practice</Text>
                        <View style={{ gap: 8 }}>
                          {/* Topic name only — the tab is already "Weak topics", so the
                              per-row mastery reads as noise (and is often 0%). */}
                          {weakTopics.map((t) => topicRow(t.code, t.name, null))}
                        </View>
                      </>
                    )
                  ) : allQ.isPending ? (
                    <View style={styles.sheetLoading}>
                      <Loader label="Loading topics…" />
                    </View>
                  ) : allQ.error ? (
                    <ErrorState error={allQ.error} onRetry={() => void allQ.refetch()} />
                  ) : allTopicsCount === 0 ? (
                    <Text style={styles.sheetEmpty}>No topics mapped for this subject yet.</Text>
                  ) : (
                    allUnits.map((u) => {
                      const topics = (u.syllabus_groups ?? []).flatMap((g) => g.topics ?? []);
                      if (topics.length === 0) return null;
                      return (
                        <View key={u.unit_id}>
                          <Text style={styles.unitLabel}>{u.unit_name}</Text>
                          <View style={{ gap: 8, marginBottom: 12 }}>
                            {topics.map((t) =>
                              topicRow(
                                t.topic_code,
                                t.topic_name,
                                null,
                                weakCodes.has(t.topic_code),
                              ),
                            )}
                          </View>
                        </View>
                      );
                    })
                  )}
                </>
              )}
            </ScrollView>

            {/* CTA pinned to the sheet bottom (QA: keep it fixed, not scrolling
                away when there are many topics). Shown for whichever tab has a list. */}
            {pStep === 'topics' && topicsReady ? (
              <View style={[styles.sheetFooter, { paddingBottom: 14 + insets.bottom }]}>
                <PrimaryButton
                  label={
                    pSel.length > 0 ? `Build & start track (${pSel.length})` : 'Build & start track'
                  }
                  leftIcon="zap"
                  tone={C.orange}
                  onPress={startFromPicker}
                  disabled={pSel.length === 0}
                  style={{ width: '100%' }}
                />
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  segWrap: { paddingHorizontal: 16, paddingTop: 11, paddingBottom: 6 },
  body: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 30, gap: 18 },
  tabScroll: { flex: 1 },
  // Hidden (inactive) tab — kept mounted so its scroll position and rendered cards
  // survive; toggling display is instant, unlike a remount.
  hiddenTab: { display: 'none' },
  intro: { fontSize: 12.5, color: T.muted, lineHeight: 19 },

  // Course insights — selector chips + pick-a-subject empty state (web-app UI)
  chipRow: { flexDirection: 'row', gap: 8, paddingRight: 4 },
  courseChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 34,
    // No maxWidth: the chip sizes to its subject name so nothing truncates — the
    // row scrolls horizontally, so a long name just makes the strip longer.
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: ST.warning },
  chipText: { fontSize: 12.5, color: T.ink, fontFamily: FONTS.sansMedium },
  pickCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 34,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  pickIconBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: C.orange.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  pickTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink, letterSpacing: -0.2 },
  pickBody: {
    fontSize: 12.5,
    color: T.muted,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 7,
    maxWidth: 300,
  },
  // Course-insights sections stack as separate bordered tiles (#5) with an even gap.
  insightsWrap: { gap: 12 },
  focusCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  focusHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  focusCode: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: C.orange.ink },
  focusCourse: { flex: 1, fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  attnBadge: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    color: ST.warning,
    backgroundColor: ST.warningSoft,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  focusHeadline: { fontSize: 12.5, color: T.muted, lineHeight: 18, marginBottom: 11 },
  openSubjectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 9,
    paddingVertical: 7,
    paddingHorizontal: 11,
    marginBottom: 12,
  },
  openSubjectText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: C.orange.ink },
  focusLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  focusItem: {
    backgroundColor: T.surfaceAlt,
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  focusItemHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  focusTopic: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  focusUnit: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 1 },
  masteryPill: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  focusLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionCount: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.mutedSoft, marginBottom: 7 },
  sectionEmpty: { fontSize: 12, color: T.mutedSoft, marginBottom: 3 },
  reasonChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    // An unknown reason is rendered verbatim, so cap the chip at the card width and
    // let the label wrap inside it rather than run past the border.
    maxWidth: '100%',
    marginTop: 8,
    backgroundColor: `${ST.warning}14`,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  reasonText: { flexShrink: 1, fontSize: 10.5, color: ST.warning },
  signalText: { fontSize: 11, color: T.muted, fontFamily: FONTS.mono, marginTop: 6 },
  // Each section is now its own card (#5), so no top-border separator here.
  strengthsWrap: {},
  strengthsHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  strengthsLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: ST.success,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  // flex-start (not center): the label now wraps freely, so the tick must stay on
  // the first line rather than float to the middle of a multi-line row.
  strengthRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 4 },
  strengthText: { flex: 1, fontSize: 12, lineHeight: 17, color: T.muted },
  moreText: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 3 },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  noteText: { flex: 1, fontSize: 12, color: T.muted },

  // Catch-up tracks
  suggestLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 11,
    // No marginTop: the scroll body's `gap` already spaces this header from the
    // button above (and from the previous section) — having both doubled it.
  },
  tabLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyWrap: { paddingVertical: 40, paddingHorizontal: 16, alignItems: 'center' },
  emptyText: { fontSize: 13, color: T.muted, textAlign: 'center', lineHeight: 20 },

  // My-tracks card (GET /getTracks)
  trackCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  // Header: a wrapping tile group on the left (source/shape/status/urgent/subject) and
  // a fixed trailing slot on the right (due date / lift). alignItems flex-start keeps
  // the trailing slot pinned to the FIRST line as the tiles wrap below it.
  trackTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 7,
  },
  trackTiles: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  trackTrailing: { flexShrink: 0, alignItems: 'flex-end', paddingTop: 2 },
  // A pill tile with a tinted background (status / urgency) — bg + color set inline.
  trackTile: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  trackShape: {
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
  trackSource: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
    overflow: 'hidden',
  },
  liftChip: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ST.successSoft,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  liftText: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    color: ST.success,
  },
  // Due date / "Past due" — pinned top-right, red mono (matches the web card).
  trackDue: { fontSize: 11, fontFamily: FONTS.monoBold, color: ST.danger },
  // Subject name (e.g. 'Java Programming') — muted; wraps within the tile group.
  trackSubject: { fontSize: 11, fontFamily: FONTS.sans, color: T.muted, flexShrink: 1 },
  trackTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 19 },
  trackTopicRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  trackTopicChip: {
    maxWidth: '100%',
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 5,
    overflow: 'hidden',
  },
  trackTopicMore: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  trackSteps: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 6 },

  // Picker sheet
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.4)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '80%',
    backgroundColor: T.surface,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  sheetHeadBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: { fontSize: 16, fontFamily: FONTS.serif, color: T.ink },
  sheetSub: { fontSize: 12, color: T.muted, marginTop: 2 },
  sheetFooter: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  subjectBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: C.orange.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectBadgeText: { fontFamily: FONTS.monoBold, fontSize: 11, color: C.orange.ink },
  subjectName: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  subjectSub: { fontSize: 11, color: T.muted, marginTop: 1 },
  topicsLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  // Weak / All-topics segmented toggle inside the picker (BUG_003/004)
  modeToggle: {
    flexDirection: 'row',
    gap: 4,
    padding: 3,
    borderRadius: 10,
    backgroundColor: T.surfaceAlt,
    marginBottom: 14,
  },
  modeTab: {
    flex: 1,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabOn: { backgroundColor: T.surface },
  modeTabText: { fontSize: 12.5, fontFamily: FONTS.sansMedium, color: T.muted },
  modeTabTextOn: { color: C.orange.ink, fontFamily: FONTS.sansSemibold },
  unitLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
    marginTop: 2,
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  topicCheck: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicTextRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  topicText: { flexShrink: 1, fontSize: 13.5, color: T.ink },
  weakBadge: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.3,
    color: ST.danger,
    backgroundColor: ST.dangerSoft,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
    overflow: 'hidden',
  },
  topicSub: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  sheetLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  sheetEmpty: { fontSize: 13, color: T.muted, textAlign: 'center', paddingVertical: 30 },
});
