// Catch-up tracks — landing screen with two tabs (Course insights / Catch-up
// tracks) and a "Start a new track" picker sheet. 1:1 with the prototype
// InsightsScreen (view≠log). Launches the TrackRunner for a chosen topic.
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, Loader, Touchable } from '@core/components';

import { Bar, PageHeader, PrimaryButton, Segmented } from '../components';
import { Icon } from '../Icons';
import { COURSE_FOCUS } from '../services/fakeData';
import { useSubjects, useTracks, useWeakTopics } from '../hooks/useCatchup';
import type { Subject, TrackSummary } from '../apiTypes';
import { C, FONTS, ST, T, inkOn } from '../theme';
import type { CatchupStackParamList } from '../types';

type Nav = NativeStackNavigationProp<CatchupStackParamList>;

// One "my tracks" card (GET /getTracks). Display-only for now — tap-to-resume lands
// with the runner rework (the runner must consume GET /getTrack's API steps first).
const TrackCard = ({ track }: { track: TrackSummary }): JSX.Element => {
  const done = track.status === 'completed';
  const topics = track.topics.map((t) => t.name).join(' · ');
  return (
    <View style={styles.trackCard}>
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
        {done && track.lift != null ? (
          <View style={styles.liftChip}>
            <Icon.trend size={10} color={ST.success} />
            <Text style={styles.liftText}>
              {track.lift > 0 ? '+' : ''}
              {Math.round(track.lift)}% lift
            </Text>
          </View>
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
    </View>
  );
};

export const CatchupScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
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

  // Picker data: subjects (Activity Wall facet) → weak topics (GET /getWeakTopics?csm=).
  const subjectsQ = useSubjects(picker);
  const weakQ = useWeakTopics(pStep === 'topics' ? (pSubject?.csm ?? null) : null);
  const weakTopics = weakQ.data?.topics ?? [];

  const startTrack = (topic: string, course?: string): void =>
    navigation.navigate('TrackRunner', { topic, course });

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
    if (!pSubject) return;
    const chosen = weakTopics.filter((t) => pSel.includes(t.code));
    const label =
      chosen.length === 1 ? chosen[0]!.name : `${chosen[0]?.name} +${chosen.length - 1} more`;
    setPicker(false);
    // TODO(next): POST /buildTrack({ csm: pSubject.csm, topics: chosen }) → GET /getTrack →
    // runner. The static runner is kept transitional until it consumes the API steps.
    startTrack(label, pSubject.name);
  };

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

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
      >
        {sub === 'insights' ? (
          <>
            <Text style={styles.intro}>
              {
                "A per-course read on where you're strong and what's slipping, drawn from your recent quizzes and practice."
              }
            </Text>
            {COURSE_FOCUS.map((c) => (
              <View key={c.code} style={styles.focusCard}>
                <View style={styles.focusHead}>
                  <Text style={styles.focusCode}>{c.code}</Text>
                  <Text style={styles.focusCourse}>{c.course}</Text>
                  <Text style={styles.attnBadge}>Attention</Text>
                </View>
                <Text style={styles.focusHeadline}>{c.headline}</Text>
                <Text style={styles.focusLabel}>Focus areas</Text>
                <View style={{ gap: 9 }}>
                  {c.focus.map((f, i) => (
                    <View key={i} style={styles.focusItem}>
                      <View style={styles.focusItemHead}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.focusTopic}>{f.topic}</Text>
                          <Text style={styles.focusUnit}>{f.unit}</Text>
                        </View>
                        <Text
                          style={[styles.focusSev, { color: f.sev < 50 ? ST.danger : ST.warning }]}
                        >
                          {f.sev}%
                        </Text>
                      </View>
                      <View style={styles.reasonChip}>
                        <Icon.trend size={10} color={ST.warning} />
                        <Text style={styles.reasonText}>{f.reason}</Text>
                      </View>
                      <Text style={styles.signalText}>{f.signal}</Text>
                      <PrimaryButton
                        label="Start a catch-up"
                        leftIcon="zap"
                        tone={C.orange}
                        onPress={() => startTrack(f.topic, c.course)}
                        height={32}
                        fontSize={12}
                        style={{ alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 13 }}
                      />
                    </View>
                  ))}
                </View>
                {c.strengths.length > 0 ? (
                  <View style={styles.strengthsWrap}>
                    <Text style={styles.strengthsLabel}>Strengths</Text>
                    {c.strengths.map((sgood, i) => (
                      <View key={i} style={styles.strengthRow}>
                        <Icon.check size={12} color={ST.success} />
                        <Text style={styles.strengthText}>{sgood}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}
            <View style={styles.noteRow}>
              <Icon.check size={14} color={ST.success} />
              <Text style={styles.noteText}>Your other courses are on track — keep going.</Text>
            </View>
          </>
        ) : (
          <>
            <PrimaryButton
              label="Start a new track"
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
                  No catch-up tracks yet. Tap “Start a new track” to build one.
                </Text>
              </View>
            ) : (
              <>
                {activeTracks.length > 0 ? (
                  <View>
                    <Text style={styles.suggestLabel}>In progress</Text>
                    <View style={{ gap: 10 }}>
                      {activeTracks.map((t) => (
                        <TrackCard key={t.id} track={t} />
                      ))}
                    </View>
                  </View>
                ) : null}
                {completedTracks.length > 0 ? (
                  <View>
                    <Text style={styles.suggestLabel}>Completed</Text>
                    <View style={{ gap: 10 }}>
                      {completedTracks.map((t) => (
                        <TrackCard key={t.id} track={t} />
                      ))}
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>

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
                  {pStep === 'subject' ? 'Start a new track' : 'Choose topics'}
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
                ) : (subjectsQ.data ?? []).length === 0 ? (
                  <Text style={styles.sheetEmpty}>No subjects found.</Text>
                ) : (
                  <View style={{ gap: 9 }}>
                    {(subjectsQ.data ?? []).map((s) => (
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
                  <PrimaryButton
                    label="Build & start track"
                    leftIcon="zap"
                    tone={C.orange}
                    onPress={startFromPicker}
                    disabled={pSel.length === 0}
                    style={{ width: '100%', marginTop: 16 }}
                  />
                </>
              )}
            </ScrollView>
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
  intro: { fontSize: 12.5, color: T.muted, lineHeight: 19 },

  // Course insights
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
  strengthText: { fontSize: 12, color: T.muted },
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
