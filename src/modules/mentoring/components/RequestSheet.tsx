// Request-a-1:1 sheet — 1:1 with the prototype's RequestSheet().
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import type { MentorSlotDay, RequestMeetingInput, SlotSelection } from '../types';
import { C, FONTS, T } from '../theme';
import { slotLabel } from '../services/mentoringApi';
import { Icon, Sheet, inputStyle } from './atoms';
import { SlotPicker } from './SlotPicker';

export const RequestSheet = ({
  mentorLast,
  slots,
  insets,
  onClose,
  onSubmit,
}: {
  mentorLast: string;
  slots: MentorSlotDay[];
  insets: EdgeInsets;
  onClose: () => void;
  onSubmit: (input: RequestMeetingInput) => void;
}): JSX.Element => {
  const [reason, setReason] = useState('');
  const [sel, setSel] = useState<SlotSelection | null>(null);
  const ok = Boolean(reason.trim()) && Boolean(sel);

  return (
    <Sheet
      title="Request a 1:1"
      sub={`With Dr. ${mentorLast}`}
      onClose={onClose}
      insets={insets}
      footer={
        <>
          <Touchable
            accessibilityLabel="Cancel"
            onPress={onClose}
            style={[styles.btn, styles.ghost, { flex: 1 }]}
          >
            <Text style={styles.ghostText}>Cancel</Text>
          </Touchable>
          <Touchable
            accessibilityLabel="Send request"
            disabled={!ok}
            onPress={() => ok && sel && onSubmit({ reason: reason.trim(), sel })}
            style={[styles.btn, styles.primary, { flex: 1, opacity: ok ? 1 : 0.5 }]}
          >
            <Icon.send size={13} color="#fff" />
            <Text style={styles.primaryText}>Send request</Text>
          </Touchable>
        </>
      }
    >
      <Text style={styles.label}>What would you like to discuss?</Text>
      <TextInput
        autoFocus
        value={reason}
        onChangeText={setReason}
        multiline
        numberOfLines={3}
        placeholder="e.g. Review my GSoC proposal and plan system-design prep."
        placeholderTextColor={T.mutedSoft}
        style={[inputStyle, { textAlignVertical: 'top', minHeight: 74 }]}
      />

      <Text style={[styles.label, { marginTop: 16 }]}>When works for you?</Text>
      <SlotPicker sel={sel} onSel={setSel} slots={slots} mentorLast={mentorLast} />

      <View style={styles.infoBox}>
        <Text style={styles.infoText}>
          Your mentor confirms the final time.{' '}
          {sel ? (
            <>
              You picked: <Text style={styles.infoStrong}>{slotLabel(sel)}</Text>.
            </>
          ) : (
            'Pick a window or a specific slot.'
          )}{' '}
          It shows under <Text style={styles.infoStrong}>Upcoming</Text> until confirmed.
        </Text>
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  label: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  infoBox: {
    fontSize: 11.5,
    marginTop: 16,
    backgroundColor: C.plum.soft,
    borderWidth: 1,
    borderColor: `${C.plum.solid}33`,
    borderRadius: 11,
    padding: 13,
  },
  infoText: { fontSize: 11.5, color: T.muted, lineHeight: 18 },
  infoStrong: { color: T.ink, fontFamily: FONTS.sansBold },
  btn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  primary: { backgroundColor: C.plum.solid },
  primaryText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
  ghost: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface },
  ghostText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
});
