// Courses list — 1:1 with the prototype's CoursesList. Header + course cards
// (gradient header, code/name, progress ring, faculty + next-deadline chip).
// Data: GET /getCourses (current semester) + one activity-wall page to derive each
// card's "next due" chip; falls back to "N units · N topics" (web-app parity).
import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { EmptyState, Touchable } from '@core/components';
import { selectAuthProfile } from '@modules/auth';
import { fetchActivityWall, type WallPageResult } from '@modules/activitywall';

import { CoursesListSkeleton, GradientBg, Icon } from '../components';
import { courseKeys, useCourses } from '../hooks/useCourseOverview';
import { COURSE_TONES, FONTS, serifBold, T } from '../theme';
import type { CourseListItem, CourseStackParamList } from '../types';

const initialsOf = (name: string): string =>
  name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

// "YYYY-MM-DD HH:MM:SS" → Date (Hermes needs the 'T' separator, not a space).
const parseDT = (s: string): Date => new Date(s.replace(' ', 'T'));

// Prototype chip reads like "Quiz · tomorrow" — same tone from real dates:
// today / tomorrow / weekday (≤6 days out) / "8 Jul".
const relativeDue = (end: string): string => {
  const d = parseDT(end);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const day0 = (x: Date): number => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((day0(d) - day0(now)) / 86400000);
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return 'tomorrow';
  if (diffDays < 7) return d.toLocaleDateString('en-US', { weekday: 'short' });
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
};

/** csmId → "Objective · tomorrow" for the soonest OPEN (ongoing) task per course. */
const nextDueByCourse = (wall: WallPageResult | undefined): Record<number, string> => {
  const out: Record<number, { at: number; label: string }> = {};
  const now = Date.now();
  for (const a of wall?.items ?? []) {
    if (a.status !== 'ongoing' || !a.end) continue;
    const at = parseDT(a.end).getTime();
    if (isNaN(at) || at < now) continue;
    const cur = out[a.courseId];
    if (!cur || at < cur.at) out[a.courseId] = { at, label: `${a.type} · ${relativeDue(a.end)}` };
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.label]));
};

const CourseCard = ({
  course,
  index,
  nextDue,
  onOpen,
}: {
  course: CourseListItem;
  index: number;
  nextDue: string | null;
  onOpen: () => void;
}): JSX.Element => {
  const tone = COURSE_TONES[index % COURSE_TONES.length]!;
  const [hw, setHw] = useState(0);
  // Real deadline when one is open; otherwise the web app's "N units · N topics".
  const chipText = nextDue ?? `${course.unitsCount} units · ${course.topicsCount} topics`;
  const ChipIcon = nextDue ? Icon.clock : Icon.layers;
  return (
    <Touchable accessibilityLabel={course.name} onPress={onOpen} style={styles.card}>
      <View style={styles.cardHead} onLayout={(e) => setHw(e.nativeEvent.layout.width)}>
        <GradientBg
          width={hw}
          height={76}
          tone={tone}
          hexSize={80}
          hexTop={-16}
          hexRight={-10}
          id={`course-${course.csmId}`}
        />
        <View style={styles.initialsBox}>
          <Text style={styles.initialsText}>{initialsOf(course.name)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {course.code ? <Text style={styles.code}>{course.code}</Text> : null}
          <Text style={styles.name} numberOfLines={2}>
            {course.name}
          </Text>
        </View>
        {/* SGC-24: completion % ring removed from the course card (confirmed by Prahalya). */}
      </View>
      <View style={styles.cardFoot}>
        {/* No faculty tagged → hide the icon + text entirely (empty spacer keeps the
            chip right-aligned via space-between). */}
        {course.faculty ? (
          <View style={styles.facultyRow}>
            <Icon.user size={13} color={T.mutedSoft} />
            <Text style={styles.facultyText} numberOfLines={1}>
              {course.faculty}
            </Text>
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {/* SGC-26: chip stays on one line and shrinks/ellipsizes instead of being
            clipped by the card's overflow:hidden (e.g. long "Assessment · today"). */}
        <View style={[styles.nextChip, { backgroundColor: tone.soft }]}>
          <ChipIcon size={11} color={tone.solid} />
          <Text style={[styles.nextText, { color: tone.ink }]} numberOfLines={1}>
            {chipText}
          </Text>
        </View>
      </View>
    </Touchable>
  );
};

export const CoursesListScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CourseStackParamList>>();
  const profile = useSelector(selectAuthProfile);

  const coursesQuery = useCourses();
  const courses = coursesQuery.data ?? [];

  // One un-scoped wall page powers every card's "next due" chip (activities carry
  // csm + end_time). Silent: the chip just falls back to units·topics on failure.
  const wallQuery: UseQueryResult<WallPageResult, Error> = useQuery({
    queryKey: [...courseKeys.all, 'list-next-due'],
    queryFn: () => fetchActivityWall({ phase: 'all', page: 1, pageSize: 50 }),
    meta: { silent: true },
  });
  const nextDue = useMemo(() => nextDueByCourse(wallQuery.data), [wallQuery.data]);

  // Real semester · section (profile first, first course's section_name as fallback).
  const semester = profile?.semester ?? courses[0]?.semesterId ?? null;
  const section = profile?.section ?? courses[0]?.sectionName ?? null;
  const eyebrow = [semester != null ? `Semester ${semester}` : null, section]
    .filter(Boolean)
    .join(' · ');

  const openCourse = (c: CourseListItem, index: number): void =>
    navigation.navigate('CourseDetail', {
      csmId: c.csmId,
      sectionId: c.sectionId,
      accountId: c.accountId ?? undefined,
      name: c.name,
      code: c.code,
      faculty: c.faculty ?? undefined,
      completionPct: c.completionPct,
      performance: c.performance,
      participation: c.participation,
      toneIndex: index % COURSE_TONES.length,
      semesterId: c.semesterId ?? undefined,
      sectionName: c.sectionName ?? undefined,
      unitsCount: c.unitsCount,
      topicsCount: c.topicsCount,
    });

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={styles.headerRow}>
          <Touchable
            accessibilityLabel="Back"
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <Icon.chevronLeft size={18} color={T.ink} />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
            <Text style={styles.title}>My courses</Text>
            <Text style={styles.subtitle}>Tap a course to open the full course page.</Text>
          </View>
        </View>
      </View>
      {coursesQuery.isPending ? (
        <CoursesListSkeleton />
      ) : (
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 30 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={coursesQuery.isRefetching}
              onRefresh={() => {
                void coursesQuery.refetch();
                void wallQuery.refetch();
              }}
            />
          }
        >
          {courses.length === 0 ? (
            <EmptyState
              title="No courses yet"
              body="Your subjects for this semester will appear here."
            />
          ) : (
            courses.map((c, i) => (
              <CourseCard
                // csmId (college_subject_mapping_id) repeats across sections (e.g. CSE105 has one
                // csmId over 3 sections) — combine with sectionId so the React key is unique.
                key={`${c.csmId}-${c.sectionId}`}
                course={c}
                index={i}
                nextDue={nextDue[c.csmId] ?? null}
                onOpen={() => openCourse(c, i)}
              />
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: { fontSize: 20, fontFamily: FONTS.serif, color: T.ink, marginTop: 1, ...serifBold(T.ink) },
  subtitle: { fontSize: 12, color: T.muted, marginTop: 2 },
  body: { padding: 16, gap: 14, flexGrow: 1 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    overflow: 'hidden',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 15,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  initialsBox: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: { color: '#fff', fontFamily: FONTS.monoBold, fontSize: 15 },
  code: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.9)',
  },
  name: { fontSize: 15.5, fontFamily: FONTS.sansBold, color: '#fff', lineHeight: 19, marginTop: 1 },
  cardFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 12,
    paddingBottom: 14,
    paddingHorizontal: 16,
  },
  facultyRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  facultyText: { fontSize: 12.5, color: T.muted, flexShrink: 1 },
  nextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 7,
    flexShrink: 1,
    minWidth: 0,
  },
  nextText: { fontSize: 12, fontFamily: FONTS.sansSemibold, flexShrink: 1 },
});
