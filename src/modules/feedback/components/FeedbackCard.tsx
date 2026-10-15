// List card used by the Feedback list and the semester hub (web FeedbackCard.tsx).
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon, type IconCmp } from '../Icons';
import { FONTS, inkOn, PRIMARY, ST, T } from '../theme';
import type { CardStatus } from '../types';

import { HexIcon } from './FeedbackUIKit';

export const STATUS_CHIP: Record<CardStatus, { label: string; color: string; bg: string }> = {
  pending: { label: 'Pending', color: ST.warning, bg: ST.warningSoft },
  done: { label: 'Done', color: ST.success, bg: ST.successSoft },
  submitted: { label: 'Submitted', color: ST.success, bg: ST.successSoft },
  missed: { label: 'Missed', color: ST.danger, bg: ST.dangerSoft },
  upcoming: { label: 'Upcoming', color: PRIMARY.ink, bg: PRIMARY.soft },
  // Submitted, but the campaign has since closed.
  closed: { label: 'Closed', color: T.muted, bg: T.surfaceAlt },
  // An active faculty reopen — outranks 'closed'.
  reopened: { label: 'Reopened', color: ST.warning, bg: ST.warningSoft },
};

export const StatusChip = ({ status }: { status: CardStatus }): JSX.Element => {
  const c = STATUS_CHIP[status];
  return (
    <View style={[styles.chip, { backgroundColor: c.bg }]}>
      <Text style={[styles.chipText, { color: c.color }]}>{c.label}</Text>
    </View>
  );
};

export const FeedbackCard = ({
  title,
  subtitle,
  description,
  icon: CardIcon,
  status,
  isLarge,
  progressSlot,
  disabled,
  onPress,
}: {
  title: string;
  subtitle: ReactNode;
  /** Optional campaign description, clamped to 2 lines under the subtitle. */
  description?: string | null;
  icon: IconCmp;
  status: CardStatus;
  isLarge?: boolean;
  progressSlot?: ReactNode;
  /** Not yet answerable (an 'upcoming' campaign) — a plain, non-interactive row. */
  disabled?: boolean;
  onPress: () => void;
}): JSX.Element => {
  // Large (semester) cards let the progress bar speak for itself, except when the state
  // needs an explicit call-out.
  const showChip =
    !isLarge ||
    status === 'upcoming' ||
    status === 'missed' ||
    status === 'closed' ||
    status === 'reopened';
  return (
    <Touchable
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.card,
        isLarge ? styles.cardLarge : styles.cardSmall,
        { opacity: disabled ? 0.75 : 1 },
      ]}
    >
      {isLarge ? (
        <HexIcon size={48} gradient={[PRIMARY.solid, PRIMARY.ink]}>
          <CardIcon size={22} color={inkOn(PRIMARY.solid)} />
        </HexIcon>
      ) : (
        <HexIcon size={42} bg={PRIMARY.soft}>
          <CardIcon size={19} color={PRIMARY.ink} />
        </HexIcon>
      )}
      <View style={styles.body}>
        <Text style={[styles.title, isLarge && styles.titleLarge]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.sub, isLarge ? styles.subLarge : styles.subSmall]}>{subtitle}</Text>
        {description?.trim() ? (
          <Text style={styles.desc} numberOfLines={2}>
            {description.trim()}
          </Text>
        ) : null}
        {progressSlot ? <View style={styles.progress}>{progressSlot}</View> : null}
      </View>
      {showChip ? <StatusChip status={status} /> : null}
      {!disabled ? <Icon.chevronRight size={isLarge ? 18 : 16} color={T.mutedSoft} /> : null}
    </Touchable>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
  },
  cardLarge: { gap: 15, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 18 },
  cardSmall: { gap: 14, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: 14.5, lineHeight: 19, fontFamily: FONTS.sansSemibold, color: T.ink },
  titleLarge: { fontFamily: FONTS.sansBold },
  sub: { fontSize: 12, lineHeight: 17 },
  subLarge: { color: T.muted, fontFamily: FONTS.sans, marginTop: 1 },
  subSmall: { color: T.mutedSoft, fontFamily: FONTS.mono, marginTop: 2 },
  desc: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.muted, marginTop: 4 },
  progress: { marginTop: 10 },
  chip: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, flexShrink: 0 },
  chipText: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.42,
  },
});
