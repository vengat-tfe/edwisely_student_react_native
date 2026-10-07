// Counsellor picker for the request wizard — your default counsellor
// pre-picked with a "look up someone else" escape hatch, or a plain search
// when you have no default (prototype CounsellorLookup).
import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Touchable } from '@core/components';

import { counsellorMatches } from '../counsellingConstants';
import { Icon } from '../Icons';
import { FONTS, T } from '../theme';
import type { Counsellor } from '../types';
import { inputStyle, useSheetScroll } from './atoms';
import { CounsellorRow } from './CounsellorRow';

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
  // Search box + results wrapper — scrolled to the top of the sheet when the
  // search is focused so the matching counsellors below it stay visible above
  // the keyboard instead of being pushed under it.
  const searchRef = useRef<View>(null);
  const { scrollToTop } = useSheetScroll();
  const onSearchFocus = (): void => scrollToTop(searchRef.current);

  if (!hasDefault) {
    const filtered = counsellors.filter((c) => counsellorMatches(c, q));
    return (
      <View style={{ gap: 9 }}>
        <Text style={styles.intro}>
          You don&apos;t have a default counsellor, so pick whoever feels like the right fit. Any of
          them can help.
        </Text>
        <View ref={searchRef} collapsable={false} style={{ gap: 9 }}>
          <TextInput
            value={q}
            onChangeText={setQ}
            onFocus={onSearchFocus}
            placeholder="Search name, focus or language…"
            placeholderTextColor={T.mutedSoft}
            style={inputStyle}
          />
          {filtered.map((c) => (
            <CounsellorRow key={c.id} counsellor={c} selected={value === c.id} onPick={onChange} />
          ))}
        </View>
      </View>
    );
  }

  const others = counsellors.filter((c) => c.id !== defaultCounsellor.id);
  const filteredOthers = others.filter((c) => counsellorMatches(c, q));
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
        <View ref={searchRef} collapsable={false} style={styles.expanded}>
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            onFocus={onSearchFocus}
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
