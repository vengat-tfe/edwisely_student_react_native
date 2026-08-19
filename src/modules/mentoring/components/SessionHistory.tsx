// Past-sessions search + filter chips + "show more" pagination (prototype
// SessionHistory) — reuses SessionCard for each row.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Touchable } from '@core/components';

import { concernLabel } from '../counsellingConstants';
import { formatCounsellingDate } from '../services/counsellingApi';
import { C, FONTS, T } from '../theme';
import type { Counsellor, CounsellingSession } from '../types';
import { inputStyle } from './atoms';
import { SessionCard } from './SessionCard';

type FilterKey = 'all' | 'completed' | 'cancelled' | 'shared';
const FILTERS: { k: FilterKey; l: string }[] = [
  { k: 'all', l: 'All' },
  { k: 'completed', l: 'Attended' },
  { k: 'cancelled', l: 'Cancelled' },
  { k: 'shared', l: 'With takeaways' },
];

const PAGE_SIZE = 3;

export const SessionHistory = ({
  sessions,
  counsellors,
  onOpen,
  onReschedule,
  onCancel,
  onPhq,
  onAcceptTime,
  onDeclineTime,
}: {
  sessions: CounsellingSession[];
  counsellors: Counsellor[];
  onOpen: (s: CounsellingSession) => void;
  onReschedule: (s: CounsellingSession) => void;
  onCancel: (s: CounsellingSession) => void;
  onPhq: (s: CounsellingSession) => void;
  onAcceptTime: (s: CounsellingSession) => void;
  onDeclineTime: (s: CounsellingSession) => void;
}): JSX.Element => {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [shown, setShown] = useState(PAGE_SIZE);

  const matchesFilter = (s: CounsellingSession): boolean => {
    const t = q.trim().toLowerCase();
    if (
      t &&
      !(
        concernLabel(s.concern).toLowerCase().includes(t) ||
        (s.note ?? '').toLowerCase().includes(t) ||
        formatCounsellingDate(s.date).toLowerCase().includes(t)
      )
    ) {
      return false;
    }
    if (filter === 'completed') return s.status === 'completed';
    if (filter === 'cancelled') return s.status === 'cancelled';
    if (filter === 'shared') return !!s.outcomeShared;
    return true;
  };
  const list = sessions.filter(matchesFilter);
  const countFor = (k: FilterKey): number =>
    sessions.filter((s) =>
      k === 'all' ? true : k === 'shared' ? !!s.outcomeShared : s.status === k,
    ).length;

  const counsellorFor = (id: string): Counsellor =>
    counsellors.find((c) => c.id === id) ?? {
      id,
      name: 'Counsellor',
      avatar: '?',
      title: null,
      focusAreas: null,
      languages: null,
      location: null,
    };

  return (
    <View style={{ gap: 10 }}>
      <TextInput
        value={q}
        onChangeText={(v) => {
          setQ(v);
          setShown(PAGE_SIZE);
        }}
        placeholder="Search your sessions…"
        placeholderTextColor={T.mutedSoft}
        style={inputStyle}
      />
      <View style={styles.filterRow}>
        {FILTERS.map((f) => {
          const on = filter === f.k;
          const n = countFor(f.k);
          return (
            <Touchable
              key={f.k}
              accessibilityLabel={f.l}
              onPress={() => {
                setFilter(f.k);
                setShown(PAGE_SIZE);
              }}
              style={[
                styles.filterChip,
                {
                  borderColor: on ? C.plum.solid : T.line,
                  backgroundColor: on ? C.plum.soft : T.surface,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  {
                    color: on ? C.plum.ink : T.muted,
                    fontFamily: on ? FONTS.sansBold : FONTS.sansSemibold,
                  },
                ]}
              >
                {f.l}
              </Text>
              {n > 0 ? <Text style={styles.filterChipCount}>{n}</Text> : null}
            </Touchable>
          );
        })}
      </View>
      {list.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No sessions match this view.</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {list.slice(0, shown).map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              counsellor={counsellorFor(s.counsellorId)}
              onOpen={onOpen}
              onReschedule={onReschedule}
              onCancel={onCancel}
              onPhq={onPhq}
              onAcceptTime={onAcceptTime}
              onDeclineTime={onDeclineTime}
            />
          ))}
        </View>
      )}
      {list.length > shown ? (
        <Touchable
          accessibilityLabel="Show more"
          onPress={() => setShown(shown + PAGE_SIZE)}
          style={styles.showMoreBtn}
        >
          <Text style={styles.showMoreText}>
            Show more{' '}
            <Text style={styles.showMoreCount}>
              {shown} / {list.length}
            </Text>
          </Text>
        </Touchable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  filterChipText: { fontSize: 11.5 },
  filterChipCount: { fontFamily: FONTS.mono, fontSize: 10, color: T.muted },
  emptyBox: {
    paddingVertical: 20,
    paddingHorizontal: 14,
    alignItems: 'center',
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 14,
  },
  emptyText: { color: T.muted, fontSize: 12.5 },
  showMoreBtn: {
    height: 36,
    width: '100%',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  showMoreText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  showMoreCount: { fontFamily: FONTS.mono, fontSize: 11, color: T.muted },
});
