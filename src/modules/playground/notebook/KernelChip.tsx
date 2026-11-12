// The kernel state line — the prototype's `PgKernelChip`.
//
// ⚠️ PLATFORM: the prototype pulses the dot with a CSS keyframe while the kernel is busy. Here it
// is a looped Animated opacity on both platforms (useNativeDriver), stopped when idle so nothing
// animates in the background.
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { FONTS, ST, T, TONE } from '../theme';
import type { KernelStatus } from '../services/useKernel';

export const KernelChip = ({
  status,
  phase,
  failure,
}: {
  status: KernelStatus;
  phase: string;
  failure: string | null;
}): JSX.Element => {
  const look =
    status === 'off'
      ? { c: T.mutedSoft, t: 'Kernel not started · starts on first run' }
      : status === 'booting'
        ? { c: ST.warning, t: phase || 'Starting Python…' }
        : status === 'busy'
          ? { c: TONE.solid, t: phase || 'Running…' }
          : status === 'failed'
            ? { c: ST.danger, t: failure ?? 'Python could not start' }
            : { c: ST.success, t: 'Python 3.12 · ready' };

  const live = status === 'busy' || status === 'booting';
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!live) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.35, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [live, pulse]);

  return (
    <View style={styles.row}>
      <Animated.View style={[styles.dot, { backgroundColor: look.c, opacity: pulse }]} />
      <Text style={styles.text} numberOfLines={1}>
        {look.t}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
  text: { flex: 1, fontFamily: FONTS.mono, fontSize: 12, color: T.muted },
});
