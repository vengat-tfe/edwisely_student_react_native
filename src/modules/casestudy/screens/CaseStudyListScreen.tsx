// Entry for the Case Study flow: lists the student's case studies (activity wall,
// type 34). Tapping a tile launches CaseStudyScreen for that activity_id, which
// drives the rest of the flow. Back returns to the dashboard.
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, Touchable } from '@core/components';

import { CaseStudyListSkeleton, PageHeader } from '../components';
import { useCaseStudyList } from '../hooks/useCaseStudies';
import { Icon } from '../Icons';
import type { RawActivity } from '../services/caseStudyApi';
import { FONTS, ST, T, TONE } from '../theme';
import type { CaseStudyStackParamList } from '../types';
import { useDarkStatusBar } from '../useDarkStatusBar';

type Nav = NativeStackNavigationProp<CaseStudyStackParamList, 'CaseStudyList'>;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// "2028-06-25 17:00:00" → "Due Mon · 17:00" (24-hour, no timezone shift on the time).
const dueLabel = (end?: string | null): string => {
  if (!end) return '';
  const d = new Date(end.replace(' ', 'T'));
  if (!Number.isFinite(d.getTime())) return '';
  const t = end.replace('T', ' ').match(/(\d{1,2}):(\d{2})/);
  const hm = t ? `${(t[1] ?? '').padStart(2, '0')}:${t[2]}` : '';
  return `Due ${WEEKDAYS[d.getDay()] ?? ''} · ${hm}`;
};

// Status pill from activity_phase. 'Not Started' → New, 'Completed' → Completed;
// other phases keep a neutral placeholder (label = the phase) to streamline later.
const statusBadge = (phase?: string): { label: string; color: string; bg: string } => {
  if (phase === 'Not Started') return { label: 'New', color: TONE.ink, bg: TONE.soft };
  if (phase === 'Completed') return { label: 'Completed', color: ST.success, bg: ST.successSoft };
  return { label: phase || 'Ongoing', color: ST.warning, bg: ST.warningSoft };
};

export const CaseStudyListScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { data, isLoading, isError, refetch } = useCaseStudyList();

  useDarkStatusBar();

  const open = (a: RawActivity): void =>
    navigation.navigate('CaseStudy', { assignmentId: a.activity_id });

  const renderTile = (a: RawActivity): JSX.Element => {
    const due = dueLabel(a.end_time);
    const badge = statusBadge(a.activity_phase);
    const isCompleted = a.activity_phase === 'Completed';
    return (
      <Touchable
        key={a.activity_id}
        accessibilityLabel={a.activity_name}
        disabled={isCompleted}
        onPress={() => open(a)}
        style={styles.card}
        pressedStyle={{ opacity: 0.92 }}
      >
        <View style={styles.headRow}>
          <View style={styles.iconBox}>
            <Icon.docs size={20} color={TONE.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.eyebrow} numberOfLines={1}>
              <Text style={styles.eyebrowStrong}>
                {(a.display_name || 'Case study').toUpperCase()}
              </Text>
              {a.subject_name ? (
                <Text style={styles.eyebrowMuted}>{`  ·  ${a.subject_name}`}</Text>
              ) : null}
            </Text>
            <Text style={styles.title}>{a.activity_name}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <View style={[styles.badgeDot, { backgroundColor: badge.color }]} />
            <Text style={[styles.badgeText, { color: badge.color }]}>{badge.label}</Text>
          </View>
        </View>

        {due ? (
          <View style={styles.deadlineBox}>
            <Icon.clock size={15} color={ST.warning} />
            <View>
              <Text style={styles.deadlineLabel}>DEADLINE</Text>
              <Text style={styles.deadlineVal}>{due}</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.footRow}>
          <View style={styles.facultyRow}>
            <Icon.user size={14} color={T.mutedSoft} />
            <Text style={styles.faculty} numberOfLines={1}>
              {a.college_account_details?.faculty_name ?? ''}
            </Text>
          </View>
          {isCompleted ? null : (
            <Touchable accessibilityLabel="Start" onPress={() => open(a)} style={styles.startBtn}>
              <Text style={styles.startText}>Start</Text>
            </Touchable>
          )}
        </View>
      </Touchable>
    );
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <PageHeader title="Case studies" onBack={() => navigation.goBack()} />
      {isLoading ? (
        <CaseStudyListSkeleton />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : (
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}
        >
          {(data ?? []).length === 0 ? (
            <Text style={styles.empty}>No case studies yet.</Text>
          ) : (
            (data ?? []).map(renderTile)
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  empty: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    textAlign: 'center',
    marginTop: 40,
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderLeftWidth: 3,
    borderLeftColor: TONE.solid, // violet accent line
    borderRadius: 18,
    padding: 16,
    gap: 14,
  },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { marginBottom: 3 },
  eyebrowStrong: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: TONE.solid,
    letterSpacing: 0.4,
  },
  eyebrowMuted: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
  title: { fontFamily: FONTS.sansBold, fontSize: 17, color: T.ink, letterSpacing: -0.2 },
  deadlineBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ST.warningSoft,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  deadlineLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: ST.warning,
    letterSpacing: 0.4,
  },
  deadlineVal: { fontFamily: FONTS.monoBold, fontSize: 14, color: ST.warning, marginTop: 1 },
  footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  facultyRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  faculty: { fontFamily: FONTS.sans, fontSize: 13, color: T.muted, flexShrink: 1 },
  startBtn: {
    backgroundColor: TONE.solid,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  startText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
});
