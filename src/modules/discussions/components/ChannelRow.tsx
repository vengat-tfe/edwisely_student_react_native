// One channel row in the Channels tab (prototype channel button). The border tints to
// the channel tone when there are unread messages; a pinned channel shows a flag badge on
// its icon tile; the trailing slot is an unread count or a chevron. The secondary line is
// the last-message preview; the meta line is subject·section (class) / kind + relative time.
import { StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { KIND_META, relativeTime } from '../constants';
import { FONTS, inkOn, T, TEAL, toneOf } from '../theme';
import type { Channel } from '../types';

export const ChannelRow = ({
  channel,
  onPress,
}: {
  channel: Channel;
  onPress: () => void;
}): JSX.Element => {
  const { t } = useTranslation();
  const tone = toneOf(channel.tone);
  const KindIcon = KIND_META[channel.kind].icon;
  const unread = channel.unreadCount > 0;

  // Secondary "meta" line: subject · section for class channels; kind label otherwise.
  const subjectLine =
    channel.kind === 'course'
      ? [channel.subjectName ?? channel.subjectCode, channel.sectionName]
          .filter(Boolean)
          .join(' · ')
      : t(KIND_META[channel.kind].labelKey);
  const when = relativeTime(channel.lastActivityAt);
  // DSC_048: the relative time no longer sits inside the meta line — it moves to the
  // top trailing corner of the tile (below), which reads more clearly. The meta line
  // keeps only the subject·section / kind.
  const meta = subjectLine;
  const preview = channel.lastMessage?.preview ?? channel.description ?? '';

  return (
    <Touchable
      accessibilityLabel={channel.name}
      onPress={onPress}
      style={[
        styles.row,
        {
          borderColor: unread ? `${tone.solid}55` : T.line,
          // Archived channels are dimmed only within the collapsed "Archived" section.
          // Removed channels render as NORMAL rows in the list (no dim) — their
          // read-only state is shown inside the chat via the banner, not by graying
          // the row. Rendered by the list under the normal kind groups (handoff §1/§4).
          opacity: channel.isArchived ? 0.6 : 1,
        },
      ]}
    >
      <View style={[styles.tile, { backgroundColor: tone.soft }]}>
        <KindIcon size={20} color={tone.solid} />
        {channel.isPinned ? (
          <View style={styles.pinBadge}>
            <Icon.pinFilled size={9} color="#FFFFFF" />
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {channel.name}
          </Text>
          {channel.hasMention ? (
            <View style={styles.mention}>
              <Text style={styles.mentionText}>@</Text>
            </View>
          ) : null}
        </View>
        {preview ? (
          <Text style={styles.last} numberOfLines={1}>
            {preview}
          </Text>
        ) : null}
        {meta ? (
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      {/* DSC_048: relative time pinned to the top trailing corner, chevron/unread below. */}
      <View style={styles.trailing}>
        {when ? (
          <Text style={styles.when} numberOfLines={1}>
            {when}
          </Text>
        ) : null}
        {unread ? (
          <View style={[styles.unread, { backgroundColor: tone.solid }]}>
            <Text style={[styles.unreadText, { color: inkOn(tone.solid) }]}>
              {channel.unreadCount}
            </Text>
          </View>
        ) : (
          <Icon.chevronRight size={16} color={T.muted} />
        )}
      </View>
    </Touchable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  tile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: TEAL.solid,
    borderWidth: 2,
    borderColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  mention: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: TEAL.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mentionText: { fontFamily: FONTS.sansBold, fontSize: 10, color: '#FFFFFF' },
  last: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, marginTop: 2 },
  meta: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft, marginTop: 2 },
  // DSC_048: trailing column pinned to the top-right corner — time on top, then the
  // unread badge / chevron directly beneath it.
  trailing: { alignSelf: 'flex-start', alignItems: 'flex-end', gap: 6 },
  when: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  unread: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { fontFamily: FONTS.monoBold, fontSize: 11 },
});
