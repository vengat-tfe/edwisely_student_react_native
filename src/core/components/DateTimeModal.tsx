// Cross-platform date / time picker.
//
// ⚠️ PLATFORM: the native @react-native-community/datetimepicker behaves very
// differently per OS, which is why ad-hoc inline usage "doesn't work on iOS":
//   • Android shows a modal DIALOG and fires onChange ONCE (type 'set'/'dismissed'),
//     auto-closing itself. Rendering the picker directly is correct there.
//   • iOS keeps the spinner MOUNTED and fires onChange on every wheel move. The
//     common bug is closing on the first onChange (the value never settles). Here we
//     host the iOS spinner in a bottom sheet with explicit Cancel / Done and commit
//     only on Done.
// One component, identical contract on both platforms: controlled `visible`, resolves
// via onConfirm(date) or onCancel().
import { useEffect, useState } from 'react';
import { Keyboard, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';

import { useTheme } from '@core/theme';

import { Touchable } from './Touchable';

interface DateTimeModalProps {
  visible: boolean;
  mode: 'date' | 'time';
  value: Date;
  minimumDate?: Date;
  maximumDate?: Date;
  onConfirm: (date: Date) => void;
  onCancel: () => void;
}

export const DateTimeModal = ({
  visible,
  mode,
  value,
  minimumDate,
  maximumDate,
  onConfirm,
  onCancel,
}: DateTimeModalProps): JSX.Element | null => {
  const theme = useTheme();
  // iOS only: the in-progress wheel value, committed on Done. Seed it ONLY when the
  // picker opens — NOT on every `value` change. Parents typically pass a freshly
  // built Date each render, so depending on `value` here would reset the user's
  // selection on any unrelated re-render while the spinner is open.
  const [temp, setTemp] = useState(value);
  // iOS only: gate the native Modal until the keyboard has hidden (see effect). Android
  // renders the picker immediately (no modal-presentation race), so it starts ready.
  const [ready, setReady] = useState(Platform.OS !== 'ios');
  useEffect(() => {
    if (!visible) {
      setReady(Platform.OS !== 'ios');
      return undefined;
    }
    setTemp(value);
    // iOS: presenting the picker's native Modal in the SAME frame as the keyboard
    // dismissal is swallowed by UIKit → the sheet never appears (the reported
    // "time picker doesn't open on iOS", because the add-task input is focused when you
    // tap the field). If the keyboard is up, dismiss it and wait for it to FINISH hiding
    // before mounting the Modal; a fallback timer covers a missed event. Android is fine.
    if (Platform.OS !== 'ios' || !Keyboard.isVisible()) {
      setReady(true);
      return undefined;
    }
    setReady(false);
    const open = (): void => setReady(true);
    const sub = Keyboard.addListener('keyboardDidHide', open);
    const timer = setTimeout(open, 400);
    Keyboard.dismiss();
    return () => {
      sub.remove();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  if (Platform.OS !== 'ios') {
    // Android: native dialog; resolves on its single onChange. Use the snapshot so a
    // background re-render of the host can't reset the open dialog.
    return (
      <DateTimePicker
        value={temp}
        mode={mode}
        is24Hour={false}
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onChange={(e: DateTimePickerEvent, d?: Date) => {
          if (e.type === 'set' && d) onConfirm(d);
          else onCancel();
        }}
      />
    );
  }

  // iOS: don't mount the Modal until the keyboard is fully gone (see effect) — presenting
  // it mid-dismissal is swallowed and the sheet never appears.
  if (!ready) return null;

  // iOS: bottom-sheet in a native Modal so it overlays the whole screen no matter
  // where it's mounted (inline panel, inside another modal, etc.) — with a spinner
  // and explicit Cancel / Done (commit only on Done).
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <Touchable accessibilityLabel="Dismiss" onPress={onCancel} style={styles.backdrop}>
          <View style={styles.backdrop} />
        </Touchable>
        <View style={[styles.sheet, { backgroundColor: theme.colors.surface }]}>
          <View style={[styles.bar, { borderBottomColor: theme.colors.border }]}>
            <Touchable accessibilityLabel="Cancel" onPress={onCancel} style={styles.barBtn}>
              <Text style={[styles.barText, { color: theme.colors.textMuted }]}>Cancel</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Done"
              onPress={() => onConfirm(temp)}
              style={styles.barBtn}
            >
              <Text style={[styles.barText, styles.done, { color: theme.colors.primary }]}>
                Done
              </Text>
            </Touchable>
          </View>
          <DateTimePicker
            value={temp}
            mode={mode}
            display="spinner"
            is24Hour={false}
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            // The iOS spinner defaulted to the DEVICE appearance, so a light-themed app on a
            // dark-mode phone rendered light wheel text on the light sheet — a "grey scrollbar
            // with no values" (MOB_016). Pin it to the app theme + an explicit contrasting
            // text colour so the values are always visible.
            themeVariant={theme.mode}
            textColor={theme.colors.text}
            onChange={(_e, d?: Date) => {
              if (d) setTemp(d);
            }}
            style={styles.picker}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  backdrop: { flex: 1 },
  sheet: { borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingBottom: 24 },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  barBtn: { paddingVertical: 6, paddingHorizontal: 10 },
  barText: { fontSize: 15 },
  done: { fontWeight: '600' },
  picker: { height: 210 },
});
