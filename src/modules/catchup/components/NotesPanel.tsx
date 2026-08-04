// Per-track notes — a free-text scratchpad the student can jot in while working a
// catch-up track (parity with the web runner's "My notes" side panel). Persisted
// locally per track id via @core/storage (MMKV, synchronous → "saved" immediately).
// Built as an absolute-fill overlay (not a native Modal) so it composes with the
// app's root overlays, matching the runner's other overlays.
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { storage } from '@core/storage';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, ST, T, type Tone } from '../theme';

const keyFor = (trackId: number): string => `catchup.notes.${trackId}`;

export const NotesPanel = ({
  trackId,
  trackTitle,
  visible,
  onClose,
  tone,
}: {
  trackId: number;
  trackTitle: string;
  visible: boolean;
  onClose: () => void;
  tone: Tone;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');

  // Load the saved note when the panel opens.
  useEffect(() => {
    if (visible) setText(storage.getString(keyFor(trackId)) ?? '');
  }, [visible, trackId]);

  // MMKV writes are synchronous, so a change is persisted the moment it's typed.
  const onChange = (v: string): void => {
    setText(v);
    storage.setString(keyFor(trackId), v);
  };

  if (!visible) return null;

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: 12 + insets.top }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.eyebrow, { color: tone.ink }]}>My notes</Text>
          {/* Uncapped — same long track titles as the runner header. */}
          <Text style={styles.sub}>{trackTitle}</Text>
        </View>
        <Touchable accessibilityLabel="Close notes" onPress={onClose} style={styles.iconBtn}>
          <Icon.x size={16} color={T.muted} />
        </Touchable>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={onChange}
          multiline
          placeholder={`Jot down anything as you go through "${trackTitle}" — key points, doubts, formulas…`}
          placeholderTextColor={T.mutedSoft}
          textAlignVertical="top"
          autoFocus
        />
        <View style={[styles.footer, { paddingBottom: 10 + insets.bottom }]}>
          <Icon.check size={13} color={ST.success} />
          <Text style={styles.footerText}>Saved locally</Text>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: T.bg, zIndex: 30 },
  header: {
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  eyebrow: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sub: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink, marginTop: 2 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 22,
    color: T.ink,
    fontFamily: FONTS.sans,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  footerText: { fontSize: 11.5, fontFamily: FONTS.mono, color: T.muted },
});
