// Day-chips + time-slot grid for a counsellor's real open availability
// (prototype CounselSlotGrid), backed by GET .../counsellors/:id/slots.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Loader, Touchable } from '@core/components';

import { useCounsellorSlots } from '../hooks/useCounselling';
import { Icon } from '../Icons';
import { C, FONTS, T } from '../theme';
import type { CounselSlotDay } from '../types';

export interface SlotValue {
  date: string;
  time24: string;
  /** Display label ("2:00 PM") captured at selection time, so callers that
   * only hold onto the selected SlotValue (e.g. a review step) don't need to
   * re-fetch the slot list just to show it back to the user. */
  time: string;
}

/** "Mon · 5 Aug" -> "Mon 5" — a shorter label for the day chip; the full
 * string still appears as the section heading below the chip row. */
const shortDayLabel = (day: string): string => {
  const [weekday, rest] = day.split(' · ');
  const dayNum = rest?.split(' ')[0];
  return weekday && dayNum ? `${weekday} ${dayNum}` : day;
};

// Stable reference for the "no data yet" fallback — `slotsQ.data ?? []` would
// otherwise create a brand-new array every render while the query is pending,
// which would make the effect below re-run on every render (unstable dep).
const EMPTY_DAYS: CounselSlotDay[] = [];

export const CounselSlotGrid = ({
  counsellorId,
  counsellorName,
  value,
  onChange,
  autoSelect,
}: {
  counsellorId: string;
  counsellorName: string;
  value: SlotValue | null;
  onChange: (slot: SlotValue) => void;
  /** A {date, time24} to pre-select once the real slot list loads (e.g. a
   * quick-pick tap in the directory, before this grid has any data of its
   * own to resolve a display label from). Only applied once, while `value`
   * is still empty. */
  autoSelect?: { date: string; time24: string };
}): JSX.Element => {
  const slotsQ = useCounsellorSlots(counsellorId);
  const days = slotsQ.data ?? EMPTY_DAYS;
  const firstDayId = days[0]?.id ?? null;
  const [dayId, setDayId] = useState<string | null>(null);

  useEffect(() => {
    setDayId(firstDayId);
    // Only reset the selected day when the counsellor changes or the actual
    // first day on offer shifts (e.g. a refetch rolls the window forward) —
    // `days.length` alone would miss that shift when the count stays the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counsellorId, firstDayId]);

  useEffect(() => {
    if (!autoSelect || value) return;
    const day = days.find((d) => d.id === autoSelect.date);
    const slot = day?.slots.find((s) => s.time24 === autoSelect.time24 && !s.taken);
    if (day && slot) {
      setDayId(day.id);
      onChange({ date: day.id, time24: slot.time24, time: slot.time });
    }
    // Only react to the slot data arriving — `value`/`onChange` intentionally
    // excluded so this doesn't loop once the caller sets `value` from here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, autoSelect]);

  if (slotsQ.isPending) {
    return (
      <View style={styles.loading}>
        <Loader label="Loading available times…" color={C.plum.solid} />
      </View>
    );
  }
  if (days.length === 0) {
    return <Text style={styles.empty}>No open slots in the next couple of weeks.</Text>;
  }

  const day: CounselSlotDay = days.find((d) => d.id === dayId) ?? days[0]!;
  const openN = (d: CounselSlotDay): number => d.slots.filter((s) => !s.taken).length;

  return (
    <View style={{ gap: 11 }}>
      <View style={styles.introRow}>
        <Icon.calendar size={12} color={T.mutedSoft} />
        <Text style={styles.introText}>Open slots · {counsellorName}</Text>
      </View>
      <View style={styles.dayScroller}>
        {days.map((d) => {
          const on = d.id === dayId;
          const n = openN(d);
          const full = n === 0;
          return (
            <Touchable
              key={d.id}
              accessibilityLabel={d.day}
              disabled={full}
              onPress={() => setDayId(d.id)}
              style={[
                styles.dayChip,
                {
                  borderColor: on ? C.plum.solid : T.line,
                  backgroundColor: on ? C.plum.soft : T.surface,
                  opacity: full ? 0.55 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.dayChipLabel,
                  { fontFamily: on ? FONTS.sansBold : FONTS.sansSemibold, color: T.ink },
                ]}
              >
                {shortDayLabel(d.day)}
              </Text>
              <Text
                style={[
                  styles.dayChipCount,
                  { color: full ? T.mutedSoft : on ? C.plum.solid : T.muted },
                ]}
              >
                {full ? 'full' : `${n} open`}
              </Text>
            </Touchable>
          );
        })}
      </View>
      <View>
        <Text style={styles.dayHeading}>{day.day}</Text>
        <View style={styles.slotWrap}>
          {day.slots.map((s) => {
            const on = value?.date === day.id && value?.time24 === s.time24;
            return (
              <Touchable
                key={s.time24}
                accessibilityLabel={s.time}
                disabled={s.taken}
                onPress={() => onChange({ date: day.id, time24: s.time24, time: s.time })}
                style={[
                  styles.slot,
                  {
                    borderColor: on ? C.plum.solid : T.line,
                    backgroundColor: on ? C.plum.soft : s.taken ? T.surfaceAlt : T.surface,
                  },
                ]}
              >
                {on ? <Icon.check size={12} color={C.plum.solid} /> : null}
                <Text
                  style={[
                    styles.slotText,
                    {
                      color: s.taken ? T.mutedSoft : on ? C.plum.ink : T.ink,
                      fontFamily: on ? FONTS.sansBold : FONTS.sansSemibold,
                      textDecorationLine: s.taken ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {s.time}
                </Text>
                {s.taken ? <Text style={styles.takenLabel}>taken</Text> : null}
              </Touchable>
            );
          })}
        </View>
      </View>
      <Text style={styles.footNote}>
        {counsellorName} confirms it — until then it shows as{' '}
        <Text style={styles.footNoteBold}>Requested</Text>.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  loading: { paddingVertical: 24, alignItems: 'center' },
  empty: { fontSize: 12.5, color: T.mutedSoft },
  introRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  introText: { fontSize: 11.5, color: T.muted },
  dayScroller: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  dayChip: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    minWidth: 72,
  },
  dayChipLabel: { fontSize: 12 },
  dayChipCount: { fontFamily: FONTS.mono, fontSize: 10, marginTop: 2 },
  dayHeading: { fontSize: 11.5, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 7 },
  slotWrap: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  slot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 13,
  },
  slotText: { fontSize: 12.5 },
  takenLabel: { fontSize: 10.5, fontFamily: FONTS.sansSemibold, color: T.mutedSoft },
  footNote: { fontSize: 11, color: T.mutedSoft, lineHeight: 16 },
  footNoteBold: { color: T.ink, fontFamily: FONTS.sansBold },
});
