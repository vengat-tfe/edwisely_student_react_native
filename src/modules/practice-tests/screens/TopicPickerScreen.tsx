// Topic picker for one subject — prototype CourseDetail: gradient header, topic
// search, unit accordions with tri-state select-all, selected tray, per-unit
// "Test whole unit", sticky start bar and the "Ready to start?" confirm sheet.
// Confirm → POST /adaptive/startTest → push TestRunner with the new practice_id.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';
import { ensureOnline, hideLoader, showLoader } from '@core/utils';

import { GradientPanel, PrimaryButton, SearchBox } from '../components';
import { StartConfirmSheet } from '../components/StartConfirmSheet';
import { Icon } from '../Icons';
import { practiceKeys, useCourses, useStartTest, useUnits } from '../hooks/usePracticeTests';
import { COURSE_TONES, FONTS, inkOn, ST, T, type Tone } from '../theme';
import {
  MAX_QUESTIONS,
  type PracticeTestsStackParamList,
  type SyllabusItem,
  type SyllabusUnit,
  type TopicObj,
} from '../types';
import { unitSyllabi } from './SubjectPickerScreen';

type Nav = NativeStackNavigationProp<PracticeTestsStackParamList>;
type Rt = RouteProp<PracticeTestsStackParamList, 'TopicPicker'>;

interface ConfirmState {
  /** Flattened leaf topics sent to the API. */
  topics: TopicObj[];
  label: string;
  /** Number of SYLLABUS entries chosen — the count shown to the user. */
  count: number;
}

export const TopicPickerScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Rt>();
  const insets = useSafeAreaInsets();
  const coursesQ = useCourses();
  const courses = useMemo(() => coursesQ.data ?? [], [coursesQ.data]);
  const csmIds = useMemo(() => courses.map((c) => c.csm), [courses]);
  const unitsQ = useUnits(csmIds);
  const startTest = useStartTest();

  // Land on the screen → refetch this screen's OWN data (courses + units) fresh. Scoped keys
  // only — NOT practiceKeys.all — so it never refetches the feed's getQuizzes (that belongs to
  // the landing screen).
  const queryClient = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: practiceKeys.courses() });
      void queryClient.invalidateQueries({ queryKey: practiceKeys.unitsRoot() });
    }, [queryClient]),
  );

  const tone: Tone = useMemo(() => {
    const i = courses.findIndex((c) => c.csm === params.csm);
    return COURSE_TONES[(i < 0 ? 0 : i) % COURSE_TONES.length]!;
  }, [courses, params.csm]);

  const units: SyllabusUnit[] = useMemo(
    () => (unitsQ.data ?? []).find((e) => e.csm_id === params.csm)?.units ?? [],
    [unitsQ.data, params.csm],
  );

  // Selection is at the SYLLABUS level (keyed by SyllabusItem.key) — the pickable "topics"
  // the student sees. The underlying leaf topics are flattened only when starting. (Bug #1)
  const [sel, setSel] = useState<Map<string, SyllabusItem>>(new Map());
  const [openUnits, setOpenUnits] = useState<boolean[] | null>(null);

  // Deep-link pre-select (from an ImproveLog Insight "Start practice"): once units load,
  // check every syllabus item whose name OR any leaf topic_code matches a passed code.
  // Runs ONCE (a later user deselect must stick), and only when codes were actually passed.
  const seeded = useRef(false);
  // After seeding, bring the pre-selected topic itself into view (not just its unit) so it
  // lands near the top, matching the deep-link design. `focusKey` marks the row to scroll to;
  // the row wraps in a measurable <View> whose onLayout runs the scroll once.
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const focusRowRef = useRef<View>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const focusScrolled = useRef(false);
  const scrollToFocusRow = (): void => {
    if (focusScrolled.current) return;
    const sv = scrollRef.current;
    const row = focusRowRef.current;
    const content = contentRef.current;
    // measureLayout needs the relative-to arg to be a REAL native component ref (a numeric
    // node handle throws "must be called with a ref to a native component"), so we measure
    // against the content wrapper View we hold a ref to.
    if (!sv || !row || !content) return;
    focusScrolled.current = true;
    row.measureLayout(
      content,
      (_x, y) => sv.scrollTo({ y: Math.max(0, y - 16), animated: true }),
      () => {
        focusScrolled.current = false;
      },
    );
  };
  useEffect(() => {
    const codes = params.preselectCodes;
    if (seeded.current || !codes?.length || units.length === 0) return;
    const want = new Set(codes.map((c) => c.toLowerCase()));
    const next = new Map<string, SyllabusItem>();
    let firstKey: string | null = null;
    // Per unit: does it contain a pre-selected topic? Auto-expand those so the seeded
    // selection is visible on arrival (units are collapsed by default otherwise).
    const expand = units.map((u) => {
      let hitUnit = false;
      unitSyllabi(u).forEach((s) => {
        const hit =
          want.has(s.name.toLowerCase()) ||
          s.topics.some(
            (t) => want.has(t.topic_code.toLowerCase()) || want.has(t.topic_name.toLowerCase()),
          );
        if (hit) {
          next.set(s.key, s);
          if (firstKey == null) firstKey = s.key;
          hitUnit = true;
        }
      });
      return hitUnit;
    });
    seeded.current = true;
    if (next.size > 0) {
      setSel(next);
      setOpenUnits(expand);
      // Mark the FIRST pre-selected topic row; it scrolls itself into view on layout.
      setFocusKey(firstKey);
    }
  }, [params.preselectCodes, units]);
  const [q, setQ] = useState('');
  const [trayOpen, setTrayOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  const opened = openUnits ?? units.map(() => false); // all units collapsed by default
  const ql = q.trim().toLowerCase();
  const shownOf = (u: SyllabusUnit): SyllabusItem[] => {
    const all = unitSyllabi(u);
    // Search matches the syllabus name OR any of its leaf topic names, so nothing becomes
    // unfindable just because the finer topic wording differs from the syllabus label.
    return ql
      ? all.filter(
          (s) =>
            s.name.toLowerCase().includes(ql) ||
            s.topics.some((t) => t.topic_name.toLowerCase().includes(ql)),
        )
      : all;
  };
  const totalMatches = ql ? units.reduce((a, u) => a + shownOf(u).length, 0) : null;
  const count = sel.size;
  const flatten = (items: SyllabusItem[]): TopicObj[] => items.flatMap((s) => s.topics);

  const toggleSyllabus = (s: SyllabusItem): void =>
    setSel((prev) => {
      const n = new Map(prev);
      if (n.has(s.key)) n.delete(s.key);
      else n.set(s.key, s);
      return n;
    });
  const setMany = (list: SyllabusItem[], val: boolean): void =>
    setSel((prev) => {
      const n = new Map(prev);
      list.forEach((s) => {
        if (val) n.set(s.key, s);
        else n.delete(s.key);
      });
      return n;
    });

  const start = (topics: TopicObj[], label: string): void => {
    if (topics.length === 0 || startTest.isPending) return;
    if (!ensureOnline()) return;
    setConfirm(null);
    showLoader('Starting test…');
    startTest
      .mutateAsync({ csm: params.csm, topics })
      .then((data) =>
        navigation.navigate('TestRunner', {
          practiceId: data.practice_id,
          csm: params.csm,
          subjectName: params.subjectName,
          scopeLabel: label,
          topics,
          totalQuestions: data.total_questions,
        }),
      )
      .catch(() => undefined) // mutation errors popup globally
      .finally(hideLoader);
  };

  const isOpen = (ui: number): boolean =>
    ql ? shownOf(units[ui]!).length > 0 : (opened[ui] ?? false);

  return (
    <View style={styles.screen}>
      <GradientPanel tone={tone} style={{ paddingTop: insets.top }}>
        <View style={styles.headInner}>
          <View style={styles.headRow}>
            <Touchable
              accessibilityLabel="Back"
              onPress={() => navigation.goBack()}
              style={styles.headBack}
            >
              <Icon.chevronLeft size={17} color="#FFFFFF" />
            </Touchable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headEyebrow}>ADAPTIVE PRACTICE</Text>
              <Text style={styles.headTitle} numberOfLines={1}>
                {params.subjectName}
              </Text>
            </View>
          </View>
          <Text style={styles.headBlurb}>
            Take an adaptive practice test — questions adjust to your level as you go.
          </Text>
        </View>
      </GradientPanel>

      <View style={styles.stickyBar}>
        <SearchBox value={q} onChange={setQ} placeholder="Search topics" tone={tone} large />
        {count > 0 ? (
          <View
            style={[styles.tray, { backgroundColor: tone.soft, borderColor: `${tone.solid}33` }]}
          >
            <Touchable
              accessibilityLabel="Selected topics"
              onPress={() => setTrayOpen((o) => !o)}
              style={styles.trayHead}
            >
              <View style={[styles.trayCount, { backgroundColor: tone.solid }]}>
                <Text style={[styles.trayCountText, { color: inkOn(tone.solid) }]}>{count}</Text>
              </View>
              <Text style={[styles.trayLabel, { color: tone.ink }]}>
                topic{count > 1 ? 's' : ''} selected
              </Text>
              <Touchable
                accessibilityLabel="Clear all"
                onPress={() => setSel(new Map())}
                style={{ paddingVertical: 2, paddingHorizontal: 4 }}
              >
                <Text style={[styles.trayClear, { color: tone.ink }]}>Clear all</Text>
              </Touchable>
              <Icon.chevronDown
                size={15}
                color={tone.solid}
                style={{ transform: [{ rotate: trayOpen ? '180deg' : '0deg' }], flexShrink: 0 }}
              />
            </Touchable>
            {trayOpen ? (
              // Bounded + internally scrollable: the tray sits in the NON-scrolling sticky bar, so
              // an unbounded chip list (100+ topics) grows past the screen and pushes the units
              // list out of reach with no way to scroll to it.
              <ScrollView
                style={styles.trayScroll}
                contentContainerStyle={styles.trayChips}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {[...sel.values()].map((s) => (
                  <View key={s.key} style={[styles.trayChip, { borderColor: `${tone.solid}55` }]}>
                    <Text style={styles.trayChipText} numberOfLines={1}>
                      {s.name}
                    </Text>
                    {/* Only the X deselects — the chip body is inert, so brushing the label
                        can't drop a topic. hitSlop keeps the 12px icon comfortably tappable. */}
                    <Touchable
                      accessibilityLabel={`Remove ${s.name}`}
                      onPress={() => toggleSyllabus(s)}
                      hitSlop={10}
                    >
                      <Icon.x size={12} color={tone.solid} />
                    </Touchable>
                  </View>
                ))}
              </ScrollView>
            ) : null}
          </View>
        ) : null}
      </View>

      {coursesQ.isFetching || unitsQ.isFetching || (csmIds.length > 0 && !unitsQ.data) ? (
        <Loader />
      ) : (
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View ref={contentRef} style={[styles.content, { paddingBottom: 120 + insets.bottom }]}>
            {!ql ? (
              <View style={styles.infoBanner}>
                <Icon.info size={15} color={tone.solid} style={{ flexShrink: 0, marginTop: 1 }} />
                <Text style={styles.infoText}>
                  Ends at <Text style={styles.infoStrong}>{MAX_QUESTIONS} questions</Text> — no time
                  limit. Pick a whole unit, search, or hand-pick topics.
                </Text>
              </View>
            ) : null}
            {ql && totalMatches === 0 ? (
              <View style={styles.noMatch}>
                <Icon.search size={20} color={T.mutedSoft} />
                <Text style={styles.noMatchText}>No topics match “{q.trim()}”</Text>
              </View>
            ) : null}
            {units.map((u, ui) => {
              const shown = shownOf(u);
              if (ql && shown.length === 0) return null;
              const all = unitSyllabi(u);
              const exp = isOpen(ui);
              const selInUnit = all.filter((s) => sel.has(s.key)).length;
              const allShownOn = shown.length > 0 && shown.every((s) => sel.has(s.key));
              const someOn = selInUnit > 0;
              const big = all.length >= 12;
              const emptyUnit = all.length === 0; // nothing to pick → the whole tile is inert
              return (
                <View
                  key={u.unit_id}
                  style={[styles.unitCard, { borderColor: someOn ? `${tone.solid}55` : T.line }]}
                >
                  <View style={styles.unitHead}>
                    <Touchable
                      accessibilityLabel="Select all in unit"
                      disabled={emptyUnit}
                      onPress={() => setMany(shown, !allShownOn)}
                      style={[
                        styles.unitCheck,
                        allShownOn
                          ? { backgroundColor: tone.solid }
                          : someOn
                            ? { backgroundColor: tone.soft }
                            : { borderWidth: 1.5, borderColor: T.line },
                        // Last in the array so it overrides the empty-state borderColor above.
                        emptyUnit && styles.unitCheckDisabled,
                      ]}
                    >
                      {allShownOn ? (
                        <Icon.check size={13} color={inkOn(tone.solid)} />
                      ) : someOn ? (
                        <View
                          style={{
                            width: 9,
                            height: 2,
                            borderRadius: 2,
                            backgroundColor: tone.solid,
                          }}
                        />
                      ) : null}
                    </Touchable>
                    <Touchable
                      accessibilityLabel={u.unit_name}
                      disabled={!!ql}
                      onPress={() => setOpenUnits(opened.map((v, i) => (i === ui ? !v : v)))}
                      style={styles.unitTitleWrap}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.unitTitle}>{u.unit_name}</Text>
                        <View style={styles.unitMetaRow}>
                          <Text style={styles.unitMeta}>
                            {ql ? `${shown.length} of ${all.length} match` : `${all.length} topics`}
                          </Text>
                          {big && !ql ? (
                            <View style={[styles.bigBadge, { backgroundColor: tone.soft }]}>
                              <Text style={[styles.bigBadgeText, { color: tone.ink }]}>
                                LARGE UNIT
                              </Text>
                            </View>
                          ) : null}
                          {selInUnit > 0 ? (
                            <View style={styles.selBadge}>
                              <Text style={styles.selBadgeText}>{selInUnit} selected</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                      {!ql ? (
                        <Icon.chevronDown
                          size={16}
                          color={T.muted}
                          style={{
                            transform: [{ rotate: exp ? '180deg' : '0deg' }],
                            flexShrink: 0,
                            marginTop: 2,
                          }}
                        />
                      ) : null}
                    </Touchable>
                  </View>
                  {exp ? (
                    <View style={styles.unitBody}>
                      {emptyUnit ? (
                        <Text style={styles.emptyUnitText}>No topics available in this unit.</Text>
                      ) : (
                        <>
                          <View style={{ gap: 7 }}>
                            {shown.map((s) => {
                              const on = sel.has(s.key);
                              const row = (
                                <Touchable
                                  accessibilityLabel={s.name}
                                  onPress={() => toggleSyllabus(s)}
                                  style={[
                                    styles.topicRow,
                                    {
                                      borderColor: on ? tone.solid : T.line,
                                      backgroundColor: on ? tone.soft : T.surface,
                                    },
                                  ]}
                                >
                                  <View
                                    style={[
                                      styles.topicCheck,
                                      on
                                        ? { backgroundColor: tone.solid }
                                        : { borderWidth: 1.5, borderColor: T.line },
                                    ]}
                                  >
                                    {on ? <Icon.check size={12} color={inkOn(tone.solid)} /> : null}
                                  </View>
                                  <Text style={styles.topicText}>{s.name}</Text>
                                </Touchable>
                              );
                              // The deep-link's first pre-selected row wraps in a measurable View
                              // that scrolls itself into focus once laid out (Touchable forwards
                              // neither ref nor onLayout, so the wrapper carries them).
                              return s.key === focusKey ? (
                                <View key={s.key} ref={focusRowRef} onLayout={scrollToFocusRow}>
                                  {row}
                                </View>
                              ) : (
                                <View key={s.key}>{row}</View>
                              );
                            })}
                          </View>
                        </>
                      )}
                      {!ql ? (
                        <PrimaryButton
                          label={`Test whole unit · ${all.length} topics`}
                          onPress={() =>
                            setConfirm({
                              topics: flatten(all),
                              label: u.unit_name.split(' · ')[0] ?? u.unit_name,
                              count: all.length,
                            })
                          }
                          disabled={emptyUnit}
                          tone={tone}
                          lead={Icon.play}
                          height={44}
                          fontSize={13.5}
                          style={{ marginTop: 11 }}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}

      <View style={[styles.bottomBar, { paddingBottom: 12 + insets.bottom }]}>
        <PrimaryButton
          label={
            count > 0
              ? `Start test · ${count} topic${count > 1 ? 's' : ''}`
              : 'Select topics to begin'
          }
          onPress={() =>
            setConfirm({
              topics: flatten([...sel.values()]),
              label: `${count} topic${count > 1 ? 's' : ''}`,
              count,
            })
          }
          disabled={count === 0}
          tone={tone}
          lead={Icon.target}
          height={48}
          fontSize={15}
        />
      </View>

      {confirm ? (
        <StartConfirmSheet
          mode="start"
          subjectName={params.subjectName}
          scopeLabel={confirm.label}
          topicCount={confirm.count}
          tone={tone}
          onCancel={() => setConfirm(null)}
          onStart={() => start(confirm.topics, confirm.label)}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  headInner: { paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  headBack: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headEyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    color: 'rgba(255,255,255,0.9)',
  },
  headTitle: { fontSize: 17, fontFamily: FONTS.serif, color: '#FFFFFF' },
  headBlurb: { fontSize: 12.5, color: 'rgba(255,255,255,0.95)', lineHeight: 19 },
  stickyBar: {
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    paddingTop: 11,
    paddingBottom: 10,
    paddingHorizontal: 16,
    gap: 9,
  },
  tray: { borderWidth: 1, borderRadius: 11, paddingVertical: 8, paddingHorizontal: 11 },
  trayHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trayCount: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  trayCountText: { fontSize: 11, fontFamily: FONTS.monoExtraBold },
  trayLabel: { flex: 1, textAlign: 'left', fontSize: 12.5, fontFamily: FONTS.sansBold },
  trayClear: { fontSize: 11.5, fontFamily: FONTS.sansSemibold },
  // Caps how tall the sticky bar can get when the tray is open, so the units list below always
  // stays on screen; the chips scroll inside this box instead.
  trayScroll: { maxHeight: 190, marginTop: 9 },
  trayChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  trayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    borderWidth: 1,
    backgroundColor: T.surface,
    borderRadius: 999,
    paddingVertical: 4,
    paddingLeft: 10,
    paddingRight: 8,
  },
  trayChipText: { fontSize: 11.5, color: T.ink, fontFamily: FONTS.sansMedium, maxWidth: 200 },
  content: { paddingTop: 14, paddingHorizontal: 16, gap: 12 },
  infoBanner: {
    flexDirection: 'row',
    gap: 9,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  infoText: { flex: 1, fontSize: 11.5, color: T.muted, lineHeight: 17 },
  infoStrong: { color: T.ink, fontFamily: FONTS.sansBold },
  noMatch: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 14,
    padding: 28,
    alignItems: 'center',
  },
  noMatchText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink, marginTop: 9 },
  unitCard: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 13, overflow: 'hidden' },
  unitHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  unitCheck: {
    width: 24,
    height: 24,
    marginTop: 1,
    borderRadius: 7,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Empty unit → the SAME outlined box, just faded. The enabled style sets no background, so
  // opacity dims only the border and the interior stays transparent (no colour fill).
  unitCheckDisabled: { opacity: 0.4 },
  unitTitleWrap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  unitTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 18 },
  unitMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  unitMeta: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  bigBadge: { paddingVertical: 1, paddingHorizontal: 6, borderRadius: 999 },
  bigBadgeText: { fontSize: 8.5, fontFamily: FONTS.monoBold, letterSpacing: 0.3 },
  selBadge: {
    backgroundColor: ST.successSoft,
    paddingVertical: 1,
    paddingHorizontal: 7,
    borderRadius: 999,
  },
  selBadgeText: { fontSize: 9, fontFamily: FONTS.monoBold, color: ST.success },
  unitBody: {
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    paddingTop: 9,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  emptyUnitText: {
    fontSize: 12.5,
    fontFamily: FONTS.sansMedium,
    color: T.muted,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    width: '100%',
  },
  topicCheck: {
    width: 20,
    height: 20,
    marginTop: 1,
    borderRadius: 6,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    color: T.ink,
    fontFamily: FONTS.sansMedium,
    lineHeight: 19,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
});
