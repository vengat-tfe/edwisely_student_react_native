// Catch-up-complete overlay: confetti + animated XP count-up (prototype Celebration).
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { PrimaryButton } from './components';
import { FONTS, T, TONE, type Tone } from './theme';

const CONFETTI = ['#7E4A8E', '#9A6AA8', '#B98FC4', '#1A9462', '#C2810C', '#6B3E78'];

const Confetti = (): JSX.Element => (
  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {Array.from({ length: 30 }).map((_, i) => (
      <ConfettiPiece key={i} index={i} />
    ))}
  </View>
);

const ConfettiPiece = ({ index }: { index: number }): JSX.Element => {
  const fall = useRef(new Animated.Value(0)).current;
  const left = (index * 4.6 + (index % 5) * 3) % 96;
  const size = 6 + (index % 3) * 3;
  const color = CONFETTI[index % CONFETTI.length];
  const round = index % 4 === 0;
  useEffect(() => {
    // Fall ONCE, then stop (a perpetual loop pins the UI thread and ANRs on slow devices).
    const anim = Animated.timing(fall, {
      toValue: 1,
      duration: 1600 + (index % 5) * 260,
      delay: (index % 9) * 60,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [fall, index]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: -30,
        left: `${left}%`,
        width: size,
        height: round ? size : size * 1.8,
        borderRadius: round ? size : 2,
        backgroundColor: color,
        opacity: fall.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
        transform: [
          { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [0, 560] }) },
          { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '420deg'] }) },
        ],
      }}
    />
  );
};

export const Celebration = ({
  visible,
  onClose,
  xp,
  unit = 'XP',
  title = 'Catch-up complete!',
  subtitle,
  streak,
  accent = TONE,
  summary,
  primaryLabel = 'Keep going',
  onPrimary,
  secondaryLabel,
  onSecondary,
}: {
  visible: boolean;
  onClose: () => void;
  /** Count-up value (XP, or the measured lift %). null hides the pill. */
  xp: number | null;
  /** Pill unit label — 'XP' by default, '% lift'/'% drop' for API outcomes. */
  unit?: string;
  title?: string;
  subtitle?: string;
  streak?: number | null;
  accent?: Tone;
  /** Recheck result — renders a score + before→after stats row (CR). */
  summary?: { scorePct: number; beforePct: number | null; afterPct: number | null };
  /** Primary CTA (defaults to onClose). */
  primaryLabel?: string;
  onPrimary?: () => void;
  /** Optional second CTA — when set, a subtle button renders below the primary. */
  secondaryLabel?: string;
  onSecondary?: () => void;
}): JSX.Element | null => {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!visible || xp == null) {
      setN(0);
      return;
    }
    let raf = 0;
    let start = 0;
    const dur = 700;
    const tick = (t: number): void => {
      if (!start) start = t;
      const prog = Math.min(1, (t - start) / dur);
      // Whole numbers while counting (decimals ticking over would be unreadable), but the
      // last frame lands on the API's exact value — a 27.88% lift must not settle on 28.
      setN(prog < 1 ? Math.round(xp * (1 - (1 - prog) ** 3)) : xp);
      if (prog < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [visible, xp]);

  if (!visible) return null;
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Confetti />
        <View style={styles.card}>
          <View style={[styles.badge, { backgroundColor: accent.solid }]}>
            <Icon.check size={38} color="#fff" strokeWidth={2.4} />
          </View>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          {xp != null ? (
            <View style={[styles.xpPill, { backgroundColor: accent.soft }]}>
              <Icon.zap size={17} color={accent.solid} />
              <Text style={[styles.xpValue, { color: accent.ink }]}>
                {n >= 0 ? '+' : ''}
                {n}
              </Text>
              <Text style={[styles.xpUnit, { color: accent.ink }]}>{unit}</Text>
            </View>
          ) : null}
          {summary ? (
            <View style={styles.summaryRow}>
              <View style={styles.summaryStat}>
                <Text style={[styles.summaryValue, { color: accent.ink }]}>
                  {Math.round(summary.scorePct)}%
                </Text>
                <Text style={styles.summaryLabel}>Recheck score</Text>
              </View>
              {summary.beforePct != null && summary.afterPct != null ? (
                <View style={styles.summaryStat}>
                  <Text style={[styles.summaryValue, { color: accent.ink }]}>
                    {Math.round(summary.beforePct)}% → {Math.round(summary.afterPct)}%
                  </Text>
                  <Text style={styles.summaryLabel}>Before → after</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          {streak != null ? (
            <View style={styles.streakRow}>
              <Icon.flame size={15} color={TONE.solid} />
              <Text style={styles.streakText}>{streak}-day streak</Text>
            </View>
          ) : null}
          <PrimaryButton
            label={primaryLabel}
            rightIcon="arrowRight"
            tone={accent}
            onPress={onPrimary ?? onClose}
            height={42}
            style={{ width: '100%', marginTop: 20 }}
          />
          {secondaryLabel ? (
            <Touchable
              accessibilityLabel={secondaryLabel}
              onPress={onSecondary ?? onClose}
              style={styles.secondaryBtn}
            >
              <Text style={[styles.secondaryText, { color: accent.ink }]}>{secondaryLabel}</Text>
            </Touchable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(18,16,14,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    overflow: 'hidden',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: T.surface,
    borderRadius: 22,
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  badge: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: { fontFamily: FONTS.serif, fontSize: 22, color: T.ink, letterSpacing: -0.4 },
  subtitle: { fontSize: 13, color: T.muted, marginTop: 5, lineHeight: 19, textAlign: 'center' },
  xpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 999,
  },
  xpValue: { fontFamily: FONTS.monoBold, fontSize: 22, letterSpacing: -0.5 },
  xpUnit: { fontFamily: FONTS.monoBold, fontSize: 11, textTransform: 'uppercase' },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 13 },
  streakText: { fontSize: 13, fontFamily: FONTS.sansBold, color: TONE.ink },
  summaryRow: { flexDirection: 'row', gap: 10, marginTop: 14, width: '100%' },
  summaryStat: {
    flex: 1,
    backgroundColor: T.surfaceAlt,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  summaryValue: { fontSize: 16, fontFamily: FONTS.monoBold },
  summaryLabel: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.muted, marginTop: 3 },
  secondaryBtn: { paddingVertical: 12, marginTop: 4, alignItems: 'center', width: '100%' },
  secondaryText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold },
});
