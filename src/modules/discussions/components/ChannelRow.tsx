// One channel row in the Channels tab (prototype channel button). The border tints
// to the channel tone when there are unread messages; a pinned channel shows a flag
// badge on its icon tile; the trailing slot is an unread count or a chevron.
import { StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '@core/i18n';
import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { KIND_META } from '../constants';
import { FONTS, inkOn, T, TEAL, toneOf } from '../theme';
import type { DiscussionChannel } from '../types';

export const ChannelRow = ({
  channel,
  onPress,
}: {
  channel: DiscussionChannel;
  onPress: () => void;
}): JSX.Element => {
  const { t } = useTranslation();
  const tone = toneOf(channel.tone);
  const KindIcon = KIND_META[channel.kind].icon;
  const unread = channel.unread > 0;
  return (
    <Touchable
      accessibilityLabel={channel.name}
      onPress={onPress}
      style={[styles.row, { borderColor: unread ? `${tone.solid}55` : T.line }]}
    >
      <View style={[styles.tile, { backgroundColor: tone.soft }]}>
        <KindIcon size={20} color={tone.solid} />
        {channel.pinned ? (
          <View style={styles.pinBadge}>
            <Icon.flag size={8} color="#FFFFFF" />
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {channel.name}
        </Text>
        <Text style={styles.last} numberOfLines={1}>
          {channel.last}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {t('discussions.membersMeta', { count: channel.members, when: channel.when })}
        </Text>
      </View>
      {unread ? (
        <View style={[styles.unread, { backgroundColor: tone.solid }]}>
          <Text style={[styles.unreadText, { color: inkOn(tone.solid) }]}>{channel.unread}</Text>
        </View>
      ) : (
        <Icon.chevronRight size={16} color={T.muted} />
      )}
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
  name: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  last: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, marginTop: 2 },
  meta: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft, marginTop: 2 },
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
