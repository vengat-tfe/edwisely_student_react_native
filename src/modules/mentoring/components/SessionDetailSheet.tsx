// Full session detail — 1:1 with the prototype's SessionDetailSheet().
import { StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { concernLabel } from '../counsellingConstants';
import { formatCounsellingDate } from '../services/counsellingApi';
import { C, FONTS, ST, T } from '../theme';
import type { Counsellor, CounsellingSession } from '../types';
import { Card, Icon, Sheet } from './atoms';
import { ConfidentialNote } from './ConfidentialNote';

const STATUS_LABEL: Record<CounsellingSession['status'], string> = {
  requested: 'Awaiting confirmation',
  reschedule: 'New time proposed',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  completed: 'Completed',
  'no-show': 'Missed session',
};

export const SessionDetailSheet = ({
  session,
  counsellor,
  insets,
  onClose,
  onReschedule,
  onCancel,
  onPhq,
}: {
  session: CounsellingSession;
  counsellor: Counsellor;
  insets: EdgeInsets;
  onClose: () => void;
  onReschedule: (s: CounsellingSession) => void;
  onCancel: (s: CounsellingSession) => void;
  onPhq: (s: CounsellingSession) => void;
}): JSX.Element => {
  const active =
    session.status === 'requested' ||
    session.status === 'confirmed' ||
    session.status === 'reschedule';
  const shared = session.status === 'completed' && session.outcomeShared;
  const rows = [
    { l: 'When', v: `${formatCounsellingDate(session.date)} · ${session.time}` },
    { l: 'Where', v: counsellor.location ?? '—' },
    { l: 'Status', v: STATUS_LABEL[session.status] },
  ];

  return (
    <Sheet
      title={concernLabel(session.concern)}
      sub={`${formatCounsellingDate(session.date)} · ${session.time} with ${counsellor.name}`}
      tone={C.lilac}
      onClose={onClose}
      insets={insets}
      footer={
        active ? (
          <>
            <Touchable
              accessibilityLabel="Cancel"
              onPress={() => {
                onClose();
                onCancel(session);
              }}
              style={[styles.btn, styles.ghost, styles.dangerGhost]}
            >
              <Icon.x size={13} color={ST.danger} />
              <Text style={styles.dangerGhostText}>Cancel</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Reschedule"
              onPress={() => {
                onClose();
                onReschedule(session);
              }}
              style={[styles.btn, styles.primary, { flex: 1 }]}
            >
              <Icon.refresh size={13} color="#fff" />
              <Text style={styles.primaryText}>Reschedule</Text>
            </Touchable>
          </>
        ) : (
          <Touchable
            accessibilityLabel="Close"
            onPress={onClose}
            style={[styles.btn, styles.ghost, { flex: 1 }]}
          >
            <Text style={styles.ghostText}>Close</Text>
          </Touchable>
        )
      }
    >
      <View style={{ gap: 14 }}>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {rows.map((r, i) => (
            <View key={r.l} style={[styles.row, i === rows.length - 1 ? null : styles.rowBorder]}>
              <Text style={styles.rowLabel}>{r.l}</Text>
              <Text style={styles.rowValue}>{r.v}</Text>
            </View>
          ))}
        </Card>

        {session.note ? (
          <View>
            <Text style={styles.sectionLabel}>What you wrote when booking</Text>
            <View style={styles.noteBox}>
              <Text style={styles.noteText}>{session.note}</Text>
            </View>
          </View>
        ) : null}

        {session.status === 'completed' ? (
          shared ? (
            <>
              <View>
                <Text style={styles.sectionLabel}>What you talked about</Text>
                <View style={{ gap: 7 }}>
                  {(session.outcome?.points ?? []).map((p, i) => (
                    <View key={i} style={styles.pointRow}>
                      <View style={styles.pointDot} />
                      <Text style={styles.pointText}>{p}</Text>
                    </View>
                  ))}
                  {(session.outcome?.points ?? []).length === 0 ? (
                    <Text style={styles.nothing}>Nothing recorded.</Text>
                  ) : null}
                </View>
              </View>
              <View>
                <Text style={styles.sectionLabel}>Your key takeaways</Text>
                <View style={{ gap: 8 }}>
                  {(session.outcome?.takeaways ?? []).map((k, i) => (
                    <View key={i} style={styles.takeawayBox}>
                      <Icon.check size={13} color={ST.success} style={{ marginTop: 2 }} />
                      <Text style={styles.takeawayText}>{k}</Text>
                    </View>
                  ))}
                  {(session.outcome?.takeaways ?? []).length === 0 ? (
                    <Text style={styles.nothing}>Nothing recorded.</Text>
                  ) : null}
                </View>
              </View>
            </>
          ) : (
            <View style={styles.noteBox}>
              <Text style={styles.noteText}>
                {counsellor.name} hasn&apos;t shared written takeaways from this session.
                That&apos;s normal — some conversations are better left off the page. Ask at your
                next session if you&apos;d like a summary.
              </Text>
            </View>
          )
        ) : null}

        {active && !session.phq ? (
          <Touchable
            accessibilityLabel="Complete your check-in"
            onPress={() => {
              onClose();
              onPhq(session);
            }}
            style={[styles.btn, styles.ghost, styles.checkinBtn]}
          >
            <Icon.list size={13} color={T.ink} />
            <Text style={styles.ghostText}>Complete your check-in</Text>
          </Touchable>
        ) : null}

        <ConfidentialNote />
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 11, paddingVertical: 10, paddingHorizontal: 13 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  rowLabel: {
    width: 62,
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  rowValue: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 18 },
  sectionLabel: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 7 },
  noteBox: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  noteText: { fontSize: 12.5, color: T.muted, lineHeight: 19 },
  nothing: { fontSize: 12, color: T.mutedSoft },
  pointRow: { flexDirection: 'row', gap: 9 },
  pointDot: {
    width: 5,
    height: 5,
    borderRadius: 5,
    backgroundColor: C.lilac.solid,
    marginTop: 6,
  },
  pointText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 18 },
  takeawayBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: ST.successSoft,
    borderWidth: 1,
    borderColor: `${ST.success}26`,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 11,
  },
  takeawayText: { flex: 1, fontSize: 12.5, color: T.ink, lineHeight: 18 },
  checkinBtn: { height: 36, alignSelf: 'flex-start', paddingHorizontal: 14 },
  btn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  ghost: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface, paddingHorizontal: 14 },
  ghostText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  dangerGhost: { borderColor: `${ST.danger}40` },
  dangerGhostText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: ST.danger },
  primary: { backgroundColor: C.plum.solid },
  primaryText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
