// One class row on the list (§6.1) — mirrors the web Live Class card:
//  • pills: LIVE (green) / CANCELLED (red) + the meeting platform
//  • title (plain text — the Details button is the one way in, QA #38), "subject · faculty", date + time (IST), past → attendance · minutes
//  • upcoming / live → Details + Join class ("Opens 15 min before start" while it can't be joined)
//  • past / cancelled → Watch recording (when there is one) or Details — both open the detail
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '../Icons';
import {
  CANCELLED_PILL,
  C,
  FONTS,
  LIVE_PILL,
  T,
  attendanceColor,
  attendanceLabel,
  providerLabel,
} from '../theme';
import type { LiveClass } from '../types';
import { canJoinNow, effectiveStatus, fmtDate, fmtTimeRange, hasRecording } from '../utils';
import { Card, Chip, GhostButton, PrimaryButton } from './atoms';

export const ClassCard = memo(function ClassCard({
  item,
  now,
  onJoin,
  onDetails,
}: {
  item: LiveClass;
  now: number;
  onJoin: (c: LiveClass) => void;
  onDetails: (c: LiveClass) => void;
}): JSX.Element {
  const status = effectiveStatus(item, now);
  const isLive = status === 'live';
  const isCancelled = status === 'cancelled';
  const isPast = status === 'past';
  const joinable = canJoinNow(item, now);
  const who = [item.subject_name, item.faculty_name]
    .map((v) => (v ?? '').trim())
    .filter(Boolean)
    .join(' · ');
  const date = fmtDate(item.start_time);
  const time = fmtTimeRange(item.start_time, item.end_time);
  const mins = item.attendance_duration_minutes;

  return (
    <Card style={isLive ? styles.liveCard : undefined}>
      <View style={styles.pills}>
        {isLive ? (
          <Chip label={LIVE_PILL.label} color={LIVE_PILL.fg} bg={LIVE_PILL.bg} dot />
        ) : null}
        {isCancelled ? (
          <Chip label={CANCELLED_PILL.label} color={CANCELLED_PILL.fg} bg={CANCELLED_PILL.bg} />
        ) : null}
        {item.meeting_provider ? (
          <View style={styles.provider}>
            <Icon.video size={11} color={T.muted} />
            <Text style={styles.providerText}>{providerLabel(item.meeting_provider)}</Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.title} numberOfLines={2}>
        {item.title || 'Live class'}
      </Text>

      {who ? (
        <View style={styles.line}>
          <Icon.user size={12} color={T.muted} />
          <Text style={styles.lineText} numberOfLines={1}>
            {who}
          </Text>
        </View>
      ) : null}

      <View style={styles.when}>
        <View style={styles.whenItem}>
          <Icon.calendar size={12} color={T.muted} />
          <Text style={styles.lineText}>{date || 'Time not set'}</Text>
        </View>
        {time ? (
          <View style={styles.whenItem}>
            <Icon.clock size={12} color={T.muted} />
            <Text style={styles.lineText}>{time}</Text>
          </View>
        ) : null}
        {isPast ? (
          <Text style={[styles.attendance, { color: attendanceColor(item.attendance_status) }]}>
            {attendanceLabel(item.attendance_status)}
            {mins != null && mins > 0 ? ` · ${mins} min` : ''}
          </Text>
        ) : null}
      </View>

      <View style={styles.actions}>
        {isPast || isCancelled ? (
          hasRecording(item) ? (
            <GhostButton
              label="Watch recording"
              icon={<Icon.play size={14} color={C.plum.ink} />}
              onPress={() => onDetails(item)}
              style={styles.flex}
            />
          ) : (
            <GhostButton label="Details" onPress={() => onDetails(item)} style={styles.flex} />
          )
        ) : (
          <>
            <GhostButton label="Details" onPress={() => onDetails(item)} />
            <PrimaryButton
              label="Join class"
              icon={<Icon.video size={14} color={joinable ? '#fff' : T.mutedSoft} />}
              disabled={!joinable}
              onPress={() => onJoin(item)}
              style={styles.flex}
            />
          </>
        )}
      </View>
      {!isPast && !isCancelled && !joinable ? (
        <Text style={styles.hint}>Opens 15 min before start</Text>
      ) : null}
    </Card>
  );
});

const styles = StyleSheet.create({
  liveCard: { borderColor: LIVE_PILL.fg },
  pills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  provider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surfaceAlt,
    borderRadius: 6,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  providerText: { fontSize: 11, fontFamily: FONTS.sansMedium, color: T.muted },
  title: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  lineText: {
    flexShrink: 1,
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: FONTS.sans,
    color: T.muted,
  },
  when: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 12,
    rowGap: 4,
    marginTop: 5,
  },
  whenItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  attendance: { fontSize: 12.5, lineHeight: 17, fontFamily: FONTS.sansMedium },
  actions: { flexDirection: 'row', gap: 8, marginTop: 13 },
  flex: { flex: 1 },
  hint: {
    marginTop: 6,
    fontSize: 11,
    fontFamily: FONTS.sans,
    color: T.mutedSoft,
    textAlign: 'right',
  },
});
