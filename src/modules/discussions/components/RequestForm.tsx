// The inline "Request a new channel" form (prototype request composer): name, a
// kind picker (Course / Club / Event), a reason, and an add-members picker with
// live suggestions + removable chips. Owns its own draft state; hands a completed
// payload up via onSubmit.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { GROUP_ORDER, KIND_META } from '../constants';
import { FONTS, inkOn, PRIMARY, T } from '../theme';
import type { ChannelKind, ChannelRequestInput } from '../types';

export const RequestForm = ({
  people,
  submitting,
  onSubmit,
  onCancel,
}: {
  people: string[];
  submitting: boolean;
  onSubmit: (input: ChannelRequestInput) => void;
  onCancel: () => void;
}): JSX.Element => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ChannelKind>('club');
  const [reason, setReason] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [memInput, setMemInput] = useState('');

  const addMember = (n: string): void => {
    const v = n.trim();
    if (!v || members.includes(v)) return;
    setMembers((m) => [...m, v]);
    setMemInput('');
  };
  const removeMember = (n: string): void => setMembers((m) => m.filter((x) => x !== n));
  const suggestions = people
    .filter(
      (n) =>
        !members.includes(n) &&
        (!memInput.trim() || n.toLowerCase().includes(memInput.toLowerCase())),
    )
    .slice(0, 4);

  const valid = name.trim().length > 0 && reason.trim().length > 0;
  const submit = (): void => {
    if (!valid || submitting) return;
    onSubmit({ name: name.trim(), kind, reason: reason.trim(), members });
  };

  return (
    <View style={styles.form}>
      <TextInput
        autoFocus
        value={name}
        onChangeText={setName}
        placeholder={t('discussions.channelName')}
        placeholderTextColor={T.mutedSoft}
        style={styles.input}
      />

      <View style={styles.kindRow}>
        {GROUP_ORDER.map((k) => {
          const on = kind === k;
          const KindIcon = KIND_META[k].icon;
          return (
            <Touchable
              key={k}
              accessibilityLabel={t(KIND_META[k].labelKey)}
              onPress={() => setKind(k)}
              style={[
                styles.kindBtn,
                {
                  borderColor: on ? PRIMARY : T.line,
                  backgroundColor: on ? `${PRIMARY}12` : T.surface,
                },
              ]}
            >
              <KindIcon size={13} color={on ? PRIMARY : T.muted} />
              <Text style={[styles.kindText, { color: on ? PRIMARY : T.muted }]}>
                {t(KIND_META[k].labelKey)}
              </Text>
            </Touchable>
          );
        })}
      </View>

      <TextInput
        value={reason}
        onChangeText={setReason}
        placeholder={t('discussions.reasonPlaceholder')}
        placeholderTextColor={T.mutedSoft}
        multiline
        numberOfLines={3}
        textAlignVertical="top"
        style={[styles.input, styles.textarea]}
      />

      <View>
        <Text style={styles.memLabel}>
          {t('discussions.addMembers')}
          <Text style={styles.memLabelSoft}>
            {' '}
            {t('discussions.addedCount', { count: members.length })}
          </Text>
        </Text>

        {members.length > 0 ? (
          <View style={styles.chipWrap}>
            {members.map((m) => (
              <View key={m} style={styles.memChip}>
                <Text style={styles.memChipText}>{m}</Text>
                <Touchable
                  accessibilityLabel={`Remove ${m}`}
                  onPress={() => removeMember(m)}
                  style={styles.memChipX}
                >
                  <Icon.x size={11} color={PRIMARY} />
                </Touchable>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.memInputRow}>
          <TextInput
            value={memInput}
            onChangeText={setMemInput}
            onSubmitEditing={() => addMember(memInput)}
            placeholder={t('discussions.addMemberPlaceholder')}
            placeholderTextColor={T.mutedSoft}
            style={[styles.input, { flex: 1 }]}
          />
          <Touchable
            accessibilityLabel={t('discussions.add')}
            onPress={() => addMember(memInput)}
            style={[styles.addBtn, { opacity: memInput.trim() ? 1 : 0.5 }]}
          >
            <Text style={styles.addBtnText}>{t('discussions.add')}</Text>
          </Touchable>
        </View>

        {suggestions.length > 0 ? (
          <View style={[styles.chipWrap, { marginTop: 8 }]}>
            {suggestions.map((n) => (
              <Touchable
                key={n}
                accessibilityLabel={n}
                onPress={() => addMember(n)}
                style={styles.suggestChip}
              >
                <Icon.plus size={11} color={T.mutedSoft} />
                <Text style={styles.suggestText}>{n}</Text>
              </Touchable>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.actionRow}>
        <Touchable
          accessibilityLabel={t('discussions.submitApproval')}
          onPress={submit}
          style={[styles.submitBtn, { opacity: valid && !submitting ? 1 : 0.5 }]}
        >
          <Text style={styles.submitText}>{t('discussions.submitApproval')}</Text>
        </Touchable>
        <Touchable
          accessibilityLabel={t('discussions.cancel')}
          onPress={onCancel}
          style={styles.cancelBtn}
        >
          <Text style={styles.cancelText}>{t('discussions.cancel')}</Text>
        </Touchable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  form: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: `${PRIMARY}55`,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
    gap: 11,
  },
  input: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
  },
  textarea: { minHeight: 72, fontSize: 13 },
  kindRow: { flexDirection: 'row', gap: 7 },
  kindBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 9,
    paddingVertical: 8,
  },
  kindText: { fontFamily: FONTS.sansSemibold, fontSize: 12 },
  memLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  memLabelSoft: { fontFamily: FONTS.mono, textTransform: 'none' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  memChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: `${PRIMARY}12`,
    paddingLeft: 11,
    paddingRight: 5,
    paddingVertical: 5,
    borderRadius: 999,
  },
  memChipText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: PRIMARY },
  memChipX: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: `${PRIMARY}22`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memInputRow: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  addBtn: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  addBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: PRIMARY },
  suggestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  suggestText: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, color: T.muted },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  submitBtn: {
    backgroundColor: PRIMARY,
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: inkOn(PRIMARY) },
  cancelBtn: { marginLeft: 'auto', paddingVertical: 6, paddingHorizontal: 4 },
  cancelText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
});
