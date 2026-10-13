// Move-a-session sheet — 1:1 with the prototype's CounselRescheduleSheet().
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { formatCounsellingDate } from '../services/counsellingApi';
import { C, FONTS, T } from '../theme';
import type { Counsellor, CounsellingSession, RescheduleCounsellingInput } from '../types';
import { Icon, Sheet, inputStyle } from './atoms';
import { CounselSlotGrid, type SlotValue } from './CounselSlotGrid';

export const CounselRescheduleSheet = ({
  session,
  counsellor,
  insets,
  onClose,
  onSubmit,
}: {
  session: CounsellingSession;
  counsellor: Counsellor;
  insets: EdgeInsets;
  onClose: () => void;
  onSubmit: (input: RescheduleCounsellingInput) => void;
}): JSX.Element => {
  const [slot, setSlot] = useState<SlotValue | null>(null);
  const [note, setNote] = useState('');

  return (
    <Sheet
      title="Move this session"
      sub={`Currently ${formatCounsellingDate(session.date)} · ${session.time} with ${counsellor.name}`}
      tone={C.lilac}
      onClose={onClose}
      insets={insets}
      footer={
        <>
          <Touchable
            accessibilityLabel="Cancel"
            onPress={onClose}
            style={[styles.btn, styles.ghost]}
          >
            <Text style={styles.ghostText}>Cancel</Text>
          </Touchable>
          <Touchable
            accessibilityLabel="Request new time"
            disabled={!slot}
            onPress={() =>
              slot &&
              onSubmit({
                id: session.id,
                date: slot.date,
                time24: slot.time24,
                note: note.trim() || undefined,
              })
            }
            style={[styles.btn, styles.primary, { flex: 1, opacity: slot ? 1 : 0.5 }]}
          >
            <Icon.refresh size={13} color="#fff" />
            <Text style={styles.primaryText}>Request new time</Text>
          </Touchable>
        </>
      }
    >
      <View style={{ gap: 14 }}>
        <CounselSlotGrid
          counsellorId={session.counsellorId}
          counsellorName={counsellor.name}
          value={slot}
          onChange={setSlot}
          onExpire={() => setSlot(null)}
        />
        <View>
          <Text style={styles.label}>Add a note (optional)</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            multiline
            numberOfLines={2}
            placeholder="e.g. Mornings work better for me."
            placeholderTextColor={T.mutedSoft}
            style={[inputStyle, { textAlignVertical: 'top', minHeight: 56 }]}
          />
        </View>
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  label: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 7 },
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
  primary: { backgroundColor: C.plum.solid },
  primaryText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
