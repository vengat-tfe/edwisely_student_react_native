// Preferred-window / pick-a-slot control — 1:1 with the prototype's SlotPicker().
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import type { MentorSlotDay, SlotSelection } from '../types';
import { C, FONTS, T } from '../theme';
import { Icon } from './atoms';

const WINDOWS = ['This week', 'Next week', 'In 2 weeks', "I'm flexible"];

export const SlotPicker = ({
  sel,
  onSel,
  slots,
  mentorLast,
}: {
  sel: SlotSelection | null;
  onSel: (sel: SlotSelection) => void;
  slots: MentorSlotDay[];
  mentorLast: string;
}): JSX.Element => {
  const [mode, setMode] = useState<'window' | 'slot'>('window');

  return (
    <View>
      <View style={styles.segmented}>
        {(
          [
            ['window', 'Preferred window'],
            ['slot', 'Pick a slot'],
          ] as const
        ).map(([k, label]) => {
          const on = mode === k;
          return (
            <Touchable
              key={k}
              accessibilityLabel={label}
              onPress={() => setMode(k)}
              style={[styles.segItem, on ? styles.segItemOn : null]}
            >
              <Text
                style={[
                  styles.segItemText,
                  {
                    color: on ? T.ink : T.muted,
                    fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                  },
                ]}
              >
                {label}
              </Text>
            </Touchable>
          );
        })}
      </View>

      {mode === 'window' ? (
        <View style={styles.windowRow}>
          {WINDOWS.map((w) => {
            const on = sel?.mode === 'window' && sel.window === w;
            return (
              <Touchable
                key={w}
                accessibilityLabel={w}
                onPress={() => onSel({ mode: 'window', window: w })}
                style={[
                  styles.windowChip,
                  {
                    borderColor: on ? C.plum.solid : T.line,
                    backgroundColor: on ? C.plum.soft : T.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.windowChipText,
                    {
                      color: on ? C.plum.ink : T.muted,
                      fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
                    },
                  ]}
                >
                  {w}
                </Text>
              </Touchable>
            );
          })}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <View style={styles.slotHint}>
            <Icon.calendar size={12} color={T.mutedSoft} />
            <Text style={styles.slotHintText}>
              Open slots from Dr. {mentorLast}&apos;s calendar
            </Text>
          </View>
          {slots.length === 0 ? (
            <Text style={styles.footNote}>
              Dr. {mentorLast} hasn&apos;t opened any slots yet. Switch to{' '}
              <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>Preferred window</Text>{' '}
              instead.
            </Text>
          ) : null}
          {slots.map((d) => (
            <View key={d.id}>
              <Text style={styles.dayLabel}>{d.day}</Text>
              <View style={styles.slotsRow}>
                {d.slots.map((s) => {
                  const on = sel?.mode === 'slot' && sel.slotId === s.id;
                  return (
                    <Touchable
                      key={s.id}
                      accessibilityLabel={s.time}
                      onPress={() =>
                        onSel({ mode: 'slot', slotId: s.id, day: d.day, time: s.time })
                      }
                      style={[
                        styles.slotBtn,
                        {
                          borderColor: on ? C.plum.solid : T.line,
                          backgroundColor: on ? C.plum.soft : T.surface,
                        },
                      ]}
                    >
                      {on ? <Icon.check size={12} color={C.plum.solid} /> : null}
                      <Text
                        style={[
                          styles.slotBtnText,
                          {
                            color: on ? C.plum.ink : T.ink,
                            fontFamily: on ? FONTS.sansBold : FONTS.sansSemibold,
                          },
                        ]}
                      >
                        {s.time}
                      </Text>
                    </Touchable>
                  );
                })}
              </View>
            </View>
          ))}
          <Text style={styles.footNote}>
            Don&apos;t see a time that works? Switch to{' '}
            <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>Preferred window</Text> and
            your mentor will suggest options.
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    gap: 4,
    padding: 3,
    borderRadius: 10,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    marginBottom: 12,
    alignSelf: 'flex-start',
  },
  segItem: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 7 },
  segItemOn: {
    backgroundColor: T.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  segItemText: { fontSize: 12 },
  windowRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  windowChip: { borderWidth: 1.5, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  windowChipText: { fontSize: 12.5 },
  slotHint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  slotHintText: { fontSize: 11, color: T.muted },
  dayLabel: { fontSize: 11.5, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 6 },
  slotsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  slotBtn: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slotBtnText: { fontSize: 12.5 },
  footNote: { fontSize: 10.5, color: T.mutedSoft },
});
