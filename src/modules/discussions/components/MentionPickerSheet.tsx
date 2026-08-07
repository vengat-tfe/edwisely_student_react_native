// Mention picker — opened when the composer detects an "@". Single-tap select over
// the channel roster (getChannelDetail.members) plus an "@channel" row for everyone.
// Picking inserts the token into the draft and records the member so the send can
// carry `mentions`. Absolute-fill JS overlay sliding up from the bottom (project
// rule — NOT a native <Modal>), mirroring MessageActionSheet.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';

import { FONTS, PRIMARY, T } from '../theme';
import type { Member } from '../types';

const initials = (name: string): string =>
  (name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase() || '?';

export const MentionPickerSheet = ({
  visible,
  members,
  onPick,
  onClose,
}: {
  visible: boolean;
  members: Member[];
  /** `null` = the "@channel" (everyone) row. */
  onPick: (member: Member | null) => void;
  onClose: () => void;
}): JSX.Element | null => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [query, setQuery] = useState('');
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      setQuery('');
    }
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: 200, useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished && !visible) setMounted(false);
      },
    );
  }, [visible, anim]);

  const q = query.trim().toLowerCase();
  const match = (m: Member): boolean =>
    !q || m.name.toLowerCase().includes(q) || (m.roll ?? '').toLowerCase().includes(q);
  const faculty = useMemo(
    () => members.filter((m) => m.userRole === 'faculty' && match(m)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, q],
  );
  const students = useMemo(
    () => members.filter((m) => m.userRole === 'student' && match(m)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, q],
  );

  if (!mounted) return null;
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [500, 0] });

  const Row = ({ member }: { member: Member }): JSX.Element => (
    <Touchable accessibilityLabel={member.name} onPress={() => onPick(member)} style={styles.row}>
      <Text style={[styles.avatar, member.userRole === 'faculty' ? styles.avatarFaculty : null]}>
        {initials(member.name)}
      </Text>
      <View style={styles.rowBody}>
        <Text numberOfLines={1} style={styles.name}>
          {member.name}
        </Text>
        <Text numberOfLines={1} style={styles.meta}>
          {member.userRole === 'faculty'
            ? (member.title ?? t('discussions.roleFaculty'))
            : (member.roll ?? t('discussions.roleStudent'))}
        </Text>
      </View>
    </Touchable>
  );

  return (
    <View style={styles.overlay}>
      <Animated.View style={[styles.backdrop, { opacity: anim }]}>
        <Touchable
          accessibilityLabel={t('discussions.cancel')}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        >
          <View />
        </Touchable>
      </Animated.View>
      <Animated.View
        style={[styles.sheet, { paddingBottom: insets.bottom + 8, transform: [{ translateY }] }]}
      >
        <View style={styles.handle} />
        <View style={styles.searchBar}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('discussions.searchMembers')}
            placeholderTextColor={T.mutedSoft}
            style={styles.searchInput}
            // DISC_019: no autoFocus — the composer dismisses the keyboard as this sheet
            // opens; auto-focusing here would immediately re-raise it and hide the member
            // list behind it. The full list stays visible; tapping the search field is an
            // explicit opt-in when the user wants to filter.
          />
        </View>
        <ScrollView
          style={styles.list}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {!q ? (
            <Touchable
              accessibilityLabel={t('discussions.mentionEveryone')}
              onPress={() => onPick(null)}
              style={styles.row}
            >
              <View style={styles.channelGlyph}>
                <Text style={styles.channelAt}>@</Text>
              </View>
              <View style={styles.rowBody}>
                <Text style={styles.name}>{t('discussions.everyone')}</Text>
                <Text style={styles.meta}>{t('discussions.everyoneHint')}</Text>
              </View>
            </Touchable>
          ) : null}

          {faculty.length > 0 ? (
            <Text style={styles.sectionHead}>{t('discussions.roleFaculty').toUpperCase()}</Text>
          ) : null}
          {faculty.map((m) => (
            <Row key={`f-${m.userId}`} member={m} />
          ))}

          {students.length > 0 ? (
            <Text style={styles.sectionHead}>{t('discussions.roleStudent').toUpperCase()}</Text>
          ) : null}
          {students.map((m) => (
            <Row key={`s-${m.userId}`} member={m} />
          ))}

          {faculty.length === 0 && students.length === 0 ? (
            <Text style={styles.empty}>{t('discussions.noMatches')}</Text>
          ) : null}
        </ScrollView>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 96, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18,16,14,0.45)' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    paddingHorizontal: 12,
    // DISC_019 follow-up: fixed height — the sheet always opens to the same size and the
    // member list scrolls WITHIN it, instead of the sheet growing/shrinking with the
    // number of matches (a jarring resize while filtering).
    height: '82%',
  },
  // Fill the fixed-height sheet so the list scrolls inside it (results stay top-aligned).
  list: { flex: 1 },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: T.line,
    marginBottom: 10,
  },
  searchBar: {
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  searchInput: { fontFamily: FONTS.sans, fontSize: 14, color: T.ink, paddingVertical: 9 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: T.surfaceAlt,
    color: T.muted,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 34,
  },
  avatarFaculty: { backgroundColor: `${PRIMARY}1F`, color: PRIMARY },
  channelGlyph: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: `${PRIMARY}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  channelAt: { fontFamily: FONTS.sansBold, fontSize: 15, color: PRIMARY },
  rowBody: { flex: 1, minWidth: 0 },
  name: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink },
  meta: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, marginTop: 2 },
  sectionHead: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    letterSpacing: 0.5,
    color: T.mutedSoft,
    paddingHorizontal: 4,
    paddingTop: 12,
    paddingBottom: 4,
  },
  empty: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    textAlign: 'center',
    paddingVertical: 32,
  },
});
