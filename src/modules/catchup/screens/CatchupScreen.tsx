// Catch-up tracks — landing screen with two tabs (Course insights / Catch-up
// tracks) and a "Start a new track" picker sheet. 1:1 with the prototype
// InsightsScreen (view≠log); data + flow match the web app:
//   tracks   → GET /getTracks (tap a card to resume via GET /getTrack)
//   picker   → GET /getCourses → GET /getWeakTopics?csm= → POST /buildTrack → runner
//   insights → GET /getCourseInsights?csm= per subject ("Start a catch-up" builds
//              a track from that focus area's action params)
import { useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { ErrorState, Loader, Touchable } from '@core/components';
import { storage } from '@core/storage';
import { hideLoader, showAlert, showLoader, showToast } from '@core/utils';

import { Bar, PageHeader, PrimaryButton, Segmented } from '../components';
import { Icon } from '../Icons';
import { catchupApi } from '../services/catchupApi';
import {
  catchupKeys,
  useAllTopics,
  useCourseInsights,
  useSubjects,
  useTracks,
  useWeakTopics,
} from '../hooks/useCatchup';
import type {
  BuildTrackBody,
  FocusArea,
  InsightHighlight,
  Subject,
  TopicRef,
  TrackSummary,
} from '../apiTypes';
import { C, FONTS, INSIGHT_KIND, ST, T, inkOn } from '../theme';
import type { CatchupStackParamList } from '../types';

type Nav = NativeStackNavigationProp<CatchupStackParamList>;
type Rt = RouteProp<CatchupStackParamList, 'CatchupHome'>;

/** Persisted so the Course-insights subject survives leaving/returning (QA BUG_007). */
const SEL_CSM_KEY = 'catchup.insights.selCsm';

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

/** Focus-area reason → chip label (the exact wording the web app shows). */
const REASON_LABEL: Record<string, string> = {
  deep_weak: 'Very weak',
  weak: 'Needs work',
  declining: 'Declining',
  higher_order: 'Higher-order',
  stale: 'Not practiced',
  cohort_gap: 'Behind peers',
};
const reasonLabel = (r: string): string => REASON_LABEL[r] ?? r.replace(/_/g, ' ');

// One "my tracks" card (GET /getTracks). Tapping resumes the runner (GET /getTrack).
const TrackCard = ({
  track,
  onPress,
}: {
  track: TrackSummary;
  onPress: () => void;
}): JSX.Element => {
  const done = track.status === 'completed';
  const topics = track.topics.map((t) => t.name).join(' · ');
  const flag = track.flag ? INSIGHT_KIND[track.flag] : undefined;
  return (
    <Touchable accessibilityLabel={track.title} onPress={onPress} style={styles.trackCard}>
      <View style={styles.trackTop}>
        <Text style={styles.trackShape}>{track.shape.replace(/-/g, ' ')}</Text>
        <Text
          style={[
            styles.trackSource,
            track.source === 'faculty'
              ? { color: C.teal.ink, backgroundColor: C.teal.soft }
              : { color: C.orange.ink, backgroundColor: C.orange.soft },
          ]}
        >
          {track.source === 'faculty' ? 'Faculty' : 'Self'}
        </Text>
        {flag && !done ? (
          <Text style={[styles.trackSource, { color: flag.color, backgroundColor: flag.soft }]}>
            {flag.label}
          </Text>
        ) : null}
        {done && track.lift != null ? (
          // QA: a declining outcome is a "drop", not a "lift".
          (() => {
            const declining = track.lift < 0;
            const chipColor = declining ? ST.danger : ST.success;
            return (
              <View
                style={[styles.liftChip, declining ? { backgroundColor: `${ST.danger}14` } : null]}
              >
                {declining ? (
                  <Icon.arrowDown size={10} color={chipColor} />
                ) : (
                  <Icon.trend size={10} color={chipColor} />
                )}
                <Text style={[styles.liftText, { color: chipColor }]}>
                  {track.lift > 0 ? '+' : ''}
                  {Math.round(track.lift)}% {declining ? 'drop' : 'lift'}
                </Text>
              </View>
            );
          })()
        ) : (
          <Text style={styles.trackPct}>{track.pct}%</Text>
        )}
      </View>
      <Text style={styles.trackTitle}>{track.title}</Text>
      {topics ? <Text style={styles.trackTopics}>{topics}</Text> : null}
      <View style={{ marginTop: 10 }}>
        <Bar value={track.pct} color={done ? ST.success : C.orange.solid} height={6} />
        <Text style={styles.trackSteps}>
          {track.done}/{track.total} steps{done ? ' · completed' : ''}
        </Text>
      </View>
    </Touchable>
  );
};

// Strengths / Opportunities / Watch-outs list inside a course card. The web shows
// these as full columns; on mobile the prototype's compact check-rows are kept, with
// long lists capped and summarised (+N more).
const HighlightSection = ({
  label,
  color,
  icon,
  items,
}: {
  label: string;
  color: string;
  icon: 'check' | 'sparkles' | 'flag';
  items: InsightHighlight[];
}): JSX.Element | null => {
  if (items.length === 0) return null;
  const RowIcon = Icon[icon];
  const shown = items.slice(0, 6);
  return (
    <View style={styles.strengthsWrap}>
      <Text style={[styles.strengthsLabel, { color }]}>{label}</Text>
      {shown.map((h, hi) => (
        <View key={`${h.topic.code}-${hi}`} style={styles.strengthRow}>
          <RowIcon size={12} color={color} />
          <Text style={styles.strengthText} numberOfLines={2}>
            {h.topic.name} — {h.headline}
            {h.mastery != null ? ` · ${Math.round(h.mastery)}%` : ''}
          </Text>
        </View>
      ))}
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

  // start-a-new-track picker
  const [picker, setPicker] = useState(false);
  const [pStep, setPStep] = useState<'subject' | 'topics'>('subject');
  const [pSubject, setPSubject] = useState<Subject | null>(null);
  const [pSel, setPSel] = useState<string[]>([]); // selected topic codes
  // Weak-topics vs. All-topics tab in the topic step (web parity — BUG_003/004).
  const [pMode, setPMode] = useState<'weak' | 'all'>('weak');

  // My catch-up tracks (GET /getTracks) — only fetched while the Tracks tab is active.
  // SC-046 note: the runner's finalize path already invalidates this key (TrackRunnerScreen
  // finishStep/completeTrack), so returning to this tab refetches and the card progress updates.
  const tracksQ = useTracks(sub === 'tracks');
  const activeTracks = tracksQ.data?.active ?? [];
  const completedTracks = tracksQ.data?.completed ?? [];

  // Subjects (GET /getCourses) — feed both the picker and the insights tab.
  const subjectsQ = useSubjects(picker || sub === 'insights');
  const subjects = subjectsQ.data ?? [];
  const weakQ = useWeakTopics(pStep === 'topics' ? (pSubject?.csm ?? null) : null);
  const weakTopics = weakQ.data?.topics ?? [];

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
  // course's GET /getCourseInsights?csm=. The choice is restored from a nav param
  // (Logs jump) or from MMKV, so it survives leaving and returning (QA BUG_007).
  const [selCsm, setSelCsmState] = useState<number | null>(
    () => paramCsm ?? storage.getNumber(SEL_CSM_KEY) ?? null,
  );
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

  const openTrack = (trackId: number): void => navigation.navigate('TrackRunner', { trackId });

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
        showToast('Catch-up track started');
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

  // Build-a-track intent from a home Insight (dest 'improve'): buildTrack {csm, topics}
  // → seed cache → refresh getTracks → open the runner. Fires once per intent, then the
  // params are cleared so returning to this screen doesn't rebuild.
  const buildCsm = route.params?.buildCsm;
  const buildTopics = route.params?.buildTopics;
  const builtRef = useRef<number | null>(null);
  useEffect(() => {
    if (buildCsm == null || !buildTopics?.length) return;
    if (builtRef.current === buildCsm) return;
    builtRef.current = buildCsm;
    navigation.setParams({ buildCsm: undefined, buildTopics: undefined });
    buildAndStart({ csm: buildCsm, topics: buildTopics });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildCsm, buildTopics]);

  const openPicker = (): void => {
    setPStep('subject');
    setPSubject(null);
    setPSel([]);
    setPMode('weak');
    setPicker(true);
  };
  const chooseSubject = (s: Subject): void => {
    setPSubject(s);
    setPSel([]);
    setPMode('weak');
    setPStep('topics'); // triggers useWeakTopics(csm)
  };
  // Switching the Weak/All tab clears the selection (the two tabs list different topics).
  const changeMode = (m: 'weak' | 'all'): void => {
    if (m === pMode) return;
    setPMode(m);
    setPSel([]);
  };
  const toggleSel = (code: string): void =>
    setPSel((sm) => (sm.includes(code) ? sm.filter((x) => x !== code) : [...sm, code]));
  const startFromPicker = (): void => {
    if (!pSubject || pSel.length === 0) return;
    // Pass the topic trio back verbatim ({type, code, name}) — exactly what web sends.
    // Weak tab → the weak-topic list; All tab → the syllabus topic map (BUG_003/004).
    const topics: TopicRef[] =
      pMode === 'weak'
        ? weakTopics
            .filter((t) => pSel.includes(t.code))
            .map((t) => ({ type: t.type, code: t.code, name: t.name }))
        : pSel.map((code) => allTopicByCode.get(code)).filter((t): t is TopicRef => t != null);
    if (topics.length === 0) return;
    buildAndStart({ csm: pSubject.csm, topics });
  };
  const startFromFocus = (csm: number, f: FocusArea): void =>
    buildAndStart(f.action?.params ?? { csm, topics: [f.topic] });

  // One selectable topic checkbox row — shared by the Weak and All-topics tabs.
  const topicRow = (code: string, name: string, sub: string | null): JSX.Element => {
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
          <Text
            style={[styles.topicText, { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium }]}
          >
            {name}
          </Text>
          {sub ? <Text style={styles.topicSub}>{sub}</Text> : null}
        </View>
      </Touchable>
    );
  };

  // The active tab has a usable topic list (drives the pinned CTA visibility).
  const topicsReady =
    pMode === 'weak'
      ? !weakQ.isPending && !weakQ.error && weakTopics.length > 0
      : !allQ.isPending && !allQ.error && allTopicsCount > 0;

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
          visibility. This keeps each tab's scroll position independent (QA: scrolling
          one tab must not move the other) AND makes switching instant — remounting on
          every switch re-rendered every card and felt like a hang. */}
      <View style={{ flex: 1 }}>
        <ScrollView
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
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  {subjects.map((s, si) => {
                    const on = selCsm === s.csm;
                    return (
                      <Touchable
                        // csm can repeat across sections → combine with index for a unique key.
                        key={`${s.csm}-${si}`}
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
                    return (
                      <View style={styles.focusCard}>
                        <View style={styles.focusHead}>
                          {code ? <Text style={styles.focusCode}>{code}</Text> : null}
                          <Text style={styles.focusCourse}>{name}</Text>
                          {!onTrack ? <Text style={styles.attnBadge}>Attention</Text> : null}
                        </View>
                        <Text style={styles.focusHeadline}>{data.headline}</Text>
                        {/* Web parity: open the subject's course page (BUG_008). */}
                        <Touchable
                          accessibilityLabel="Open subject"
                          onPress={() => openSubject(selSubject)}
                          style={styles.openSubjectBtn}
                        >
                          <Icon.book size={13} color={C.orange.ink} />
                          <Text style={styles.openSubjectText}>Open subject</Text>
                          <Icon.arrowRight size={12} color={C.orange.ink} />
                        </Touchable>
                        {onTrack ? (
                          <View style={styles.noteRow}>
                            <Icon.check size={14} color={ST.success} />
                            <Text style={styles.noteText}>
                              {'Nothing here right now — keep going.'}
                            </Text>
                          </View>
                        ) : (
                          <>
                            {/* Web-app action: one track over every focus area (action_all). */}
                            <PrimaryButton
                              label={data.action_all?.label ?? 'Start practice on all focus areas'}
                              leftIcon="zap"
                              tone={C.orange}
                              onPress={() =>
                                buildAndStart(
                                  data.action_all?.params ?? {
                                    csm: selSubject.csm,
                                    topics: data.focus_areas.map((f) => f.topic),
                                  },
                                )
                              }
                              height={34}
                              fontSize={12}
                              style={{
                                alignSelf: 'flex-start',
                                marginBottom: 12,
                                paddingHorizontal: 13,
                              }}
                            />
                            <Text style={styles.focusLabel}>Focus areas</Text>
                            <View style={{ gap: 9 }}>
                              {data.focus_areas.map((f, fi) => {
                                const sev = Math.round(f.evidence?.mastery ?? 0);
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
                                      <Text
                                        style={[
                                          styles.focusSev,
                                          { color: sev < 50 ? ST.danger : ST.warning },
                                        ]}
                                      >
                                        {sev}%
                                      </Text>
                                    </View>
                                    <View style={styles.reasonChip}>
                                      <Icon.trend size={10} color={ST.warning} />
                                      <Text style={styles.reasonText}>{reasonLabel(f.reason)}</Text>
                                    </View>
                                    <Text style={styles.signalText}>{f.headline}</Text>
                                    <PrimaryButton
                                      label="Start a catch-up"
                                      leftIcon="zap"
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
                          </>
                        )}
                        <HighlightSection
                          label="Strengths"
                          color={ST.success}
                          icon="check"
                          items={data.strengths}
                        />
                        <HighlightSection
                          label="Opportunities"
                          color={C.teal.ink}
                          icon="sparkles"
                          items={data.opportunities}
                        />
                        <HighlightSection
                          label="Watch outs"
                          color={ST.warning}
                          icon="flag"
                          items={data.watch_outs}
                        />
                      </View>
                    );
                  })()
                )}
              </>
            )}
          </>
        </ScrollView>

        <ScrollView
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
                    <Text style={styles.suggestLabel}>In progress</Text>
                    <View style={{ gap: 10 }}>
                      {activeTracks.map((t) => (
                        <TrackCard key={t.id} track={t} onPress={() => openTrack(t.id)} />
                      ))}
                    </View>
                  </View>
                ) : null}
                {completedTracks.length > 0 ? (
                  <View>
                    <Text style={styles.suggestLabel}>Completed</Text>
                    <View style={{ gap: 10 }}>
                      {completedTracks.map((t) => (
                        <TrackCard key={t.id} track={t} onPress={() => openTrack(t.id)} />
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
                    : `${pSubject?.name} · we'll auto-build a short track.`}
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
                subjectsQ.isPending ? (
                  <View style={styles.sheetLoading}>
                    <Loader label="Loading subjects…" />
                  </View>
                ) : subjectsQ.error ? (
                  <ErrorState error={subjectsQ.error} onRetry={() => void subjectsQ.refetch()} />
                ) : subjects.length === 0 ? (
                  <Text style={styles.sheetEmpty}>No subjects found.</Text>
                ) : (
                  <View style={{ gap: 9 }}>
                    {subjects.map((s) => (
                      <Touchable
                        key={s.csm}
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
                          <Text style={styles.subjectSub}>
                            {s.semesterId != null
                              ? `Semester ${s.semesterId} · pick topics to catch up on`
                              : 'Pick topics to catch up on'}
                          </Text>
                        </View>
                        <Icon.chevronRight size={16} color={T.muted} />
                      </Touchable>
                    ))}
                  </View>
                )
              ) : (
                // ── Topic step: Weak-topics vs All-topics tabs (BUG_003/004) ──
                <>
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
                          {weakTopics.map((t) =>
                            topicRow(t.code, t.name, `${Math.round(t.mastery)}% mastery`),
                          )}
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
                            {topics.map((t) => topicRow(t.topic_code, t.topic_name, null))}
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
    maxWidth: 260,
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
  focusSev: { fontSize: 13, fontFamily: FONTS.monoBold },
  reasonChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    marginTop: 8,
    backgroundColor: `${ST.warning}14`,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  reasonText: { fontSize: 10.5, color: ST.warning },
  signalText: { fontSize: 11, color: T.muted, fontFamily: FONTS.mono, marginTop: 6 },
  strengthsWrap: { marginTop: 11, paddingTop: 11, borderTopWidth: 1, borderTopColor: T.lineSoft },
  strengthsLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: ST.success,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  strengthRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 3 },
  strengthText: { flex: 1, fontSize: 12, color: T.muted },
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
    marginTop: 18,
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
  trackTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 7 },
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
  trackPct: { marginLeft: 'auto', fontSize: 12, fontFamily: FONTS.monoBold, color: C.orange.ink },
  trackTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 19 },
  trackTopics: { fontSize: 12, color: T.muted, lineHeight: 17, marginTop: 3 },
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
  topicText: { fontSize: 13.5, color: T.ink },
  topicSub: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  sheetLoading: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  sheetEmpty: { fontSize: 13, color: T.muted, textAlign: 'center', paddingVertical: 30 },
});
