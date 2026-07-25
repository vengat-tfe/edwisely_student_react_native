// Bottom action sheet for a tapped message: emoji reactions + Reply / Copy, plus
// Edit / Delete for the caller's OWN message inside the 15-minute window. (Students
// cannot pin — that's faculty-only.) Absolute-fill JS overlay sliding up from the bottom
// — NOT a native <Modal> (project rule). Rendered at the thread-screen root.
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { REACTIONS, withinEditWindow } from '../constants';
import { FONTS, ORANGE, ST, T } from '../theme';
import type { Message } from '../types';

export const MessageActionSheet = ({
  message,
  onReact,
  onReply,
  onCopy,
  onEdit,
  onDelete,
  onClose,
}: {
  message: Message | null;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}): JSX.Element | null => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(message != null);
  const [shown, setShown] = useState<Message | null>(message);
  const anim = useRef(new Animated.Value(0)).current;
  const visible = message != null;

  useEffect(() => {
    if (message) setShown(message);
    if (message) setMounted(true);
    Animated.timing(anim, {
      toValue: visible ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
  }, [message, visible, anim]);

  if (!mounted || !shown) return null;

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [400, 0] });
  const mine = new Set(shown.reactions.filter((r) => r.mine).map((r) => r.emoji));
  const canModify =
    shown.isOwn && !shown.isDeleted && !shown.isSystem && withinEditWindow(shown.createdAt);

  const rows: {
    key: string;
    icon: JSX.Element;
    label: string;
    onPress: () => void;
    danger?: boolean;
  }[] = [
    {
      key: 'reply',
      icon: <Icon.reply size={18} color={T.muted} />,
      label: t('discussions.reply'),
      onPress: onReply,
    },
    // Edit sits right under Reply, like WhatsApp/Instagram (Faculty parity).
    ...(canModify && shown.content
      ? [
          {
            key: 'edit',
            icon: <Icon.pencil size={18} color={T.muted} />,
            label: t('discussions.edit'),
            onPress: onEdit,
          },
        ]
      : []),
    ...(shown.content
      ? [
          {
            key: 'copy',
            icon: <Icon.copy size={18} color={T.muted} />,
            label: t('discussions.copyText'),
            onPress: onCopy,
          },
        ]
      : []),
    ...(canModify
      ? [
          {
            key: 'delete',
            icon: <Icon.trash size={18} color={ST.danger} />,
            label: t('discussions.delete'),
            onPress: onDelete,
            danger: true,
          },
        ]
      : []),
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

        {/* reaction row — hidden for deleted messages */}
        {!shown.isDeleted ? (
          <View style={styles.reactions}>
            {REACTIONS.map((em) => (
              <Touchable
                key={em}
                accessibilityLabel={em}
                onPress={() => onReact(em)}
                style={[styles.reactChip, mine.has(em) ? { backgroundColor: ORANGE.soft } : null]}
              >
                <Text style={styles.reactEmoji}>{em}</Text>
              </Touchable>
            ))}
          </View>
        ) : null}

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
              <Text style={[styles.actionLabel, r.danger ? { color: ST.danger } : null]}>
                {r.label}
              </Text>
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
