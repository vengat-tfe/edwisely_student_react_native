// Reschedule-request sheet — 1:1 with the prototype's RescheduleSheet().
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import type { Meeting, MentorSlotDay, SlotSelection } from '../types';
import { C, FONTS, T } from '../theme';
import { slotLabel } from '../services/mentoringApi';
import { Icon, Sheet, inputStyle } from './atoms';
import { SlotPicker } from './SlotPicker';

export const RescheduleSheet = ({
  meeting,
  mentorLast,
  slots,
  insets,
  onClose,
  onSubmit,
}: {
  meeting: Meeting;
  mentorLast: string;
  slots: MentorSlotDay[];
  insets: EdgeInsets;
  onClose: () => void;
  onSubmit: (meeting: Meeting, sel: SlotSelection, note: string) => void;
}): JSX.Element => {
  const [sel, setSel] = useState<SlotSelection | null>(null);
  const [note, setNote] = useState('');

  return (
    <Sheet
      title="Request a new time"
      sub={meeting.title}
      tone={C.lilac}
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
            disabled={!sel}
            onPress={() => sel && onSubmit(meeting, sel, note.trim())}
            style={[styles.btn, styles.primary, { flex: 1, opacity: sel ? 1 : 0.5 }]}
          >
            <Icon.refresh size={13} color="#fff" />
            <Text style={styles.primaryText}>Send request</Text>
          </Touchable>
        </>
      }
    >
      <View style={styles.currentBox}>
        <Text style={styles.currentText}>
          Currently set for <Text style={styles.currentStrong}>{meeting.when}</Text>
          {meeting.where ? ` · ${meeting.where}` : ''}. Pick a time that works better for you.
        </Text>
      </View>

      <Text style={styles.label}>Choose a new time</Text>
      <SlotPicker sel={sel} onSel={setSel} slots={slots} mentorLast={mentorLast} />

      <Text style={[styles.label, { marginTop: 16 }]}>Add a note (optional)</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        multiline
        numberOfLines={2}
        placeholder="e.g. I have a lab during the current slot."
        placeholderTextColor={T.mutedSoft}
        style={[inputStyle, { textAlignVertical: 'top', minHeight: 52 }]}
      />

      <View style={styles.infoBox}>
        <Text style={styles.infoText}>
          {sel ? (
            <>
              Requesting: <Text style={styles.infoStrong}>{slotLabel(sel)}</Text>.{' '}
            </>
          ) : null}
          Your mentor will confirm — the meeting shows as{' '}
          <Text style={styles.infoStrong}>Requested</Text> until then.
        </Text>
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  currentBox: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 16,
  },
  currentText: { fontSize: 12, color: T.muted, lineHeight: 18 },
  currentStrong: { color: T.ink, fontFamily: FONTS.sansBold },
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
    backgroundColor: C.lilac.soft,
    borderWidth: 1,
    borderColor: `${C.lilac.solid}33`,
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
