// Read-receipts bottom sheet for the caller's OWN message: who has read it and who
// hasn't (getMessageReadReceipts). Absolute-fill JS overlay (NOT a native <Modal> —
// project rule). Fetched lazily while open.
import { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@core/i18n';
import { Loader, Touchable } from '@core/components';

import { Icon } from '../Icons';
import { clockTime, initialsOf } from '../constants';
import { useReadReceipts } from '../hooks/useDiscussions';
import { FONTS, ORANGE, PRIMARY, T, TEAL, type Tone } from '../theme';
import type { Message, ReceiptPerson } from '../types';

const tone = (role: ReceiptPerson['userRole']): Tone => (role === 'faculty' ? TEAL : ORANGE);

const PersonRow = ({ person, read }: { person: ReceiptPerson; read: boolean }): JSX.Element => (
  <View style={styles.row}>
    <View style={[styles.avatar, { backgroundColor: tone(person.userRole).soft }]}>
      <Text style={[styles.avatarText, { color: tone(person.userRole).ink }]}>
        {initialsOf(person.name)}
      </Text>
    </View>
    <Text style={styles.name} numberOfLines={1}>
      {person.name}
    </Text>
    {read && person.readAt ? (
      <Text style={styles.readAt}>{clockTime(person.readAt)}</Text>
    ) : (
      <Icon.checkCheck size={14} color={read ? TEAL.solid : T.mutedSoft} />
    )}
  </View>
);

export const ReadReceiptsSheet = ({
  message,
  onClose,
}: {
  message: Message | null;
  onClose: () => void;
}): JSX.Element | null => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(message != null);
  const [shownId, setShownId] = useState<number>(message?.id ?? 0);
  const anim = useRef(new Animated.Value(0)).current;
  const visible = message != null;

  useEffect(() => {
    // This is a bottom-anchored JS overlay; if it opens while the composer keyboard is up
    // the keyboard covers it. Dismiss on show (the sheet is read-only, no input of its own).
    if (message) Keyboard.dismiss();
    if (message) setShownId(message.id);
    if (message) setMounted(true);
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: 200, useNativeDriver: true }).start(
      ({ finished }) => {
        if (finished && !visible) setMounted(false);
      },
    );
  }, [message, visible, anim]);

  const receiptsQ = useReadReceipts(shownId, mounted);

  if (!mounted) return null;

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [400, 0] });
  const data = receiptsQ.data;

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
        <View style={styles.head}>
          <Icon.checkCheck size={16} color={TEAL.solid} />
          <Text style={styles.title}>{t('discussions.readReceipts')}</Text>
          {data ? (
            <Text style={styles.count}>
              {t('discussions.readCount', { read: data.readCount, total: data.totalRecipients })}
            </Text>
          ) : null}
        </View>

        {receiptsQ.isPending ? (
          <View style={styles.loading}>
            <Loader color={PRIMARY} />
          </View>
        ) : (
          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {data && data.read.length > 0 ? (
              <>
                <Text style={styles.section}>{t('discussions.readBy')}</Text>
                {data.read.map((p) => (
                  <PersonRow key={`r-${p.userId}`} person={p} read />
                ))}
              </>
            ) : null}
            {data && data.notYet.length > 0 ? (
              <>
                <Text style={styles.section}>{t('discussions.notYetRead')}</Text>
                {data.notYet.map((p) => (
                  <PersonRow key={`n-${p.userId}`} person={p} read={false} />
                ))}
              </>
            ) : null}
            {data && data.read.length === 0 && data.notYet.length === 0 ? (
              <Text style={styles.empty}>{t('discussions.noReceipts')}</Text>
            ) : null}
          </ScrollView>
        )}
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
    paddingHorizontal: 16,
    maxHeight: '70%',
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: T.line,
    marginBottom: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
  title: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink },
  count: { marginLeft: 'auto', fontFamily: FONTS.mono, fontSize: 11, color: T.muted },
  loading: { paddingVertical: 30 },
  body: { paddingVertical: 4 },
  section: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 10,
    marginBottom: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: FONTS.sansBold, fontSize: 11 },
  name: { flex: 1, fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  readAt: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  empty: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    textAlign: 'center',
    paddingVertical: 20,
  },
});
