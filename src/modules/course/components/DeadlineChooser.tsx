// Inline "set your target deadline" panel shown under a task when planning.
// Quick options + a native date picker (prototype used <input type="date">).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DateTimeModal, Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, PRIMARY, T } from '../theme';

const QUICK = ['Today', 'Tomorrow', 'This weekend'];

export const DeadlineChooser = ({
  onPick,
  onCancel,
}: {
  /** Quick label ("Today"/"Tomorrow"/"This weekend") — or a display label + the raw Date. */
  onPick: (label: string, date?: Date) => void;
  onCancel: () => void;
}): JSX.Element => {
  const [showPicker, setShowPicker] = useState(false);

  return (
    <View style={styles.panel}>
      <Text style={styles.label}>Set your target deadline</Text>
      <View style={styles.row}>
        {QUICK.map((q) => (
          <Touchable key={q} accessibilityLabel={q} onPress={() => onPick(q)} style={styles.opt}>
            <Text style={styles.optText}>{q}</Text>
          </Touchable>
        ))}
        <Touchable
          accessibilityLabel="Pick a date"
          onPress={() => setShowPicker(true)}
          style={styles.opt}
        >
          <Icon.calendar size={12} color={T.muted} />
          <Text style={styles.optText}>Pick date</Text>
        </Touchable>
        <Touchable accessibilityLabel="Cancel" onPress={onCancel} style={styles.cancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Touchable>
      </View>
      <DateTimeModal
        visible={showPicker}
        mode="date"
        value={new Date()}
        // SGC-38: a deadline can't be in the past — block earlier days in the picker.
        minimumDate={new Date()}
        onConfirm={(date) => {
          setShowPicker(false);
          onPick(
            date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
            date,
          );
        }}
        onCancel={() => setShowPicker(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    marginTop: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: `${PRIMARY}55`,
    gap: 9,
  },
  label: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  optText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  cancel: { marginLeft: 'auto', paddingVertical: 6, paddingHorizontal: 4 },
  cancelText: { fontSize: 12, color: T.muted, fontFamily: FONTS.sans },
});
