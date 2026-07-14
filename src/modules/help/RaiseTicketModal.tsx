// Raise-a-ticket modal — 1:1 with the prototype (section 15 `ticketModal`).
// UI ONLY (no API): collects a RaiseTicketDraft and hands it up via onSubmit.
// Built as an absolute-fill overlay (NOT a root RN Modal) per project rules — the
// backdrop/card use bare Pressable/responder (structural dismiss + touch-swallow),
// while every real button uses Touchable for press feedback.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, inkOn, PRIMARY, T, TONE } from './theme';
import type { RaiseTicketDraft, TicketCategory, TicketPriority } from './types';

const CATS: TicketCategory[] = ['Academics', 'Technical', 'Discussions', 'Other'];
// Freshdesk priority codes (1=Low … 4=Urgent) shown as friendly labels.
const PRIS: { code: TicketPriority; label: string }[] = [
  { code: 1, label: 'Low' },
  { code: 2, label: 'Medium' },
  { code: 3, label: 'High' },
  { code: 4, label: 'Urgent' },
];

interface Props {
  visible: boolean;
  onClose: () => void;
  onSubmit: (draft: RaiseTicketDraft) => void;
}

export const RaiseTicketModal = ({ visible, onClose, onSubmit }: Props): JSX.Element | null => {
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<TicketCategory>('Academics');
  const [priority, setPriority] = useState<TicketPriority>(2);
  const [desc, setDesc] = useState('');

  // Reset the form every time the sheet opens (mirrors openTicketForm()).
  useEffect(() => {
    if (visible) {
      setSubject('');
      setCategory('Academics');
      setPriority(2);
      setDesc('');
    }
  }, [visible]);

  if (!visible) return null;

  const canSubmit = subject.trim().length > 0;
  const submit = (): void => {
    if (!canSubmit) return;
    onSubmit({ subject, category, description: desc, priority });
  };

  // A selectable chip. `active` decides styling; `label` is displayed; `value`
  // (any type) is passed to onPick. Keyed by the string label.
  const renderChip = <V,>(
    value: V,
    label: string,
    active: boolean,
    onPick: (v: V) => void,
  ): JSX.Element => (
    <Touchable
      key={label}
      accessibilityLabel={label}
      onPress={() => onPick(value)}
      style={[
        styles.chip,
        { borderColor: active ? PRIMARY : T.line, backgroundColor: active ? TONE.soft : T.surface },
      ]}
    >
      <Text
        style={[
          styles.chipText,
          {
            color: active ? TONE.ink : T.muted,
            fontFamily: active ? FONTS.sansBold : FONTS.sansSemibold,
          },
        ]}
      >
        {label}
      </Text>
    </Touchable>
  );

  return (
    <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel="Dismiss">
      <KeyboardAvoidingView behavior="padding" style={styles.centerer} pointerEvents="box-none">
        {/* Card swallows its own touches so taps inside don't dismiss the sheet. */}
        <View style={styles.card} onStartShouldSetResponder={() => true}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>Raise a ticket</Text>
              <Text style={styles.subtitle}>
                Describe the issue — our support team tracks every ticket to resolution.
              </Text>
            </View>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.closeBtn}>
              <Icon.x size={15} color={T.muted} />
            </Touchable>
          </View>

          {/* Body */}
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View>
              <Text style={styles.label}>Subject</Text>
              <TextInput
                value={subject}
                onChangeText={setSubject}
                placeholder="e.g. Marksheet not showing for Sem 4"
                placeholderTextColor={T.mutedSoft}
                style={[styles.input, { borderColor: subject ? PRIMARY : T.line }]}
              />
            </View>

            <View>
              <Text style={styles.label}>Category</Text>
              <View style={styles.chipRow}>
                {CATS.map((c) => renderChip(c, c, category === c, setCategory))}
              </View>
            </View>

            <View>
              <Text style={styles.label}>Priority</Text>
              <View style={styles.chipRow}>
                {PRIS.map((p) => renderChip(p.code, p.label, priority === p.code, setPriority))}
              </View>
            </View>

            <View>
              <Text style={styles.label}>Description</Text>
              <TextInput
                value={desc}
                onChangeText={setDesc}
                placeholder="What happened? Include any details that help us reproduce or locate the issue."
                placeholderTextColor={T.mutedSoft}
                multiline
                style={[styles.textarea, { borderColor: desc ? PRIMARY : T.line }]}
              />
            </View>
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            <Touchable
              accessibilityLabel="Submit ticket"
              onPress={submit}
              style={[styles.submitBtn, { opacity: canSubmit ? 1 : 0.5 }]}
            >
              <Icon.check size={15} color={inkOn(PRIMARY)} />
              <Text style={styles.submitLabel}>Submit ticket</Text>
            </Touchable>
            <Touchable accessibilityLabel="Cancel" onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelLabel}>Cancel</Text>
            </Touchable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 160,
    backgroundColor: 'rgba(18,16,14,0.55)',
  },
  centerer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 18 },
  card: {
    width: '100%',
    maxHeight: '90%',
    backgroundColor: T.surface,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.35,
    shadowRadius: 40,
    elevation: 24,
  },
  header: {
    flexShrink: 0,
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  title: { fontFamily: FONTS.serif, fontSize: 19, color: T.ink, letterSpacing: -0.2 },
  subtitle: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 19,
    color: T.muted,
    marginTop: 4,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingVertical: 16, paddingHorizontal: 18, gap: 16 },
  label: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  input: {
    height: 44,
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 0,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.surface,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 9, paddingHorizontal: 15, borderRadius: 10, borderWidth: 1.5 },
  chipText: { fontSize: 12.5 },
  textarea: {
    minHeight: 96,
    borderWidth: 1.5,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    lineHeight: 20,
    color: T.ink,
    backgroundColor: T.surface,
    textAlignVertical: 'top',
    includeFontPadding: false,
  },
  footer: {
    flexShrink: 0,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  submitBtn: {
    backgroundColor: TONE.solid,
    height: 44,
    borderRadius: 9,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  submitLabel: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: inkOn(TONE.solid) },
  cancelBtn: { marginLeft: 'auto' },
  cancelLabel: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.muted },
});
