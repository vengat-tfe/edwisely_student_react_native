// Attendance check-in banner (§6.4): shown while the faculty's check-in is open and this student
// hasn't answered. Counts down to `closes_at` and hides itself when it reaches 0.
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { useNow } from '../hooks/useLiveClass';
import { Icon } from '../Icons';
import { FONTS, ST } from '../theme';
import { fmtCountdown } from '../utils';

export const CheckinBanner = memo(function CheckinBanner({
  classTitle,
  closesAt,
  onCheckIn,
}: {
  classTitle: string;
  closesAt: number;
  onCheckIn: () => void;
}): JSX.Element | null {
  const now = useNow(1000);
  const left = closesAt - now;
  if (left <= 0) return null;
  return (
    <View style={styles.wrap}>
      <View style={styles.icon}>
        <Icon.hand size={18} color={ST.warning} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title}>Attendance check — tap to confirm you&apos;re here</Text>
        <Text style={styles.sub} numberOfLines={2}>
          {classTitle} · closes in <Text style={styles.count}>{fmtCountdown(left)}</Text>
        </Text>
      </View>
      <Touchable accessibilityLabel="I'm here" onPress={onCheckIn} style={styles.btn}>
        <Text style={styles.btnText}>I&apos;m here</Text>
      </Touchable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ST.warningSoft,
    borderWidth: 1,
    borderColor: `${ST.warning}44`,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0 },
  title: { fontSize: 13, lineHeight: 17, fontFamily: FONTS.sansBold, color: '#8A5A08' },
  sub: { fontSize: 11.5, lineHeight: 16, fontFamily: FONTS.sans, color: '#8A5A08', marginTop: 1 },
  count: { fontFamily: FONTS.monoBold },
  btn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: ST.warning,
  },
  btnText: { fontSize: 12, fontFamily: FONTS.sansBold, color: '#FFFFFF' },
});
