// A read-only pinned-messages strip under the thread header (handoff §Client —
// "a pinned bar at the top; tapping it jumps to the message"). Students can't pin;
// they receive faculty pins passively, so this only surfaces + jumps to them.
// Tapping jumps to the current pin and, when several are pinned, advances to the
// next on each tap. Mirrors the module's pinned pill (Icon.flag + teal tone).
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';
import { useTranslation } from '@core/i18n';

import { Icon } from '../Icons';
import { FONTS, T, TEAL } from '../theme';
import type { Message } from '../types';

interface PinnedBarProps {
  /** The channel's currently-pinned messages (any order). */
  pinned: Message[];
  /** Scroll the thread to the pinned message with this id (briefly highlights it). */
  onJump: (id: number) => void;
}

export const PinnedBar = ({ pinned, onJump }: PinnedBarProps): JSX.Element | null => {
  const { t } = useTranslation();
  // Newest pin first, so the bar leads with the most recently pinned message.
  const ordered = [...pinned].sort((a, b) => b.id - a.id);
  const [idx, setIdx] = useState(0);
  // Keep the cursor valid as pins are added / removed live.
  useEffect(() => {
    setIdx((i) => (ordered.length === 0 ? 0 : i % ordered.length));
  }, [ordered.length]);

  if (ordered.length === 0) return null;
  const safeIdx = Math.min(idx, ordered.length - 1);
  const current = ordered[safeIdx]!;
  const preview =
    (current.content && current.content.trim()) ||
    (current.attachments.length ? '📎 Attachment' : '');

  const onPress = (): void => {
    onJump(current.id);
    // Cycle to the next pin so repeated taps walk through all of them.
    if (ordered.length > 1) setIdx((i) => (i + 1) % ordered.length);
  };

  return (
    <Touchable
      accessibilityLabel={t('discussions.pinned')}
      onPress={onPress}
      style={styles.wrap}
      pressedStyle={styles.pressed}
    >
      <View style={styles.iconWrap}>
        <Icon.flag size={11} color={TEAL.solid} />
      </View>
      <View style={styles.body}>
        <Text style={styles.label}>
          {t('discussions.pinned')}
          {ordered.length > 1 ? `  ${safeIdx + 1}/${ordered.length}` : ''}
        </Text>
        {preview ? (
          <Text style={styles.preview} numberOfLines={1}>
            {current.isOwn
              ? `${t('discussions.roleYou')}: ${preview}`
              : `${current.authorName}: ${preview}`}
          </Text>
        ) : null}
      </View>
      <Icon.chevronRight size={15} color={T.muted} />
    </Touchable>
  );
};

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: T.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: T.line,
  },
  pressed: { backgroundColor: T.surfaceAlt },
  iconWrap: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TEAL.soft,
  },
  body: { flex: 1, minWidth: 0 },
  label: { fontFamily: FONTS.monoBold, fontSize: 9.5, letterSpacing: 0.4, color: TEAL.ink },
  preview: { fontFamily: FONTS.sans, fontSize: 12, color: T.ink, marginTop: 1 },
});
