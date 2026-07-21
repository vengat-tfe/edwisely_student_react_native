// Catch-up tracks — landing screen with two tabs (Course insights / Catch-up
// tracks) and a "Start a new track" picker sheet. 1:1 with the prototype
// InsightsScreen (view≠log); data + flow match the web app:
//   tracks   → GET /getTracks (tap a card to resume via GET /getTrack)
//   picker   → GET /getCourses → GET /getWeakTopics?csm= → POST /buildTrack → runner
//   insights → GET /getCourseInsights?csm= per subject ("Start a catch-up" builds
//              a track from that focus area's action params)
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isOfflineError } from '@core/api';
import { ErrorState, Loader, Touchable } from '@core/components';
import { hideLoader, showAlert, showLoader, showToast } from '@core/utils';

import { Bar, PageHeader, PrimaryButton, Segmented } from '../components';
import { Icon } from '../Icons';
import { catchupApi } from '../services/catchupApi';
import {
  catchupKeys,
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
  TrackSummary,
} from '../apiTypes';
import { C, FONTS, INSIGHT_KIND, ST, T, inkOn } from '../theme';
import type { CatchupStackParamList } from '../types';

type Nav = NativeStackNavigationProp<CatchupStackParamList>;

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
      {shown.map((h) => (
        <View key={h.topic.code} style={styles.strengthRow}>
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
  const qc = useQueryClient();
  const [sub, setSub] = useState<'insights' | 'tracks'>('tracks');

  // start-a-new-track picker
  const [picker, setPicker] = useState(false);
  const [pStep, setPStep] = useState<'subject' | 'topics'>('subject');
  const [pSubject, setPSubject] = useState<Subject | null>(null);
  const [pSel, setPSel] = useState<string[]>([]); // selected weak-topic codes

  // My catch-up tracks (GET /getTracks) — only fetched while the Tracks tab is active.
  const tracksQ = useTracks(sub === 'tracks');
  const activeTracks = tracksQ.data?.active ?? [];
  const completedTracks = tracksQ.data?.completed ?? [];

  // Subjects (GET /getCourses) — feed both the picker and the insights tab.
  const subjectsQ = useSubjects(picker || sub === 'insights');
  const subjects = subjectsQ.data ?? [];
  const weakQ = useWeakTopics(pStep === 'topics' ? (pSubject?.csm ?? null) : null);
  const weakTopics = weakQ.data?.topics ?? [];

  // Course insights — like the web app: pick a course chip first, then fetch that
  // course's GET /getCourseInsights?csm=. Nothing is fetched until a chip is chosen.
  const [selCsm, setSelCsm] = useState<number | null>(null);
  const selSubject = subjects.find((s) => s.csm === selCsm) ?? null;
  const insightsQ = useCourseInsights(selCsm, sub === 'insights');

  const openTrack = (trackId: number): void => navigation.navigate('TrackRunner', { trackId });

  /** POST /buildTrack → seed the runner cache → open the runner (web-app flow). */
  const buildAndStart = (body: BuildTrackBody): void => {
    showLoader('Building your track…');
    catchupApi
      .buildTrack(body)
      .then((runner) => {
        qc.setQueryData(catchupKeys.track(runner.id), runner);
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

  const openPicker = (): void => {
    setPStep('subject');
    setPSubject(null);
    setPSel([]);
    setPicker(true);
  };
  const chooseSubject = (s: Subject): void => {
    setPSubject(s);
    setPSel([]);
    setPStep('topics'); // triggers useWeakTopics(csm)
  };
  const toggleSel = (code: string): void =>
    setPSel((sm) => (sm.includes(code) ? sm.filter((x) => x !== code) : [...sm, code]));
  const startFromPicker = (): void => {
    if (!pSubject || pSel.length === 0) return;
    // Pass the topic trio back verbatim ({type, code, name}) — exactly what web sends.
    const topics = weakTopics
      .filter((t) => pSel.includes(t.code))
      .map((t) => ({ type: t.type, code: t.code, name: t.name }));
    buildAndStart({ csm: pSubject.csm, topics });
  };
  const startFromFocus = (csm: number, f: FocusArea): void =>
    buildAndStart(f.action?.params ?? { csm, topics: [f.topic] });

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
                  {subjects.map((s) => {
                    const on = selCsm === s.csm;
                    return (
                      <Touchable
                        key={s.csm}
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
                              {data.focus_areas.map((f) => {
                                const sev = Math.round(f.evidence?.mastery ?? 0);
                                return (
                                  <View key={f.topic.code} style={styles.focusItem}>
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
                          <Text style={styles.subjectSub}>Pick topics to catch up on</Text>
                        </View>
                        <Icon.chevronRight size={16} color={T.muted} />
                      </Touchable>
                    ))}
                  </View>
                )
              ) : weakQ.isPending ? (
                <View style={styles.sheetLoading}>
                  <Loader label="Finding weak topics…" />
                </View>
              ) : weakQ.error ? (
                <ErrorState error={weakQ.error} onRetry={() => void weakQ.refetch()} />
              ) : weakTopics.length === 0 ? (
                <Text style={styles.sheetEmpty}>No weak topics flagged for this subject.</Text>
              ) : (
                <>
                  <Text style={styles.topicsLabel}>Topics to practice</Text>
                  <View style={{ gap: 8 }}>
                    {weakTopics.map((t) => {
                      const on = pSel.includes(t.code);
                      return (
                        <Touchable
                          key={t.code}
                          accessibilityLabel={t.name}
                          onPress={() => toggleSel(t.code)}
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
                              style={[
                                styles.topicText,
                                { fontFamily: on ? FONTS.sansSemibold : FONTS.sansMedium },
                              ]}
                            >
                              {t.name}
                            </Text>
                            <Text style={styles.topicSub}>{Math.round(t.mastery)}% mastery</Text>
                          </View>
                        </Touchable>
                      );
                    })}
                  </View>
                </>
              )}
            </ScrollView>

            {/* CTA pinned to the sheet bottom (QA: keep it fixed, not scrolling
                away when there are many weak topics). */}
            {pStep === 'topics' && !weakQ.isPending && !weakQ.error && weakTopics.length > 0 ? (
              <View style={[styles.sheetFooter, { paddingBottom: 14 + insets.bottom }]}>
                <PrimaryButton
                  label="Build & start track"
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
