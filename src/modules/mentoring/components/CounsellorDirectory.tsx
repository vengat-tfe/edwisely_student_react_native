// Full counsellor directory — search + per-counsellor quick-pick slots or a
// join-waitlist fallback (prototype CounsellorDirectory).
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Touchable } from '@core/components';

import { useCounsellorSlots } from '../hooks/useCounselling';
import { Icon } from '../Icons';
import { C, FONTS, ST, T } from '../theme';
import type { Counsellor, WaitlistEntry } from '../types';
import { Avatar, Card, inputStyle } from './atoms';

const matches = (c: Counsellor, q: string): boolean => {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return (
    c.name.toLowerCase().includes(t) ||
    (c.focusAreas ?? '').toLowerCase().includes(t) ||
    (c.languages ?? '').toLowerCase().includes(t)
  );
};

const DirectoryCard = ({
  counsellor,
  waiting,
  onPick,
  onPickSlot,
  onJoinWaitlist,
}: {
  counsellor: Counsellor;
  waiting?: WaitlistEntry;
  onPick: (id: string) => void;
  onPickSlot: (id: string, date: string, time24: string) => void;
  onJoinWaitlist: (id: string) => void;
}): JSX.Element => {
  const open = counsellor.openSlotsThisWeek ?? 0;
  const next = counsellor.nextOpen;
  const slotsQ = useCounsellorSlots(open > 0 ? counsellor.id : null);
  const firstDay = slotsQ.data?.find((d) => d.slots.some((s) => !s.taken));
  const quickSlots = firstDay?.slots.filter((s) => !s.taken).slice(0, 3) ?? [];

  return (
    <Card>
      <View style={styles.head}>
        <Avatar initials={counsellor.avatar} size={38} from={C.lilac.solid} to={C.lilac.ink} />
        <View style={{ minWidth: 0, flex: 1 }}>
          <Text style={styles.name}>{counsellor.name}</Text>
          {counsellor.title ? <Text style={styles.role}>{counsellor.title}</Text> : null}
        </View>
      </View>
      <Text style={styles.detail}>
        {[counsellor.focusAreas, counsellor.languages ? `Speaks ${counsellor.languages}` : null]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <View style={styles.slotsSection}>
        <View style={styles.availRow}>
          <Icon.calendar size={11} color={T.mutedSoft} />
          <Text style={styles.availText}>
            {open === 0
              ? 'No open slots this week'
              : `${open} open slot${open === 1 ? '' : 's'} this week`}
            {next ? ` · next ${next.day}` : ''}
          </Text>
        </View>
        {open === 0 ? (
          waiting ? (
            <View style={styles.waitingBox}>
              <Icon.check size={12} color={ST.success} />
              <Text style={styles.waitingText}>
                You&apos;re number <Text style={styles.waitingBold}>{waiting.position}</Text> on
                this list
              </Text>
            </View>
          ) : (
            <Touchable
              accessibilityLabel="Join the waitlist"
              onPress={() => onJoinWaitlist(counsellor.id)}
              style={styles.ghostBtnFull}
            >
              <Icon.clock size={12} color={T.ink} />
              <Text style={styles.ghostBtnText}>Join the waitlist</Text>
            </Touchable>
          )
        ) : (
          <>
            <View style={styles.quickRow}>
              {quickSlots.map((s) => (
                <Touchable
                  key={s.time24}
                  accessibilityLabel={s.time}
                  onPress={() => firstDay && onPickSlot(counsellor.id, firstDay.id, s.time24)}
                  style={styles.quickChip}
                >
                  <Text style={styles.quickChipText}>
                    {firstDay?.day} · {s.time}
                  </Text>
                </Touchable>
              ))}
            </View>
            <Touchable
              accessibilityLabel="See all times & request"
              onPress={() => onPick(counsellor.id)}
              style={styles.primaryBtnFull}
            >
              <Icon.calendar size={12} color="#fff" />
              <Text style={styles.primaryBtnText}>See all times &amp; request</Text>
            </Touchable>
          </>
        )}
      </View>
    </Card>
  );
};

export const CounsellorDirectory = ({
  counsellors,
  waitlist,
  onPick,
  onPickSlot,
  onJoinWaitlist,
}: {
  counsellors: Counsellor[];
  waitlist: WaitlistEntry[];
  onPick: (id: string) => void;
  onPickSlot: (id: string, date: string, time24: string) => void;
  onJoinWaitlist: (id: string) => void;
}): JSX.Element => {
  const [q, setQ] = useState('');
  const list = counsellors.filter((c) => matches(c, q));

  return (
    <View style={{ gap: 10 }}>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search name, focus or language…"
        placeholderTextColor={T.mutedSoft}
        style={inputStyle}
      />
      {list.map((c) => (
        <DirectoryCard
          key={c.id}
          counsellor={c}
          waiting={waitlist.find((w) => w.counsellorId === c.id && w.status === 'waiting')}
          onPick={onPick}
          onPickSlot={onPickSlot}
          onJoinWaitlist={onJoinWaitlist}
        />
      ))}
      {list.length === 0 ? (
        <Text style={styles.noMatch}>No counsellor matches &quot;{q}&quot;.</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  name: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  role: { fontSize: 11, color: T.muted, marginTop: 1 },
  detail: { fontSize: 11.5, color: T.muted, marginTop: 9, lineHeight: 17 },
  slotsSection: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: T.lineSoft },
  availRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  availText: { fontSize: 11, color: T.muted },
  waitingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  waitingText: { fontSize: 11.5, color: T.muted },
  waitingBold: { color: T.ink, fontFamily: FONTS.sansBold },
  ghostBtnFull: {
    height: 34,
    width: '100%',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  ghostBtnText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  quickRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 8 },
  quickChip: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  quickChipText: { fontSize: 11.5, fontFamily: FONTS.sansBold, color: T.ink },
  primaryBtnFull: {
    height: 34,
    width: '100%',
    borderRadius: 10,
    backgroundColor: C.plum.solid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
  noMatch: { fontSize: 12.5, color: T.muted },
});
