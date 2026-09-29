// A single meeting card — 1:1 with the prototype's MeetingCard().
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { useTerms } from '../hooks/useMentoring';
import { hasMeetingEnded } from '../services/mentoringApi';
import type { Meeting } from '../types';
import { C, FONTS, ST, T } from '../theme';
import { ActionItems, Card, Chip, ExpandText, Icon } from './atoms';

// 30 → "30 mins", 60 → "1 hr", 90 → "1 hr 30 mins", 120 → "2 hrs".
const durationLabel = (mins: number): string => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hr = h ? `${h} hr${h === 1 ? '' : 's'}` : '';
  const mn = m ? `${m} min${m === 1 ? '' : 's'}` : '';
  return [hr, mn].filter(Boolean).join(' ');
};

export const MeetingCard = ({
  meeting,
  onJoin,
  onCalendar,
  onReschedule,
}: {
  meeting: Meeting;
  onJoin?: (m: Meeting) => void;
  onCalendar?: (m: Meeting) => void;
  onReschedule?: (m: Meeting) => void;
}): JSX.Element => {
  const group = meeting.mode === 'group';
  const parent = meeting.mode === 'parent';
  // Fold in hasMeetingEnded so a meeting the mentor never closed out stops
  // offering Join / Add to calendar / Request a new time once it's actually over.
  const past = meeting.status === 'done' || hasMeetingEnded(meeting);
  const requested = meeting.status === 'requested';
  const cancelled = meeting.status === 'cancelled';
  const ongoing = meeting.status === 'ongoing' && !past;
  const online = meeting.online;
  // Real term name from /studentMentoring/terms (cached, shared with the screen's term
  // filter). No match → no chip, rather than an empty pill.
  const terms = useTerms().data;
  const termName = meeting.term ? (terms?.find((t) => t.id === meeting.term)?.label ?? '') : '';
  const platformLabel =
    meeting.platform === 'zoom' ? 'Zoom' : meeting.platform === 'meet' ? 'Meet' : '';

  const tileBg = cancelled
    ? ST.dangerSoft
    : parent
      ? ST.infoSoft
      : group
        ? C.lilac.soft
        : C.plum.soft;
  const TileIcon = cancelled ? Icon.calX : parent || group ? Icon.users : Icon.user;
  const tileColor = cancelled ? ST.danger : parent ? ST.info : group ? C.lilac.solid : C.plum.solid;

  return (
    <Card
      style={[
        styles.card,
        {
          borderColor: cancelled ? `${ST.danger}33` : requested ? `${ST.warning}44` : T.line,
          opacity: cancelled ? 0.92 : 1,
        },
      ]}
    >
      <View style={styles.row}>
        <View style={[styles.tile, { backgroundColor: tileBg }]}>
          <TileIcon size={18} color={tileColor} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.badges}>
            <Chip
              bg={parent ? ST.infoSoft : group ? C.lilac.soft : T.chip}
              color={parent ? ST.info : group ? C.lilac.ink : T.muted}
            >
              {parent ? 'Parent' : group ? 'Group' : '1:1'}
            </Chip>
            {meeting.durationMinutes ? (
              <Chip bg={T.chip} color={T.muted} icon={<Icon.clock size={10} color={T.muted} />}>
                {durationLabel(meeting.durationMinutes)}
              </Chip>
            ) : null}
            {termName ? (
              <Chip bg={T.chip} color={T.mutedSoft}>
                {termName}
              </Chip>
            ) : null}
            {requested ? (
              <Chip
                bg={ST.warningSoft}
                color={ST.warning}
                icon={<Icon.clock size={10} color={ST.warning} />}
              >
                Requested
              </Chip>
            ) : null}
            {cancelled ? (
              <Chip
                bg={ST.dangerSoft}
                color={ST.danger}
                icon={<Icon.calX size={10} color={ST.danger} />}
              >
                Cancelled
              </Chip>
            ) : null}
            {meeting.rescheduledFrom && !cancelled ? (
              <Chip
                bg={ST.infoSoft}
                color={ST.info}
                icon={<Icon.refresh size={10} color={ST.info} />}
              >
                Rescheduled
              </Chip>
            ) : null}
            {ongoing ? (
              <Chip
                bg={ST.dangerSoft}
                color={ST.danger}
                icon={<Icon.video size={10} color={ST.danger} />}
              >
                Live now
              </Chip>
            ) : online && !past && !cancelled ? (
              <Chip
                bg={ST.infoSoft}
                color={ST.info}
                icon={<Icon.video size={10} color={ST.info} />}
              >
                Online
              </Chip>
            ) : null}
          </View>

          <Text style={[styles.title, cancelled ? styles.titleCancelled : null]}>
            {meeting.title}
          </Text>

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Icon.calendar size={11} color={T.mutedSoft} />
              <Text style={styles.metaText}>{meeting.when}</Text>
            </View>
            <View style={styles.metaItem}>
              {online ? (
                <Icon.video size={11} color={T.mutedSoft} />
              ) : (
                <Icon.pin size={11} color={T.mutedSoft} />
              )}
              <Text style={styles.metaText}>{meeting.where}</Text>
            </View>
          </View>

          {parent && meeting.withWhom ? (
            <View style={[styles.metaItem, { marginTop: 4 }]}>
              <Icon.user size={10} color={T.mutedSoft} />
              <Text style={styles.metaTextSmall}>{meeting.withWhom}</Text>
            </View>
          ) : null}

          {requested && meeting.requestedSlot ? (
            <View style={[styles.metaItem, { marginTop: 4 }]}>
              <Icon.clock size={10} color={ST.warning} />
              <Text style={[styles.metaTextSmall, { color: ST.warning }]}>
                You requested: {meeting.requestedSlot}
              </Text>
            </View>
          ) : null}

          {requested && meeting.rescheduleNote ? (
            <View style={[styles.metaItem, { marginTop: 4 }]}>
              <Icon.chat size={10} color={ST.warning} />
              <Text style={[styles.metaTextSmall, { color: ST.warning }]}>
                Note: {meeting.rescheduleNote}
              </Text>
            </View>
          ) : null}

          {meeting.rescheduledFrom && !cancelled ? (
            <View style={[styles.metaItem, { marginTop: 4 }]}>
              <Icon.refresh size={10} color={ST.info} />
              <Text style={[styles.metaTextSmall, { color: ST.info }]}>
                Moved from {meeting.rescheduledFrom}
              </Text>
            </View>
          ) : null}

          {cancelled && meeting.cancelReason ? (
            <View
              style={[
                styles.noteBox,
                { backgroundColor: ST.dangerSoft, borderColor: `${ST.danger}33` },
              ]}
            >
              <Text style={styles.noteText}>
                <Text style={{ color: ST.danger, fontFamily: FONTS.sansBold }}>
                  {meeting.cancelledBy === 'you' ? 'You cancelled' : 'Cancelled by your mentor'}
                  :{' '}
                </Text>
                {meeting.cancelReason}
              </Text>
            </View>
          ) : null}

          {parent && meeting.summary ? (
            <View
              style={[
                styles.noteBox,
                { backgroundColor: ST.infoSoft, borderColor: `${ST.info}26` },
              ]}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  color: ST.info,
                  fontFamily: FONTS.sansBold,
                  marginBottom: 2,
                }}
              >
                Shared summary
              </Text>
              <ExpandText text={meeting.summary} clamp={3} style={styles.noteText} />
              <View style={[styles.metaItem, { marginTop: 6 }]}>
                <Icon.shield size={10} color={T.mutedSoft} />
                <Text style={styles.metaTextSmall}>
                  A high-level note your mentor chose to share with you.
                </Text>
              </View>
            </View>
          ) : null}

          {meeting.agenda && !cancelled && !parent ? (
            <View style={{ marginTop: 7 }}>
              <Text style={{ fontSize: 11.5, color: T.ink, fontFamily: FONTS.sansSemibold }}>
                Agenda:{' '}
              </Text>
              <ExpandText
                text={meeting.agenda}
                clamp={2}
                style={{ fontSize: 11.5, color: T.muted, lineHeight: 17 }}
              />
            </View>
          ) : null}

          {past && meeting.notes && !parent ? (
            <View
              style={[styles.noteBox, { backgroundColor: T.surfaceAlt, borderColor: T.lineSoft }]}
            >
              <Text style={styles.noteText}>
                <Text style={{ color: ST.success, fontFamily: FONTS.sansBold }}>Notes: </Text>
                <ExpandText text={meeting.notes} clamp={3} style={{ display: 'none' }} />
                {meeting.notes}
              </Text>
            </View>
          ) : null}

          {past && !parent && meeting.actionItems && meeting.actionItems.length > 0 ? (
            <View style={{ marginTop: 9 }}>
              <Text style={styles.actionsLabel}>Action items · {meeting.actionItems.length}</Text>
              <ActionItems items={meeting.actionItems} max={3} />
            </View>
          ) : null}
        </View>
      </View>

      {!past && !cancelled && !parent ? (
        <View style={styles.footer}>
          {online && !requested ? (
            <Touchable
              accessibilityLabel="Join"
              onPress={() => onJoin?.(meeting)}
              style={[
                styles.footerBtn,
                styles.footerBtnPrimary,
                ongoing ? { backgroundColor: ST.danger } : null,
              ]}
            >
              <Icon.video size={13} color="#fff" />
              <Text style={[styles.footerBtnText, { color: '#fff' }]}>
                {ongoing ? 'Join now' : platformLabel ? `Join ${platformLabel}` : 'Join'}
              </Text>
            </Touchable>
          ) : null}
          {!requested ? (
            <Touchable
              accessibilityLabel={meeting.addedToCalendar ? 'Remove from calendar' : 'Calendar'}
              onPress={() => onCalendar?.(meeting)}
              style={[
                styles.footerBtn,
                styles.footerBtnGhost,
                online ? { flex: undefined } : { flex: 1 },
              ]}
            >
              {meeting.addedToCalendar ? (
                <Icon.check size={13} color={ST.success} />
              ) : (
                <Icon.calendar size={13} color={T.ink} />
              )}
              <Text
                style={[
                  styles.footerBtnText,
                  { color: meeting.addedToCalendar ? ST.success : T.ink },
                ]}
              >
                {meeting.addedToCalendar ? 'Added' : 'Calendar'}
              </Text>
            </Touchable>
          ) : null}
          {!requested && onReschedule ? (
            <Touchable
              accessibilityLabel="Can't make it"
              onPress={() => onReschedule(meeting)}
              style={[styles.footerBtn, styles.footerBtnGhost, { flex: undefined }]}
            >
              <Icon.refresh size={13} color={T.ink} />
              <Text style={[styles.footerBtnText, { color: T.ink }]}>Can&apos;t make it</Text>
            </Touchable>
          ) : null}
          {requested ? (
            <View style={styles.awaiting}>
              <Icon.clock size={12} color={ST.warning} />
              <Text style={styles.awaitingText}>Awaiting your mentor&apos;s confirmation</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  card: { paddingVertical: 13, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  tile: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  title: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 5 },
  titleCancelled: {
    textDecorationLine: 'line-through',
    textDecorationColor: T.mutedSoft,
    color: T.muted,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 5, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 11, color: T.muted },
  metaTextSmall: { fontSize: 10.5, color: T.muted },
  noteBox: { fontSize: 11.5, marginTop: 8, borderWidth: 1, borderRadius: 9, padding: 11 },
  noteText: { fontSize: 11.5, color: T.muted, lineHeight: 17 },
  actionsLabel: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 5,
  },
  footer: { flexDirection: 'row', gap: 8, marginTop: 12 },
  footerBtn: {
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
  },
  footerBtnPrimary: { flex: 1, backgroundColor: C.plum.solid },
  footerBtnGhost: { flex: 1, borderWidth: 1, borderColor: T.line, backgroundColor: T.surface },
  footerBtnText: { fontSize: 13, fontFamily: FONTS.sansBold },
  awaiting: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  awaitingText: { fontSize: 11.5, color: T.muted },
});
