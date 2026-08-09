// "New quiz" subject picker — prototype QuizzesScreen scope view. Subjects come
// from GET /getCourses; unit/topic counts from GET /getUnitsBasedOnCsmIds (subjects
// with no mapped topics are disabled, per the handoff); "taken" badge from
// GET /adaptive/getTestCount.
import { useCallback, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Loader, Touchable } from '@core/components';

import { PageHeader } from '../components';
import { Icon } from '../Icons';
import { practiceKeys, useCourses, useTestCount, useUnits } from '../hooks/usePracticeTests';
import { COURSE_TONES, FONTS, T, TONE } from '../theme';
import {
  MAX_QUESTIONS,
  type CsmUnits,
  type PracticeTestsStackParamList,
  type SyllabusItem,
  type SyllabusUnit,
} from '../types';

type Nav = NativeStackNavigationProp<PracticeTestsStackParamList>;

/** The unit's SYLLABUS entries — one pickable row each (the UI "topics"), labelled by
 *  `syllabus_name`, carrying their leaf topics. Groups with no topics are dropped (nothing
 *  to practise). This is what the picker lists instead of the raw leaf topic names. (Bug #1) */
export const unitSyllabi = (u: Pick<SyllabusUnit, 'unit_id' | 'syllabus_groups'>): SyllabusItem[] =>
  (u.syllabus_groups ?? [])
    .map((g, i) => ({
      key: `${u.unit_id}:${i}`,
      name: g.syllabus_name,
      topics: g.topics ?? [],
    }))
    .filter((s) => s.topics.length > 0);

const countsOf = (entry: CsmUnits | undefined): { units: number; topics: number } => {
  const units = entry?.units ?? [];
  // "topics" in the UI = the syllabus entries (web parity), not the raw leaf topics.
  return { units: units.length, topics: units.reduce((a, u) => a + unitSyllabi(u).length, 0) };
};

export const SubjectPickerScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const coursesQ = useCourses();
  const courses = useMemo(() => coursesQ.data ?? [], [coursesQ.data]);
  const csmIds = useMemo(() => courses.map((c) => c.csm), [courses]);
  const unitsQ = useUnits(csmIds);
  const testCountQ = useTestCount();

  // Land on the screen → refetch this screen's OWN data fresh (courses + units + test counts).
  // Scoped keys only — NOT practiceKeys.all — so it never refetches the feed's getQuizzes
  // (that belongs to the landing screen). Invalidate respects `enabled`, so disabled `units`
  // waits for `courses`.
  const queryClient = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: practiceKeys.courses() });
      void queryClient.invalidateQueries({ queryKey: practiceKeys.unitsRoot() });
      void queryClient.invalidateQueries({ queryKey: practiceKeys.testCount() });
    }, [queryClient]),
  );

  const unitsByCsm = useMemo(() => {
    const m = new Map<number, CsmUnits>();
    (unitsQ.data ?? []).forEach((e) => m.set(e.csm_id, e));
    return m;
  }, [unitsQ.data]);
  const takenByCsm = useMemo(() => {
    const m = new Map<number, number>();
    (testCountQ.data?.subject_wise ?? []).forEach((r) =>
      m.set(r.college_subject_mapping_id, r.total),
    );
    return m;
  }, [testCountQ.data]);

  // Loader stays up while either structural query is fetching (first load + focus-refetch),
  // and through the gap where courses have loaded but their units haven't yet — but NOT when
  // there are no subjects at all (empty/error), so it can't stick on the loader.
  const loading = coursesQ.isFetching || unitsQ.isFetching || (csmIds.length > 0 && !unitsQ.data);

  return (
    <View style={styles.screen}>
      <View style={{ height: insets.top, backgroundColor: T.surface }} />
      <PageHeader
        title="New quiz"
        subtitle="Choose a subject, then pick topics to practise"
        onBack={() => navigation.goBack()}
      />
      {loading ? (
        <Loader />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 28 + insets.bottom }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.tipBanner}>
            <Icon.bulb size={15} color={TONE.solid} style={{ flexShrink: 0, marginTop: 1 }} />
            <Text style={styles.tipText}>
              Adaptive practice test — maximum{' '}
              <Text style={styles.tipStrong}>{MAX_QUESTIONS} Q’s</Text>. No time limit.
            </Text>
          </View>
          {courses.length === 0 ? (
            <View style={styles.emptyBox}>
              <Icon.book size={20} color={T.mutedSoft} />
              <Text style={styles.emptyTitle}>No subjects found</Text>
              <Text style={styles.emptyBody}>Your enrolled subjects will appear here.</Text>
            </View>
          ) : (
            courses.map((s, i) => {
              const st = COURSE_TONES[i % COURSE_TONES.length]!;
              const initials = s.name
                .split(' ')
                .slice(0, 2)
                .map((w) => w[0] ?? '')
                .join('')
                .toUpperCase();
              const { units, topics } = countsOf(unitsByCsm.get(s.csm));
              const taken = takenByCsm.get(s.csm) ?? 0;
              const disabled = topics === 0;
              return (
                <Touchable
                  key={s.csm}
                  accessibilityLabel={s.name}
                  disabled={disabled}
                  onPress={() =>
                    navigation.navigate('TopicPicker', { csm: s.csm, subjectName: s.name })
                  }
                  style={[styles.subjectCard, disabled && { opacity: 0.55 }]}
                >
                  <View style={[styles.initialsBox, { backgroundColor: st.soft }]}>
                    <Text style={[styles.initialsText, { color: st.ink }]}>{initials}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.subjectName} numberOfLines={1}>
                      {s.name}
                    </Text>
                    <Text style={styles.subjectMeta} numberOfLines={1}>
                      {disabled
                        ? 'No topics mapped yet'
                        : `${units} unit${units !== 1 ? 's' : ''} · ${topics} topic${topics !== 1 ? 's' : ''}${taken > 0 ? ` · ${taken} taken` : ''}`}
                    </Text>
                  </View>
                  <Icon.chevronRight size={17} color={T.muted} />
                </Touchable>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  content: { paddingTop: 14, paddingHorizontal: 16, gap: 10 },
  tipBanner: {
    flexDirection: 'row',
    gap: 9,
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: `${TONE.solid}33`,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  tipText: { flex: 1, fontSize: 11.5, color: T.muted, lineHeight: 17 },
  tipStrong: { color: T.ink, fontFamily: FONTS.sansBold },
  subjectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  initialsBox: {
    width: 42,
    height: 42,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  initialsText: { fontFamily: FONTS.monoBold, fontSize: 13 },
  subjectName: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink },
  subjectMeta: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  emptyBox: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 14,
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink, marginTop: 9 },
  emptyBody: { fontSize: 12, color: T.muted, marginTop: 3 },
});
