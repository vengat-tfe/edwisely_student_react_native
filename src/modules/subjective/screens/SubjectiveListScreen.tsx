// Entry for the Subjective flow: the activity wall (getActivityWallDataByType,
// activity_type 3). Each tile is a test; tapping opens it — `view_result` → the
// results page, `take_test` → start/resume the assessment. Back → dashboard.
import { useCallback } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorState, Loader, Touchable } from '@core/components';

import { useSubjectiveActivities } from '../hooks/useSubjective';
import { Icon } from '../Icons';
import { FONTS, PRIMARY, ST, T } from '../theme';
import type { SubjectiveActivity, SubjectiveStackParamList } from '../types';

type Nav = NativeStackNavigationProp<SubjectiveStackParamList, 'SubjectiveList'>;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// "2026-06-24 15:20:00" → "Due Wed · 15:20" (24-hour, no timezone shift on the time).
const dueLabel = (end?: string | null): string => {
  if (!end) return '';
  const d = new Date(end.replace(' ', 'T'));
  if (!Number.isFinite(d.getTime())) return '';
  const t = end.match(/(\d{1,2}):(\d{2})/);
  const hm = t ? `${(t[1] ?? '').padStart(2, '0')}:${t[2]}` : '';
  return `Due ${WEEKDAYS[d.getDay()] ?? ''} · ${hm}`;
};

type Action = { label: string; tone: string; toneSoft: string } | null;

// What the tile does: results take priority, then resume, then a fresh start.
const actionFor = (a: SubjectiveActivity): Action => {
  if (a.view_result === 1)
    return { label: 'View result', tone: ST.success, toneSoft: ST.successSoft };
  if (a.take_test === 1 && a.resume_test === 1) {
    return { label: 'Resume', tone: ST.warning, toneSoft: ST.warningSoft };
  }
  if (a.take_test === 1) return { label: 'Start', tone: PRIMARY.solid, toneSoft: PRIMARY.soft };
  return null;
};

export const SubjectiveListScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { data, isLoading, isError, refetch, isRefetching } = useSubjectiveActivities();

  // Reload whenever the wall comes into focus (e.g. returning from a test, so a
  // just-completed test flips from "Start" to "View result").
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const open = (a: SubjectiveActivity): void => {
    if (a.view_result === 1) {
      navigation.navigate('Subjective', { questionnaireId: a.activity_id, view: 'result' });
    } else if (a.take_test === 1) {
      navigation.navigate('Subjective', { questionnaireId: a.activity_id });
    }
  };

  const renderTile = (a: SubjectiveActivity): JSX.Element => {
    const due = dueLabel(a.end_time);
    const action = actionFor(a);
    const meta = [
      a.no_of_questions ? `${a.no_of_questions} Q` : '',
      a.marks ? `${a.marks} marks` : '',
      a.test_duration ? `${Math.round(a.test_duration / 60)} min` : '',
    ]
      .filter(Boolean)
      .join('  ·  ');
    return (
      <Touchable
        key={a.activity_id}
        accessibilityLabel={a.activity_name}
        disabled={!action}
        onPress={() => open(a)}
        style={styles.card}
        pressedStyle={{ opacity: 0.92 }}
      >
        <View style={styles.headRow}>
          <View style={styles.iconBox}>
            <Icon.docs size={20} color={PRIMARY.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.eyebrow} numberOfLines={1}>
              {(a.subject_name || a.display_name || 'Subjective').toUpperCase()}
            </Text>
            <Text style={styles.title} numberOfLines={2}>
              {a.activity_name}
            </Text>
          </View>
          {action ? (
            <View style={[styles.badge, { backgroundColor: action.toneSoft }]}>
              <View style={[styles.badgeDot, { backgroundColor: action.tone }]} />
              <Text style={[styles.badgeText, { color: action.tone }]}>
                {action.label === 'View result' ? 'Completed' : action.label}
              </Text>
            </View>
          ) : null}
        </View>

        {meta ? <Text style={styles.meta}>{meta}</Text> : null}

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
              {a.college_account_details?.faculty_name?.trim() ?? ''}
            </Text>
          </View>
          {action ? (
            <Touchable
              accessibilityLabel={action.label}
              onPress={() => open(a)}
              style={[styles.actionBtn, { backgroundColor: action.tone }]}
            >
              <Text style={styles.actionText}>{action.label}</Text>
            </Touchable>
          ) : null}
        </View>
      </Touchable>
    );
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.head}>
        <Touchable
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          style={styles.headBack}
        >
          <Icon.back size={16} color={T.muted} />
        </Touchable>
        <Text style={styles.headTitle}>Subjective tests</Text>
      </View>
      {isLoading ? (
        <Loader
          label="Loading your tests…"
          color={PRIMARY.solid}
          labelStyle={{ fontFamily: FONTS.serif }}
        />
      ) : isError ? (
        <View style={{ paddingTop: 40 }}>
          <ErrorState onRetry={() => void refetch()} />
        </View>
      ) : (
        <ScrollView
          style={styles.flex1}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
              tintColor={PRIMARY.solid}
              colors={[PRIMARY.solid]}
            />
          }
        >
          {(data ?? []).length === 0 ? (
            <Text style={styles.empty}>No subjective tests yet.</Text>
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
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 13,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  headBack: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTitle: { fontFamily: FONTS.serif, fontSize: 22, color: T.ink },
  empty: { fontSize: 13, color: T.muted, textAlign: 'center', marginTop: 40 },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderLeftWidth: 3,
    borderLeftColor: PRIMARY.solid,
    borderRadius: 18,
    padding: 16,
    gap: 13,
  },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PRIMARY.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: PRIMARY.solid,
    letterSpacing: 0.4,
    marginBottom: 3,
  },
  title: { fontFamily: FONTS.sansBold, fontSize: 17, color: T.ink, letterSpacing: -0.2 },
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
  meta: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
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
  faculty: { fontSize: 13, color: T.muted, flexShrink: 1 },
  actionBtn: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 22 },
  actionText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: '#fff' },
});
