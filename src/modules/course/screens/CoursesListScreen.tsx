// Courses list — 1:1 with the prototype's CoursesList. Header + course cards
// (gradient header, code/name, progress ring, faculty + next-deadline chip).
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Touchable } from '@core/components';

import { GradientBg, Icon, Ring } from '../components';
import { COURSES } from '../data/courses';
import { COURSE_TONES, FONTS, serifBold, T } from '../theme';
import type { Course, CourseStackParamList } from '../types';

const initialsOf = (name: string): string =>
  name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

const CourseCard = ({
  course,
  index,
  onOpen,
}: {
  course: Course;
  index: number;
  onOpen: () => void;
}): JSX.Element => {
  const tone = COURSE_TONES[index % COURSE_TONES.length]!;
  const [hw, setHw] = useState(0);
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
          id={`course-${course.code}`}
        />
        <View style={styles.initialsBox}>
          <Text style={styles.initialsText}>{initialsOf(course.name)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.code}>{course.code}</Text>
          <Text style={styles.name} numberOfLines={2}>
            {course.name}
          </Text>
        </View>
        <Ring
          value={course.progress}
          size={44}
          stroke={5}
          color="#fff"
          track="rgba(255,255,255,0.3)"
        >
          <Text style={styles.ringText}>{course.progress}%</Text>
        </Ring>
      </View>
      <View style={styles.cardFoot}>
        <View style={styles.facultyRow}>
          <Icon.user size={13} color={T.mutedSoft} />
          <Text style={styles.facultyText}>{course.faculty}</Text>
        </View>
        <View style={[styles.nextChip, { backgroundColor: tone.soft }]}>
          <Icon.clock size={11} color={tone.solid} />
          <Text style={[styles.nextText, { color: tone.ink }]}>{course.next}</Text>
        </View>
      </View>
    </Touchable>
  );
};

export const CoursesListScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<CourseStackParamList>>();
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
            <Text style={styles.eyebrow}>Semester 5 · Section A</Text>
            <Text style={styles.title}>My courses</Text>
            <Text style={styles.subtitle}>Tap a course to open the full course page.</Text>
          </View>
        </View>
      </View>
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 30 }]}
        showsVerticalScrollIndicator={false}
      >
        {COURSES.map((c, i) => (
          <CourseCard
            key={c.code}
            course={c}
            index={i}
            onOpen={() => navigation.navigate('CourseDetail', { code: c.code })}
          />
        ))}
      </ScrollView>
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
  body: { padding: 16, gap: 14 },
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
  ringText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: '#fff' },
  cardFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 12,
    paddingBottom: 14,
    paddingHorizontal: 16,
  },
  facultyRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  facultyText: { fontSize: 12.5, color: T.muted },
  nextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 7,
  },
  nextText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
});
