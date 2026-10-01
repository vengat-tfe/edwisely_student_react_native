// A single counselling session card — active (requested/confirmed/proposed
// new time) or past (completed/cancelled/no-show) (prototype SessionCard).
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { concernLabel, hasTakeaways, urgencyMeta } from '../counsellingConstants';
import { Icon } from '../Icons';
import { formatCounsellingDate } from '../services/counsellingApi';
import { C, FONTS, ST, T } from '../theme';
import type { Counsellor, CounsellingSession } from '../types';
import { Card, Chip } from './atoms';

export const SessionCard = ({
  session,
  counsellor,
  onOpen,
  onReschedule,
  onCancel,
  onPhq,
  onAcceptTime,
  onDeclineTime,
}: {
  session: CounsellingSession;
  counsellor: Counsellor;
  onOpen?: (s: CounsellingSession) => void;
  onReschedule: (s: CounsellingSession) => void;
  onCancel: (s: CounsellingSession) => void;
  onPhq: (s: CounsellingSession) => void;
  onAcceptTime: (s: CounsellingSession) => void;
  onDeclineTime: (s: CounsellingSession) => void;
}): JSX.Element => {
  const requested = session.status === 'requested';
  const proposed = session.status === 'reschedule';
  const cancelled = session.status === 'cancelled';
  const noShow = session.status === 'no-show';
  const completed = session.status === 'completed';
  const isActive = requested || proposed || session.status === 'confirmed';
  const um = urgencyMeta(session.urgency);
  const when = formatCounsellingDate(session.date);

  return (
    <Card
      style={{
        borderColor: cancelled
          ? `${ST.danger}33`
          : proposed
            ? `${ST.info}44`
            : requested
              ? `${ST.warning}44`
              : T.line,
      }}
    >
      <Touchable
        accessibilityLabel={concernLabel(session.concern)}
        disabled={!onOpen}
        onPress={() => onOpen?.(session)}
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 11 }}
      >
        <View
          style={[
            styles.icon,
            { backgroundColor: cancelled || noShow ? ST.dangerSoft : C.lilac.soft },
          ]}
        >
          {cancelled || noShow ? (
            <Icon.calX size={16} color={ST.danger} />
          ) : (
            <Icon.heart size={16} color={C.lilac.solid} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={[
              styles.title,
              {
                color: cancelled ? T.muted : T.ink,
                textDecorationLine: cancelled ? 'line-through' : 'none',
              },
            ]}
          >
            {concernLabel(session.concern)}
          </Text>
          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Icon.calendar size={11} color={T.mutedSoft} />
              <Text style={styles.metaText}>
                {when} · {session.time}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Icon.user size={11} color={T.mutedSoft} />
              <Text style={styles.metaText}>{counsellor.name}</Text>
            </View>
          </View>
          <View style={styles.chipsRow}>
            {requested ? (
              <Chip
                bg={ST.warningSoft}
                color={ST.warning}
                icon={<Icon.clock size={10} color={ST.warning} />}
              >
                Awaiting confirmation
              </Chip>
            ) : null}
            {proposed ? (
              <Chip
                bg={ST.infoSoft}
                color={ST.info}
                icon={<Icon.refresh size={10} color={ST.info} />}
              >
                New time proposed
              </Chip>
            ) : null}
            {session.status === 'confirmed' ? (
              <Chip
                bg={ST.successSoft}
                color={ST.success}
                icon={<Icon.check size={10} color={ST.success} />}
              >
                Confirmed
              </Chip>
            ) : null}
            {cancelled ? (
              <Chip bg={ST.dangerSoft} color={ST.danger}>
                Cancelled
              </Chip>
            ) : null}
            {noShow ? (
              <Chip bg={ST.dangerSoft} color={ST.danger}>
                Missed
              </Chip>
            ) : null}
            {completed ? (
              <Chip bg={T.chip} color={T.muted}>
                Completed
              </Chip>
            ) : null}
            {!completed && !cancelled && !noShow && !proposed ? (
              <Chip bg={um.bg} color={um.fg}>
                {um.label}
              </Chip>
            ) : null}
            {completed && hasTakeaways(session) ? (
              <Chip
                bg={ST.successSoft}
                color={ST.success}
                icon={<Icon.list size={10} color={ST.success} />}
              >
                Takeaways
              </Chip>
            ) : null}
          </View>
          {/* `note` is the student's own intake note (not the counsellor's) —
              shown as theirs on every non-completed session (web parity). */}
          {session.note && !completed ? (
            <Text style={styles.youWrote}>
              <Text style={styles.youWroteLabel}>You wrote: </Text>
              {session.note}
            </Text>
          ) : null}
          {cancelled && session.cancelReason ? (
            <View style={styles.reasonBox}>
              <Text style={styles.reasonText}>
                <Text style={styles.reasonLabel}>Reason: </Text>
                {session.cancelReason}
              </Text>
            </View>
          ) : null}
        </View>
        {completed && onOpen ? (
          <Icon.chevronRight size={15} color={T.mutedSoft} style={styles.chevron} />
        ) : null}
      </Touchable>

      {proposed ? (
        <View style={styles.proposedBox}>
          <Text style={styles.proposedText}>
            <Text style={styles.proposedBold}>{counsellor.name}</Text> proposed a new time:{' '}
            <Text style={styles.proposedBold}>
              {when} · {session.time}
            </Text>
            .
          </Text>
          <View style={styles.rowGap7}>
            <Touchable
              accessibilityLabel="That works"
              onPress={() => onAcceptTime(session)}
              style={[styles.smallBtn, styles.smallBtnPrimary, { flex: 1 }]}
            >
              <Icon.check size={12} color="#fff" />
              <Text style={styles.smallBtnPrimaryText}>That works</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Another time"
              onPress={() => onDeclineTime(session)}
              style={[styles.smallBtn, styles.smallBtnGhost]}
            >
              <Text style={styles.smallBtnGhostText}>Another time</Text>
            </Touchable>
          </View>
        </View>
      ) : null}

      {isActive && !proposed ? (
        <View style={[styles.rowGap7, { marginTop: 11 }]}>
          <Touchable
            accessibilityLabel="Reschedule"
            onPress={() => onReschedule(session)}
            style={[styles.smallBtn, styles.smallBtnGhost, { flex: 1 }]}
          >
            <Icon.refresh size={12} color={T.ink} />
            <Text style={styles.smallBtnGhostText}>Reschedule</Text>
          </Touchable>
          <Touchable
            accessibilityLabel="Cancel"
            onPress={() => onCancel(session)}
            style={[styles.smallBtn, styles.smallBtnGhost, styles.smallBtnDanger]}
          >
            <Icon.x size={12} color={ST.danger} />
            <Text style={styles.smallBtnDangerText}>Cancel</Text>
          </Touchable>
        </View>
      ) : null}

      {isActive && !session.phq ? (
        <Touchable
          accessibilityLabel="Complete your check-in before the session"
          onPress={() => onPhq(session)}
          style={[styles.smallBtn, styles.smallBtnGhost, styles.checkinBtn]}
        >
          <Icon.list size={12} color={T.ink} />
          <Text style={styles.smallBtnGhostText}>Complete your check-in before the session</Text>
        </Touchable>
      ) : null}
      {isActive && session.phq ? (
        <View style={styles.doneRow}>
          <Icon.check size={11} color={ST.success} />
          <Text style={styles.doneText}>
            Check-in completed
            {session.phq.completedOn ? ` · ${session.phq.completedOn}` : ''}
          </Text>
        </View>
      ) : null}
    </Card>
  );
};

const styles = StyleSheet.create({
  icon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 13.5, fontFamily: FONTS.sansBold },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 4, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11.5, color: T.muted },
  chipsRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 7, flexWrap: 'wrap' },
  youWrote: { fontSize: 12, lineHeight: 18, color: T.muted, marginTop: 6 },
  youWroteLabel: { fontFamily: FONTS.sansSemibold, color: T.ink },
  reasonBox: {
    marginTop: 8,
    backgroundColor: ST.dangerSoft,
    borderWidth: 1,
    borderColor: `${ST.danger}33`,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  reasonText: { fontSize: 11.5, color: T.muted, lineHeight: 17 },
  reasonLabel: { color: ST.danger, fontFamily: FONTS.sansBold },
  chevron: { alignSelf: 'center' },
  proposedBox: {
    marginTop: 10,
    backgroundColor: ST.infoSoft,
    borderWidth: 1,
    borderColor: `${ST.info}33`,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  proposedText: { fontSize: 12, color: T.muted, lineHeight: 18 },
  proposedBold: { color: T.ink, fontFamily: FONTS.sansBold },
  rowGap7: { flexDirection: 'row', gap: 7, marginTop: 10 },
  smallBtn: {
    height: 32,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  smallBtnPrimary: { backgroundColor: C.plum.solid },
  smallBtnPrimaryText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: '#fff' },
  smallBtnGhost: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface },
  smallBtnGhostText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  smallBtnDanger: { borderColor: `${ST.danger}40` },
  smallBtnDangerText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: ST.danger },
  checkinBtn: { marginTop: 8, width: '100%' },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  doneText: { fontSize: 11, color: ST.success, fontFamily: FONTS.sansSemibold },
});
