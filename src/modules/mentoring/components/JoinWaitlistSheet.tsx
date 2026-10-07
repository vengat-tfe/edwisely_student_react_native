// Join-the-waitlist sheet — 1:1 with the prototype's JoinWaitlistSheet().
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { CONCERN_TYPES, URGENCY_LEVELS } from '../counsellingConstants';
import { C, FONTS, T } from '../theme';
import type { ConcernType, Counsellor, JoinWaitlistInput, UrgencyLevel } from '../types';
import { Icon, Sheet, inputStyle } from './atoms';
import { ConfidentialNote } from './ConfidentialNote';

export const JoinWaitlistSheet = ({
  counsellor,
  insets,
  onClose,
  onSubmit,
}: {
  counsellor: Counsellor;
  insets: EdgeInsets;
  onClose: () => void;
  onSubmit: (input: JoinWaitlistInput) => void;
}): JSX.Element => {
  const [concern, setConcern] = useState<ConcernType | null>(null);
  const [urgency, setUrgency] = useState<UrgencyLevel>('routine');
  const [note, setNote] = useState('');
  const ok = !!concern;

  return (
    <Sheet
      title="Join the waitlist"
      sub={`${counsellor.name} has no open slots this week`}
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
            accessibilityLabel="Join the list"
            disabled={!ok}
            onPress={() =>
              ok &&
              concern &&
              onSubmit({
                counsellorId: counsellor.id,
                concern,
                urgency,
                note: note.trim() || undefined,
              })
            }
            style={[styles.btn, styles.primary, { flex: 1, opacity: ok ? 1 : 0.5 }]}
          >
            <Icon.clock size={13} color="#fff" />
            <Text style={styles.primaryText}>Join the list</Text>
          </Touchable>
        </>
      }
    >
      <View style={{ gap: 14 }}>
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            You&apos;ll be told as soon as a slot frees up, and you get first refusal before it goes
            back on the calendar. The list is ordered by how urgent things are and how long people
            have been waiting — never by who asked most recently.
          </Text>
        </View>
        <View>
          <Text style={styles.label}>What would you like to talk about?</Text>
          <View style={styles.concernGrid}>
            {CONCERN_TYPES.map((ct) => {
              const on = concern === ct.id;
              const CI = Icon[ct.icon];
              return (
                <Touchable
                  key={ct.id}
                  accessibilityLabel={ct.label}
                  onPress={() => setConcern(ct.id)}
                  style={[
                    styles.concernCard,
                    {
                      borderColor: on ? C.plum.solid : T.line,
                      backgroundColor: on ? C.plum.soft : T.surface,
                    },
                  ]}
                >
                  <CI size={14} color={on ? C.plum.solid : T.muted} />
                  <Text style={[styles.concernLabel, { color: on ? C.plum.ink : T.ink }]}>
                    {ct.label}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        </View>
        <View>
          <Text style={styles.label}>How soon?</Text>
          <View style={{ gap: 7 }}>
            {URGENCY_LEVELS.map((u) => {
              const on = urgency === u.id;
              return (
                <Touchable
                  key={u.id}
                  accessibilityLabel={u.label}
                  onPress={() => setUrgency(u.id)}
                  style={[
                    styles.urgencyRow,
                    { borderColor: on ? u.fg : T.line, backgroundColor: on ? u.bg : T.surface },
                  ]}
                >
                  <View style={[styles.urgencyDot, { backgroundColor: u.fg }]} />
                  <Text style={[styles.urgencyLabel, { color: on ? u.fg : T.ink }]}>{u.label}</Text>
                </Touchable>
              );
            })}
          </View>
        </View>
        <View>
          <Text style={styles.label}>When would suit you? (optional)</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            multiline
            numberOfLines={2}
            placeholder="e.g. Any morning works."
            placeholderTextColor={T.mutedSoft}
            style={[inputStyle, { textAlignVertical: 'top', minHeight: 56 }]}
          />
        </View>
        <Text style={styles.footNote}>
          Rather not wait? Another counsellor may have something sooner — you can be on more than
          one list.
        </Text>
        <ConfidentialNote />
      </View>
    </Sheet>
  );
};

const styles = StyleSheet.create({
  infoBox: {
    backgroundColor: C.lilac.soft,
    borderWidth: 1,
    borderColor: `${C.lilac.solid}33`,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  infoText: { fontSize: 12, color: T.muted, lineHeight: 19 },
  label: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink, marginBottom: 7 },
  concernGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  concernCard: {
    flexBasis: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  concernLabel: { fontSize: 12, fontFamily: FONTS.sansBold, marginTop: 5 },
  urgencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  urgencyDot: { width: 8, height: 8, borderRadius: 8 },
  urgencyLabel: { flex: 1, fontSize: 12.5, fontFamily: FONTS.sansBold },
  footNote: { fontSize: 12, color: T.muted, lineHeight: 18 },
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
