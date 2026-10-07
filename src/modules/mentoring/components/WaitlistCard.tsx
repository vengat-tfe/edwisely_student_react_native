// A waitlist entry — waiting in queue, or a freed slot being held as an
// offer (prototype WaitlistCard).
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { concernLabel, urgencyMeta } from '../counsellingConstants';
import { Icon } from '../Icons';
import { formatCounsellingDate } from '../services/counsellingApi';
import { C, FONTS, ST, T } from '../theme';
import type { Counsellor, WaitlistEntry } from '../types';
import { Card, Chip } from './atoms';

/** Human "time left" on an offer ("5 hours", "40 minutes"), or `null` once it
 * has actually expired / is unparseable. Minutes below an hour — rounding to
 * whole hours used to turn a still-valid offer with <30 min left into "0" and
 * show it as expired (the backend is the real expiry gate, with a 409). */
const timeLeft = (iso: string): string | null => {
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms) || ms <= 0) return null;
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 1) return `${hours} hour${hours === 1 ? '' : 's'}`;
  const mins = Math.max(1, Math.floor(ms / 60_000));
  return `${mins} minute${mins === 1 ? '' : 's'}`;
};

export const WaitlistCard = ({
  entry,
  counsellor,
  onAccept,
  onDecline,
  onLeave,
}: {
  entry: WaitlistEntry;
  counsellor: Counsellor;
  onAccept: (w: WaitlistEntry) => void;
  onDecline: (w: WaitlistEntry) => void;
  onLeave: (w: WaitlistEntry) => void;
}): JSX.Element => {
  const offered = entry.status === 'offered';
  const um = urgencyMeta(entry.urgency);

  return (
    <Card
      style={{
        borderColor: offered ? `${ST.info}44` : T.line,
        backgroundColor: offered ? ST.infoSoft : T.surface,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 11 }}>
        <View style={[styles.icon, { backgroundColor: offered ? '#fff' : T.chip }]}>
          {offered ? (
            <Icon.calendar size={16} color={ST.info} />
          ) : (
            <Icon.clock size={16} color={T.muted} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>{concernLabel(entry.concern)}</Text>
          <Text style={styles.counsellorName}>{counsellor.name}</Text>
          <View style={styles.chipsRow}>
            {offered ? (
              <Chip
                bg={ST.infoSoft}
                color={ST.info}
                icon={<Icon.check size={10} color={ST.info} />}
              >
                A slot has opened
              </Chip>
            ) : (
              <Chip bg={T.chip} color={T.muted} icon={<Icon.clock size={10} color={T.muted} />}>
                On the list
              </Chip>
            )}
            <Chip bg={um.bg} color={um.fg}>
              {um.label}
            </Chip>
          </View>
        </View>
      </View>

      {offered && entry.offer ? (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.offerText}>
            <Text style={styles.offerBold}>
              {formatCounsellingDate(entry.offer.date)} · {entry.offer.time}
            </Text>{' '}
            has come free and is being held for you.
          </Text>
          {(() => {
            const left = timeLeft(entry.offer.expiresAt);
            return (
              <Text style={styles.offerSub}>
                {left == null
                  ? 'This offer has expired — decline it to keep your place on the list.'
                  : `Yours for the next ${left}. If it doesn't suit, say so and you keep your place.`}
              </Text>
            );
          })()}
          <View style={styles.rowGap7}>
            <Touchable
              accessibilityLabel="Take this slot"
              disabled={timeLeft(entry.offer.expiresAt) == null}
              onPress={() => onAccept(entry)}
              style={[
                styles.smallBtn,
                styles.smallBtnPrimary,
                { flex: 1, opacity: timeLeft(entry.offer.expiresAt) == null ? 0.5 : 1 },
              ]}
            >
              <Icon.check size={12} color="#fff" />
              <Text style={styles.smallBtnPrimaryText}>Take this slot</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Not this one"
              onPress={() => onDecline(entry)}
              style={[styles.smallBtn, styles.smallBtnGhost]}
            >
              <Text style={styles.smallBtnGhostText}>Not this one</Text>
            </Touchable>
          </View>
        </View>
      ) : (
        <View style={{ marginTop: 9 }}>
          <View style={styles.waitMetaRow}>
            <View style={styles.metaItem}>
              <Icon.list size={11} color={T.mutedSoft} />
              <Text style={styles.waitMetaText}>
                Number <Text style={styles.waitMetaBold}>{entry.position}</Text> in the queue
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Icon.clock size={11} color={T.mutedSoft} />
              <Text style={styles.waitMetaText}>Joined {entry.joinedOn}</Text>
            </View>
          </View>
          {entry.note ? (
            <Text style={styles.youSaid}>
              <Text style={styles.youSaidLabel}>You said: </Text>
              {entry.note}
            </Text>
          ) : null}
          <Text style={styles.waitNote}>
            Position can change — someone in more urgent need may be seen first. That isn&apos;t a
            judgement about you.
          </Text>
          <Touchable
            accessibilityLabel="Leave the list"
            onPress={() => onLeave(entry)}
            style={[styles.smallBtn, styles.smallBtnGhost, styles.leaveBtn]}
          >
            <Icon.x size={12} color={T.ink} />
            <Text style={styles.smallBtnGhostText}>Leave the list</Text>
          </Touchable>
        </View>
      )}
    </Card>
  );
};

const styles = StyleSheet.create({
  youSaid: { fontSize: 12, lineHeight: 18, color: T.muted, marginTop: 6 },
  youSaidLabel: { fontFamily: FONTS.sansSemibold, color: T.ink },
  icon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  counsellorName: { fontSize: 11.5, color: T.muted, marginTop: 3 },
  chipsRow: { flexDirection: 'row', gap: 5, marginTop: 7, flexWrap: 'wrap' },
  offerText: { fontSize: 12.5, color: T.ink, lineHeight: 19 },
  offerBold: { fontFamily: FONTS.sansBold },
  offerSub: { fontSize: 11.5, color: T.muted, marginTop: 4, lineHeight: 17 },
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
  waitMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  waitMetaText: { fontSize: 11.5, color: T.muted },
  waitMetaBold: { color: T.ink, fontFamily: FONTS.sansBold },
  waitNote: { fontSize: 11, color: T.mutedSoft, marginTop: 7, lineHeight: 16 },
  leaveBtn: { marginTop: 9, width: '100%' },
});
