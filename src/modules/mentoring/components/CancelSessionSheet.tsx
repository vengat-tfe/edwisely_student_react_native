// Cancel-a-session sheet — 1:1 with the prototype's CancelSessionSheet().
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { formatCounsellingDate } from '../services/counsellingApi';
import { C, FONTS, ST, T } from '../theme';
import type { Counsellor, CounsellingSession } from '../types';
import { Icon, Sheet, inputStyle } from './atoms';

export const CancelSessionSheet = ({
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
  onSubmit: (session: CounsellingSession, reason: string) => void;
}): JSX.Element => {
  const [reason, setReason] = useState('');

  return (
    <Sheet
      title="Cancel this session"
      sub={`${formatCounsellingDate(session.date)} · ${session.time} with ${counsellor.name}`}
      tone={C.lilac}
      onClose={onClose}
      insets={insets}
      footer={
        <>
          <Touchable
            accessibilityLabel="Keep it"
            onPress={onClose}
            style={[styles.btn, styles.ghost]}
          >
            <Text style={styles.ghostText}>Keep it</Text>
          </Touchable>
          <Touchable
            accessibilityLabel="Cancel session"
            onPress={() => onSubmit(session, reason.trim())}
            style={[styles.btn, styles.danger, { flex: 1 }]}
          >
            <Icon.calX size={13} color="#fff" />
            <Text style={styles.dangerText}>Cancel session</Text>
          </Touchable>
        </>
      }
    >
      <View style={{ gap: 14 }}>
        <View style={styles.warningBox}>
          <Text style={styles.warningText}>
            Cancelling frees the slot for another student. You can request a new session any time —
            no limit, and no note goes on your record.
          </Text>
        </View>
        <View>
          <Text style={styles.label}>Reason (optional)</Text>
          <TextInput
            autoFocus
            value={reason}
            onChangeText={setReason}
            multiline
            numberOfLines={2}
            placeholder="e.g. I have a lab at that time."
            placeholderTextColor={T.mutedSoft}
            style={[inputStyle, { textAlignVertical: 'top', minHeight: 56 }]}
          />
        </View>
        <Text style={styles.footNote}>
          Rather move it than cancel? Close this and choose{' '}
          <Text style={styles.bold}>Reschedule</Text>.
        </Text>
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  warningBox: {
    backgroundColor: ST.warningSoft,
    borderWidth: 1,
    borderColor: `${ST.warning}33`,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  warningText: { fontSize: 12, color: T.muted, lineHeight: 18 },
  label: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 7 },
  footNote: { fontSize: 12, color: T.muted, lineHeight: 18 },
  bold: { color: T.ink, fontFamily: FONTS.sansBold },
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
  danger: { backgroundColor: ST.danger },
  dangerText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
});
