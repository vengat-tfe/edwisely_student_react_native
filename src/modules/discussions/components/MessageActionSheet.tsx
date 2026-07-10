// Bottom action sheet for a tapped message (emoji reactions + Reply / Pin / Copy),
// matching the attached reference. Absolute-fill JS overlay sliding up from the
// bottom — NOT a native <Modal> (project rule). Rendered at the thread-screen root.
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { REACTIONS } from '../constants';
import { FONTS, ORANGE, T } from '../theme';
import type { ThreadPost } from '../types';

export const MessageActionSheet = ({
  post,
  myReact,
  onReact,
  onReply,
  onPin,
  onCopy,
  onClose,
}: {
  post: ThreadPost | null;
  myReact: string | undefined;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onPin: () => void;
  onCopy: () => void;
  onClose: () => void;
}): JSX.Element | null => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(post != null);
  const [shown, setShown] = useState<ThreadPost | null>(post);
  const anim = useRef(new Animated.Value(0)).current;
  const visible = post != null;

  useEffect(() => {
    if (post) setShown(post);
    if (post) setMounted(true);
    Animated.timing(anim, {
      toValue: visible ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
  }, [post, visible, anim]);

  if (!mounted || !shown) return null;

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [400, 0] });
  const pinned = shown.pinned === true;

  const rows: { key: string; icon: JSX.Element; label: string; onPress: () => void }[] = [
    {
      key: 'reply',
      icon: <Icon.reply size={18} color={T.muted} />,
      label: t('discussions.reply'),
      onPress: onReply,
    },
    {
      key: 'pin',
      icon: <Icon.flag size={18} color={T.muted} />,
      label: pinned ? t('discussions.unpin') : t('discussions.pinToTop'),
      onPress: onPin,
    },
    {
      key: 'copy',
      icon: <Icon.copy size={18} color={T.muted} />,
      label: t('discussions.copyText'),
      onPress: onCopy,
    },
  ];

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
        style={[styles.sheet, { paddingBottom: insets.bottom + 10, transform: [{ translateY }] }]}
      >
        <View style={styles.handle} />

        {/* reaction row */}
        <View style={styles.reactions}>
          {REACTIONS.map((em) => {
            const mine = myReact === em;
            return (
              <Touchable
                key={em}
                accessibilityLabel={em}
                onPress={() => onReact(em)}
                style={[styles.reactChip, mine ? { backgroundColor: ORANGE.soft } : null]}
              >
                <Text style={styles.reactEmoji}>{em}</Text>
              </Touchable>
            );
          })}
        </View>

        {/* actions */}
        <View style={styles.actions}>
          {rows.map((r, i) => (
            <Touchable
              key={r.key}
              accessibilityLabel={r.label}
              onPress={r.onPress}
              style={[styles.actionRow, i < rows.length - 1 ? styles.actionDivider : null]}
            >
              <View style={styles.actionIcon}>{r.icon}</View>
              <Text style={styles.actionLabel}>{r.label}</Text>
            </Touchable>
          ))}
        </View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 95, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18,16,14,0.45)' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 10,
    paddingHorizontal: 12,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: T.line,
    marginBottom: 12,
  },
  reactions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingBottom: 8,
  },
  reactChip: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactEmoji: { fontFamily: FONTS.sans, fontSize: 22 },
  actions: { paddingTop: 6 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 6,
  },
  actionDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  actionIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: { fontFamily: FONTS.sansSemibold, fontSize: 15, color: T.ink },
});
