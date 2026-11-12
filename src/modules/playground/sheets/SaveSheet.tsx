// "Save playground" sheet — the prototype's `sheet === 'save'`.
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { SAVE_TAGS } from '../constants';
import { Eyebrow, GhostButton, PrimaryButton, Sheet } from '../components';
import { FONTS, T, TONE } from '../theme';

export const SaveSheet = ({
  name,
  tags,
  onName,
  onToggleTag,
  onClose,
  onSave,
  title = 'Save playground',
  sub = 'Name it so you can find it later',
  placeholder = 'e.g. Bubble sort, lab 4',
}: {
  name: string;
  tags: string[];
  onName: (v: string) => void;
  onToggleTag: (t: string) => void;
  onClose: () => void;
  onSave: () => void;
  title?: string;
  sub?: string;
  placeholder?: string;
}): JSX.Element => (
  <Sheet
    title={title}
    sub={sub}
    onClose={onClose}
    footer={
      <>
        <GhostButton label="Cancel" onPress={onClose} style={styles.flex1} />
        <PrimaryButton
          label="Save"
          icon={Icon.save}
          onPress={onSave}
          disabled={!name.trim()}
          style={styles.primary}
        />
      </>
    }
  >
    <TextInput
      value={name}
      onChangeText={onName}
      placeholder={placeholder}
      placeholderTextColor={T.mutedSoft}
      style={[styles.input, name ? styles.inputOn : null]}
      autoFocus
    />
    <Eyebrow style={styles.eyebrow}>Tags · optional</Eyebrow>
    <View style={styles.tagWrap}>
      {SAVE_TAGS.map((t) => {
        const on = tags.includes(t);
        return (
          <Touchable
            key={t}
            accessibilityLabel={t}
            onPress={() => onToggleTag(t)}
            style={[styles.tag, on ? styles.tagOn : null]}
          >
            <Text style={[styles.tagText, on ? styles.tagTextOn : null]}>
              {on ? '✓ ' : '+ '}
              {t}
            </Text>
          </Touchable>
        );
      })}
    </View>
  </Sheet>
);

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  primary: { flex: 1.4 },
  input: {
    height: 44,
    borderWidth: 1.5,
    borderColor: T.line,
    borderRadius: 11,
    paddingHorizontal: 13,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
  },
  inputOn: { borderColor: TONE.solid },
  eyebrow: { marginTop: 16, marginBottom: 8 },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tag: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 999,
  },
  tagOn: { borderColor: TONE.solid, backgroundColor: TONE.soft },
  tagText: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: T.muted },
  tagTextOn: { fontFamily: FONTS.sansBold, color: TONE.ink },
});
