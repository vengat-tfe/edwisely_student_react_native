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
            <View style={{ minWidth: 0 }}>
              <Text style={styles.lineName}>{s.name}</Text>
              <Text style={styles.lineDetail}>{s.detail}</Text>
            </View>
          </Touchable>
        ) : (
          <View key={i} style={styles.line}>
            <Icon.phone size={13} color={ST.info} />
            <View style={{ minWidth: 0 }}>
              <Text style={styles.lineName}>{s.name}</Text>
              <Text style={styles.lineDetail}>{s.detail}</Text>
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
  headText: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: C.plum.ink },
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
  lineName: { fontSize: 12, fontFamily: FONTS.sansBold, color: T.ink },
  lineDetail: { fontSize: 11, color: T.muted, marginTop: 1 },
});
