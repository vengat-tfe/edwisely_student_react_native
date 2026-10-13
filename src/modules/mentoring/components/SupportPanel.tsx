// Crisis-support panel shown when a PHQ-9 check-in flags item 9, or as a
// standing reminder at the bottom of the Counselling tab (prototype SupportPanel).
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';
import { showToast } from '@core/utils';

import { SUPPORT_LINES } from '../counsellingConstants';
import { Icon } from '../Icons';
import { C, ST, T, FONTS } from '../theme';

const callNumber = (phone: string): void => {
  Linking.openURL(`tel:${phone}`).catch(() => showToast('Could not open the phone dialer'));
};

/** Detail line with the dialable number (when there is one) picked out in bold
 * ink, so it stands out from the rest of the description (web SupportPanel
 * parity). */
const LineDetail = ({ detail, phone }: { detail: string; phone?: string }): JSX.Element => {
  if (!phone || !detail.includes(phone)) return <Text style={styles.lineDetail}>{detail}</Text>;
  const parts = detail.split(phone);
  return (
    <Text style={styles.lineDetail}>
      {parts.map((part, i) => (
        <Text key={i}>
          {part}
          {i < parts.length - 1 ? <Text style={styles.linePhone}>{phone}</Text> : null}
        </Text>
      ))}
    </Text>
  );
};

export const SupportPanel = (): JSX.Element => (
  <View style={styles.wrap}>
    <View style={styles.headRow}>
      <View style={styles.headIcon}>
        <Icon.heart size={14} color={ST.info} />
      </View>
      <Text style={styles.headText}>You don&apos;t have to wait for the appointment</Text>
    </View>
    <Text style={styles.body}>
      If things feel heavy right now, you can talk to someone today. Reaching out early is a normal
      thing to do.
    </Text>
    <View style={{ gap: 7 }}>
      {SUPPORT_LINES.map((s, i) =>
        s.phone ? (
          <Touchable
            key={i}
            accessibilityLabel={`Call ${s.name}`}
            onPress={() => callNumber(s.phone!)}
            style={styles.line}
          >
            <Icon.phone size={13} color={ST.info} />
            <View style={styles.lineText}>
              <Text style={styles.lineName}>{s.name}</Text>
              <LineDetail detail={s.detail} phone={s.phone} />
            </View>
          </Touchable>
        ) : (
          <View key={i} style={styles.line}>
            <Icon.phone size={13} color={ST.info} />
            <View style={styles.lineText}>
              <Text style={styles.lineName}>{s.name}</Text>
              <LineDetail detail={s.detail} phone={s.phone} />
            </View>
          </View>
        ),
      )}
    </View>
  </View>
);

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: ST.infoSoft,
    borderWidth: 1,
    borderColor: `${ST.info}33`,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 7 },
  headIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // flex:1 so the heading wraps beside the icon instead of running past the
  // panel edge — Android clips a non-flex Text in a row rather than wrapping it.
  headText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: FONTS.sansBold,
    color: C.plum.ink,
  },
  body: { fontSize: 11.5, color: T.muted, lineHeight: 18, marginBottom: 9 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.lineSoft,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  // Same reason as headText: take the remaining row width so long details wrap.
  lineText: { flex: 1, minWidth: 0 },
  lineName: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.sansBold, color: T.ink },
  lineDetail: { fontSize: 11, lineHeight: 16, color: T.muted, marginTop: 1 },
  linePhone: { fontFamily: FONTS.sansBold, color: T.ink },
});
