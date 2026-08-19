// Counsellor picker for the request wizard — your default counsellor
// pre-picked with a "look up someone else" escape hatch, or a plain search
// when you have no default (prototype CounsellorLookup).
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { FONTS, T } from '../theme';
import type { Counsellor } from '../types';
import { inputStyle } from './atoms';
import { CounsellorRow } from './CounsellorRow';

const matches = (c: Counsellor, q: string): boolean => {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return (
    c.name.toLowerCase().includes(t) ||
    (c.focusAreas ?? '').toLowerCase().includes(t) ||
    (c.languages ?? '').toLowerCase().includes(t)
  );
};

export const CounsellorLookup = ({
  counsellors,
  defaultCounsellorId,
  value,
  onChange,
}: {
  counsellors: Counsellor[];
  defaultCounsellorId: string | null;
  value: string | null;
  onChange: (id: string) => void;
}): JSX.Element => {
  const defaultCounsellor = defaultCounsellorId
    ? counsellors.find((c) => c.id === defaultCounsellorId)
    : undefined;
  const hasDefault = !!defaultCounsellor;
  const [expanded, setExpanded] = useState(!hasDefault);
  const [q, setQ] = useState('');

  if (!hasDefault) {
    const filtered = counsellors.filter((c) => matches(c, q));
    return (
      <View style={{ gap: 9 }}>
        <Text style={styles.intro}>
          You don&apos;t have a default counsellor, so pick whoever feels like the right fit. Any of
          them can help.
        </Text>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search name, focus or language…"
          placeholderTextColor={T.mutedSoft}
          style={inputStyle}
        />
        {filtered.map((c) => (
          <CounsellorRow key={c.id} counsellor={c} selected={value === c.id} onPick={onChange} />
        ))}
      </View>
    );
  }

  const others = counsellors.filter((c) => c.id !== defaultCounsellor.id);
  const filteredOthers = others.filter((c) => matches(c, q));
  return (
    <View style={{ gap: 9 }}>
      <CounsellorRow
        counsellor={defaultCounsellor}
        selected={value === defaultCounsellor.id}
        onPick={onChange}
        badge="Your counsellor"
      />
      {!expanded ? (
        <Touchable
          accessibilityLabel="Look up someone else"
          onPress={() => setExpanded(true)}
          style={styles.lookupBtn}
        >
          <Icon.search size={12} color={T.ink} />
          <Text style={styles.lookupBtnText}>Look up someone else</Text>
        </Touchable>
      ) : (
        <View style={styles.expanded}>
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder="Search name, focus or language…"
            placeholderTextColor={T.mutedSoft}
            style={inputStyle}
          />
          {filteredOthers.map((c) => (
            <CounsellorRow key={c.id} counsellor={c} selected={value === c.id} onPick={onChange} />
          ))}
          {filteredOthers.length === 0 ? (
            <Text style={styles.noMatch}>No counsellor matches &quot;{q}&quot;.</Text>
          ) : null}
          <Text style={styles.footNote}>
            Choosing someone else is completely fine and is not shared with your assigned
            counsellor.
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  intro: { fontSize: 11.5, color: T.muted, lineHeight: 17 },
  lookupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  lookupBtnText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  expanded: { gap: 9, borderTopWidth: 1, borderTopColor: T.lineSoft, paddingTop: 10 },
  noMatch: { fontSize: 12, color: T.muted },
  footNote: { fontSize: 11, color: T.mutedSoft, lineHeight: 16 },
});
