// "Choose language" sheet — the prototype's `sheet === 'lang'`.
//
// Picking the language you are already in just closes. Picking another one when you have written
// something asks first: load that language's template, or keep your code and edit it yourself.
// Either way the old code is snapshotted into History, so the choice is never destructive.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { PG_LANGS, langOf } from '../constants';
import { GhostButton, PrimaryButton, SearchBox, Sheet } from '../components';
import { FONTS, T, TONE } from '../theme';
import type { LangId } from '../types';

export const LanguageSheet = ({
  current,
  confirming,
  onClose,
  onPick,
  onApply,
}: {
  current: LangId;
  /** Non-null while the "switch to X?" confirmation is showing. */
  confirming: LangId | null;
  onClose: () => void;
  onPick: (id: LangId) => void;
  onApply: (id: LangId, useTemplate: boolean) => void;
}): JSX.Element => {
  const [q, setQ] = useState('');
  const L = langOf(current);
  const nq = q.trim().toLowerCase();
  const list = PG_LANGS.filter((l) => !nq || l.name.toLowerCase().includes(nq));

  if (confirming) {
    const next = langOf(confirming);
    return (
      <Sheet
        title={`Switch to ${next.name}?`}
        sub="Your current code is kept in History either way."
        onClose={onClose}
        tall
      >
        <View style={styles.confirm}>
          <Text style={styles.confirmText}>
            You&apos;ve written {L.name} code here. Start from the {next.name} template, or keep
            your code and edit it yourself.
          </Text>
          <PrimaryButton
            label={`Load ${next.name} template`}
            onPress={() => onApply(confirming, true)}
          />
          <GhostButton label="Keep my code" onPress={() => onApply(confirming, false)} />
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet
      title="Choose language"
      sub={`${PG_LANGS.length} languages · starts from a runnable template`}
      onClose={onClose}
      tall
    >
      <View style={styles.searchWrap}>
        <SearchBox value={q} onChange={setQ} placeholder="Search languages" />
      </View>
      {list.map((l) => {
        const on = l.id === current;
        return (
          <Touchable
            key={l.id}
            accessibilityLabel={l.name}
            onPress={() => onPick(l.id)}
            style={[styles.row, on ? styles.rowOn : null]}
          >
            <Text style={styles.emoji}>{l.e}</Text>
            <View style={styles.flex1}>
              <Text style={styles.name}>{l.name}</Text>
              <Text style={styles.meta}>
                {l.ver} · {l.file}
              </Text>
            </View>
            {on ? (
              <View style={styles.tick}>
                <Icon.check size={12} color="#fff" strokeWidth={2.4} />
              </View>
            ) : (
              <Icon.chevronRight size={16} color={T.mutedSoft} />
            )}
          </Touchable>
        );
      })}
    </Sheet>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1, minWidth: 0 },
  searchWrap: { marginBottom: 6 },
  confirm: { gap: 9 },
  confirmText: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    lineHeight: 20,
    color: T.muted,
    marginBottom: 4,
  },
  // row — padding 10px 12px, marginTop 7, radius 11
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 7,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  rowOn: { borderColor: TONE.solid, backgroundColor: TONE.soft },
  emoji: { width: 28, fontSize: 19, textAlign: 'center' },
  name: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  meta: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: TONE.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
