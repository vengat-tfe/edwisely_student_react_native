// A row in the "My requests" list: kind tile, name + meta, a Pending/Approved status
// pill, and the reason blurb (prototype request card).
import { StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '@core/i18n';

import { Icon } from '../Icons';
import { KIND_META } from '../constants';
import { FONTS, ORANGE, ST, T } from '../theme';
import type { ChannelRequest } from '../types';

export const RequestCard = ({ request }: { request: ChannelRequest }): JSX.Element => {
  const { t } = useTranslation();
  const kind = KIND_META[request.kind];
  const KindIcon = kind.icon;
  const approved = request.status === 'approved';
  const invited = request.members.length;
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={[styles.tile, { backgroundColor: kind.tone.soft }]}>
          <KindIcon size={15} color={kind.tone.solid} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.name} numberOfLines={1}>
            {request.name}
          </Text>
          <Text style={styles.meta}>
            {invited > 0
              ? t('discussions.requestMetaInvited', {
                  label: t(kind.labelKey),
                  when: request.when,
                  count: invited,
                })
              : t('discussions.requestMeta', { label: t(kind.labelKey), when: request.when })}
          </Text>
        </View>
        <View
          style={[styles.statusPill, { backgroundColor: approved ? ST.successSoft : ORANGE.soft }]}
        >
          {approved ? (
            <Icon.check size={10} color={ST.success} />
          ) : (
            <Icon.clock size={10} color={ORANGE.ink} />
          )}
          <Text style={[styles.statusText, { color: approved ? ST.success : ORANGE.ink }]}>
            {approved ? t('discussions.statusApproved') : t('discussions.statusPending')}
          </Text>
        </View>
      </View>
      <Text style={styles.reason}>{request.reason}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  tile: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  meta: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, marginTop: 1 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  statusText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  reason: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: T.muted,
    lineHeight: Math.round(12 * 1.5),
    marginTop: 9,
  },
});
