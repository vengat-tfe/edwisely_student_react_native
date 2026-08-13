// The inline "Request a new channel" form (prototype request composer): name, a kind
// picker (Club / Event), a reason, and an add-members picker backed by the real directory
// (live suggestions + removable chips). Owns its own draft state; hands a completed
// payload up via onSubmit ({ members: { id, role }[] }).
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { KIND_META, REQUEST_KINDS, stripEmoji } from '../constants';
import { FONTS, inkOn, PRIMARY, T } from '../theme';
import type { ChannelRequestInput, DirectoryPerson, RequestKind } from '../types';

// A request's kind maps to a display kind for the icon/label (club→club, event→event).
const kindMetaKey = (k: RequestKind): 'club' | 'event' => k;

export const RequestForm = ({
  people,
  submitting,
  onSubmit,
  onCancel,
}: {
  people: DirectoryPerson[];
  submitting: boolean;
  onSubmit: (input: ChannelRequestInput) => void;
  onCancel: () => void;
}): JSX.Element => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<RequestKind>('club');
  const [reason, setReason] = useState('');
  const [members, setMembers] = useState<DirectoryPerson[]>([]);
  const [memInput, setMemInput] = useState('');

  const addMember = (p: DirectoryPerson): void => {
    if (members.some((m) => m.id === p.id && m.role === p.role)) return;
    setMembers((m) => [...m, p]);
    setMemInput('');
  };
  const removeMember = (p: DirectoryPerson): void =>
    setMembers((m) => m.filter((x) => !(x.id === p.id && x.role === p.role)));

  const suggestions = people
    .filter(
      (p) =>
        !members.some((m) => m.id === p.id && m.role === p.role) &&
        (!memInput.trim() || p.name.toLowerCase().includes(memInput.toLowerCase())),
    )
    .slice(0, 5);

  const valid = name.trim().length > 0 && reason.trim().length > 0;
  const submit = (): void => {
    if (!valid || submitting) return;
    onSubmit({
      name: name.trim(),
      kind,
      reason: reason.trim(),
      members: members.map((m) => ({ id: m.id, role: m.role })),
    });
  };

  return (
    <View style={styles.form}>
      <TextInput
        autoFocus
        value={name}
        // Channel names must not contain emojis — strip them as the user types.
        onChangeText={(v) => setName(stripEmoji(v))}
        placeholder={t('discussions.channelName')}
        placeholderTextColor={T.mutedSoft}
        style={styles.input}
      />

      <View style={styles.kindRow}>
        {REQUEST_KINDS.map((k) => {
          const on = kind === k;
          const meta = KIND_META[kindMetaKey(k)];
          const KindIcon = meta.icon;
          return (
            <Touchable
              key={k}
              accessibilityLabel={t(meta.labelKey)}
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
                {t(meta.labelKey)}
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
              <View key={`${m.role}-${m.id}`} style={styles.memChip}>
                <Text style={styles.memChipText}>{m.name}</Text>
                <Touchable
                  accessibilityLabel={`Remove ${m.name}`}
                  onPress={() => removeMember(m)}
                  style={styles.memChipX}
                >
                  <Icon.x size={11} color={PRIMARY} />
                </Touchable>
              </View>
            ))}
          </View>
        ) : null}

        <TextInput
          value={memInput}
          onChangeText={setMemInput}
          placeholder={t('discussions.addMemberPlaceholder')}
          placeholderTextColor={T.mutedSoft}
          style={styles.input}
        />

        {suggestions.length > 0 ? (
          <View style={[styles.chipWrap, { marginTop: 8 }]}>
            {suggestions.map((p) => (
              <Touchable
                key={`${p.role}-${p.id}`}
                accessibilityLabel={p.name}
                onPress={() => addMember(p)}
                style={styles.suggestChip}
              >
                <Icon.plus size={11} color={T.mutedSoft} />
                <Text style={styles.suggestText}>{p.name}</Text>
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
