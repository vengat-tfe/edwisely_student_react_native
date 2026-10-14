// Shared presentational pieces for the Challenges module (1:1 with the prototype).
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';

import { Skeleton, Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, inkOn, ORANGE, PRIMARY, ST, T, type Tone } from './theme';
import type { LeaderboardRow } from './types';

export const Chip = ({
  children,
  color = T.muted,
  bg = T.surfaceAlt,
  mono,
  icon,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  mono?: boolean;
  icon?: ReactNode;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
    {icon}
    <Text style={{ color, fontSize: 11, fontFamily: mono ? FONTS.mono : FONTS.sansSemibold }}>
      {children}
    </Text>
  </View>
);

export const Avatar = ({
  initials,
  size = 34,
  color = ORANGE.solid,
}: {
  initials: string;
  size?: number;
  color?: string;
}): JSX.Element => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size,
      backgroundColor: color,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <Text style={{ color: '#fff', fontSize: size * 0.38, fontFamily: FONTS.sansBold }}>
      {initials}
    </Text>
  </View>
);

export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track = T.surfaceAlt,
}: {
  value: number;
  max?: number;
  color: string;
  height?: number;
  track?: string;
}): JSX.Element => (
  <View style={{ height, backgroundColor: track, borderRadius: height, overflow: 'hidden' }}>
    <View
      style={{
        width: `${Math.min(100, (value / max) * 100)}%`,
        height: '100%',
        backgroundColor: color,
        borderRadius: height,
      }}
    />
  </View>
);

export const PageHeader = ({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  right?: ReactNode;
}): JSX.Element => (
  <View style={styles.pageHeader}>
    <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.backBtn}>
      <Icon.chevronLeft size={17} color={T.muted} />
    </Touchable>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.pageTitle} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.pageSub} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </View>
    {right}
  </View>
);

export const SecHead = ({ label, eyebrow }: { label: string; eyebrow?: string }): JSX.Element => (
  <View style={styles.secHead}>
    <Text style={styles.secLabel}>{label}</Text>
    {eyebrow ? <Text style={styles.secEyebrow}>· {eyebrow}</Text> : null}
  </View>
);

/** Solid CTA matching the prototype `primaryBtn`. */
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
  tone,
  icon,
  trailingIcon,
  height = 44,
  fontSize = 14,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone: Tone;
  icon?: 'play' | 'check' | 'code' | null;
  trailingIcon?: 'arrowRight' | null;
  height?: number;
  fontSize?: number;
}): JSX.Element => {
  const fg = inkOn(tone.solid);
  const Lead =
    icon === 'play'
      ? Icon.play
      : icon === 'check'
        ? Icon.check
        : icon === 'code'
          ? Icon.code
          : null;
  return (
    <Touchable
      accessibilityLabel={label}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.primaryBtn,
        { backgroundColor: tone.solid, height, opacity: disabled || loading ? 0.5 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row2}>
          {Lead ? <Lead size={15} color={fg} /> : null}
          <Text style={[styles.primaryLabel, { color: fg, fontSize }]}>{label}</Text>
          {trailingIcon === 'arrowRight' ? <Icon.arrowRight size={15} color={fg} /> : null}
        </View>
      )}
    </Touchable>
  );
};

export const LbRow = ({ r, last }: { r: LeaderboardRow; last?: boolean }): JSX.Element => {
  const medal = r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : `#${r.rank}`;
  return (
    <View
      style={[
        styles.lbRow,
        { borderBottomWidth: last ? 0 : 1 },
        r.self ? { backgroundColor: `${PRIMARY}0A` } : null,
      ]}
    >
      <Text
        style={[styles.lbRank, { color: r.rank <= 3 ? ORANGE.ink : T.mutedSoft }]}
        numberOfLines={1}
      >
        {medal}
      </Text>
      <Avatar initials={r.av} size={30} color={r.self ? ORANGE.solid : '#9A6AA8'} />
      <Text style={[styles.lbName, { fontFamily: r.self ? FONTS.sansBold : FONTS.sansMedium }]}>
        {r.name}
      </Text>
      <View style={styles.row1}>
        <Icon.flame size={12} color={ORANGE.solid} />
        <Text style={styles.lbStreak}>{r.streak}</Text>
      </View>
      <Text style={styles.lbXp}>{r.xp} XP</Text>
    </View>
  );
};

/** Row-shaped placeholder for the full-leaderboard sheet's first load — mirrors
 *  `LbRow`'s geometry (rank · avatar · name · streak · xp) so there's no layout jump
 *  when the real rows arrive. `rows` defaults to a sheet-height-ish count. */
export const LeaderboardSkeleton = ({ rows = 8 }: { rows?: number }): JSX.Element => {
  const base = T.surfaceAlt;
  return (
    <View pointerEvents="none">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[styles.lbRow, { borderBottomWidth: i === rows - 1 ? 0 : 1 }]}>
          {/* rank (width 26) */}
          <Skeleton width={18} height={13} color={base} />
          {/* avatar (30 circle) */}
          <Skeleton width={30} height={30} radius={30} color={base} />
          {/* name — varied widths so it reads as a list, not a block */}
          <View style={{ flex: 1 }}>
            <Skeleton width={`${55 + ((i * 7) % 30)}%`} height={13} color={base} />
          </View>
          {/* streak */}
          <Skeleton width={26} height={12} color={base} />
          {/* xp */}
          <Skeleton width={38} height={12} color={base} />
        </View>
      ))}
    </View>
  );
};

const CONFETTI = ['#7E4A8E', '#9A6AA8', '#B98FC4', '#1A9462', '#C2810C', '#6B3E78'];

const ConfettiPiece = ({ index }: { index: number }): JSX.Element => {
  const fall = useRef(new Animated.Value(0)).current;
  const left = (index * 3.1 + (index % 5) * 4) % 100;
  const delay = (index % 9) * 60;
  const dur = 1500 + (index % 5) * 250;
  const w = 6 + (index % 3) * 3;
  const col = CONFETTI[index % CONFETTI.length];
  const round = index % 4 === 0;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.timing(fall, {
        toValue: 1,
        duration: dur,
        delay,
        easing: Easing.bezier(0.3, 0.6, 0.5, 1),
        useNativeDriver: true,
      }),
    );
    anim.start();
    return () => anim.stop();
  }, [fall, dur, delay]);
  const translateY = fall.interpolate({ inputRange: [0, 1], outputRange: [-30, 520] });
  const opacity = fall.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: `${left}%`,
        width: w,
        height: round ? w : w * 1.8,
        borderRadius: round ? w : 2,
        backgroundColor: col,
        opacity,
        transform: [{ translateY }],
      }}
    />
  );
};

export const Celebration = ({
  show,
  onClose,
  xp,
  title,
  subtitle,
  streak,
  accent = ORANGE,
}: {
  show: boolean;
  onClose: () => void;
  xp: number;
  title: string;
  subtitle?: string;
  streak?: number | null;
  accent?: Tone;
}): JSX.Element | null => {
  const [n, setN] = useState(0);
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!show) {
      setN(0);
      pop.setValue(0);
      return;
    }
    Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 6, tension: 80 }).start();
    const dur = 700;
    const start = Date.now();
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / dur);
      setN(Math.round(xp * (1 - Math.pow(1 - p, 3))));
      if (p >= 1) clearInterval(id);
    }, 16);
    return () => clearInterval(id);
  }, [show, xp, pop]);
  if (!show) return null;
  const fg = inkOn(accent.solid);
  return (
    <View style={styles.celOverlay}>
      <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
        <View />
      </Touchable>
      {Array.from({ length: 26 }).map((_, i) => (
        <ConfettiPiece key={i} index={i} />
      ))}
      <Animated.View
        style={[
          styles.celCard,
          {
            transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
          },
        ]}
      >
        <View style={[styles.celIcon, { backgroundColor: accent.solid }]}>
          <Icon.check size={38} color="#fff" strokeWidth={2.4} />
        </View>
        <Text style={styles.celTitle}>{title}</Text>
        {subtitle ? <Text style={styles.celSub}>{subtitle}</Text> : null}
        <View style={[styles.celXp, { backgroundColor: accent.soft }]}>
          <Icon.zap size={17} color={accent.solid} />
          <Text style={[styles.celXpNum, { color: accent.ink }]}>+{n}</Text>
          <Text style={[styles.celXpUnit, { color: accent.ink }]}>XP</Text>
        </View>
        {streak != null ? (
          <View style={styles.celStreak}>
            <Icon.flame size={15} color={ORANGE.solid} />
            <Text style={styles.celStreakText}>{streak}-day streak</Text>
          </View>
        ) : null}
        <Touchable
          accessibilityLabel="Keep going"
          onPress={onClose}
          style={[styles.celBtn, { backgroundColor: accent.solid }]}
        >
          <Text style={[styles.celBtnText, { color: fg }]}>Keep going</Text>
          <Icon.arrowRight size={15} color={fg} />
        </Touchable>
      </Animated.View>
    </View>
  );
};

/** Inline figure for aptitude questions (currently only the `train` diagram). */
export const QuestionFigure = ({
  kind,
  tone,
}: {
  kind: string;
  tone: Tone;
}): JSX.Element | null => {
  if (kind !== 'train') return null;
  return (
    <Svg viewBox="0 0 320 110" width="100%" height={110}>
      <Rect x={0} y={86} width={320} height={6} rx={3} fill={T.line} />
      <Rect x={40} y={86} width={190} height={5} rx={2} fill={tone.solid} opacity={0.5} />
      <Rect
        x={40}
        y={44}
        width={120}
        height={34}
        rx={6}
        fill={tone.soft}
        stroke={tone.solid}
        strokeWidth={1.5}
      />
      <Circle cx={64} cy={84} r={6} fill={tone.ink} />
      <Circle cx={92} cy={84} r={6} fill={tone.ink} />
      <Circle cx={124} cy={84} r={6} fill={tone.ink} />
      <Circle cx={148} cy={84} r={6} fill={tone.ink} />
      <Rect x={52} y={52} width={16} height={14} rx={2} fill="#fff" opacity={0.8} />
      <Rect x={74} y={52} width={16} height={14} rx={2} fill="#fff" opacity={0.8} />
      <Rect x={96} y={52} width={16} height={14} rx={2} fill="#fff" opacity={0.8} />
      <Line x1={40} y1={26} x2={160} y2={26} stroke={tone.solid} strokeWidth={1.5} />
      <Line x1={40} y1={22} x2={40} y2={30} stroke={tone.solid} strokeWidth={1.5} />
      <Line x1={160} y1={22} x2={160} y2={30} stroke={tone.solid} strokeWidth={1.5} />
      <SvgText
        x={100}
        y={20}
        textAnchor="middle"
        fontFamily={FONTS.mono}
        fontSize={11}
        fill={tone.ink}
        fontWeight="700"
      >
        train · 150 m
      </SvgText>
      <Line x1={40} y1={100} x2={230} y2={100} stroke={T.muted} strokeWidth={1.5} />
      <Line x1={40} y1={96} x2={40} y2={104} stroke={T.muted} strokeWidth={1.5} />
      <Line x1={230} y1={96} x2={230} y2={104} stroke={T.muted} strokeWidth={1.5} />
      <SvgText
        x={135}
        y={114}
        textAnchor="middle"
        fontFamily={FONTS.mono}
        fontSize={10}
        fill={T.muted}
      >
        platform · 350 m
      </SvgText>
    </Svg>
  );
};

/**
 * Screen-shaped skeleton for the Challenges hub — mirrors the real layout (two
 * "today" cards, a 6-tile stat grid, a heatmap card, an accuracy-by-topic card, a
 * leaderboard card and a past-questions list) so there's no layout jump on the
 * initial fetch. Lives inside the same ScrollView/padding the real content uses.
 * Pure RN + the core <Skeleton> primitive (cross-platform).
 */
export const ChallengesHubSkeleton = (): JSX.Element => {
  const base = T.surfaceAlt;
  return (
    <View style={sk.root} pointerEvents="none">
      {/* TODAY'S CHALLENGES — two cards */}
      <View style={{ gap: 11 }}>
        {[0, 1].map((i) => (
          <View key={i} style={sk.todayCard}>
            <View style={sk.todayStripe} />
            <View style={{ padding: 15 }}>
              <View style={sk.todayHead}>
                <Skeleton width={42} height={42} radius={12} color={base} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Skeleton width="40%" height={9} color={base} />
                  <Skeleton width="65%" height={14} color={base} />
                </View>
                <Skeleton width={34} height={13} color={base} />
              </View>
              <Skeleton width="55%" height={12} color={base} style={{ marginBottom: 13 }} />
              <Skeleton width="100%" height={40} radius={10} color={base} />
            </View>
          </View>
        ))}
      </View>

      {/* STATS GRID — 6 tiles, 3 columns × 2 rows */}
      <View style={sk.statGrid}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={sk.statCard}>
            <Skeleton width={14} height={14} radius={4} color={base} />
            <Skeleton width="60%" height={16} color={base} style={{ marginTop: 4 }} />
            <Skeleton width="80%" height={9} color={base} style={{ marginTop: 6 }} />
          </View>
        ))}
      </View>

      {/* HEATMAP CARD */}
      <View style={sk.card}>
        <View style={sk.heatTop}>
          <Skeleton width={90} height={11} color={base} />
          <Skeleton width={80} height={9} color={base} />
        </View>
        <View style={sk.heatBody}>
          <View style={{ gap: 4 }}>
            {Array.from({ length: 7 }).map((_, day) => (
              <View key={day} style={{ flexDirection: 'row', gap: 4 }}>
                {Array.from({ length: HEAT_WEEKS_SK }).map((__, w) => (
                  <Skeleton key={w} width={14} height={14} radius={3} color={base} />
                ))}
              </View>
            ))}
          </View>
          <View style={sk.heatSummary}>
            <Skeleton width={70} height={22} color={base} />
            <Skeleton width="90%" height={11} color={base} style={{ marginTop: 6 }} />
          </View>
        </View>
      </View>

      {/* ACCURACY BY TOPIC CARD */}
      <View style={sk.card}>
        <View style={sk.heatTop}>
          <Skeleton width={120} height={11} color={base} />
          <Skeleton width={70} height={9} color={base} />
        </View>
        <Skeleton width="100%" height={34} radius={9} color={base} style={{ marginBottom: 12 }} />
        <View style={{ gap: 11 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <View key={i} style={{ gap: 6 }}>
              <View style={sk.rowBetween}>
                <Skeleton width="45%" height={12} color={base} />
                <Skeleton width={34} height={11} color={base} />
              </View>
              <Skeleton width="100%" height={6} radius={6} color={base} />
            </View>
          ))}
        </View>
      </View>

      {/* LEADERBOARD CARD — header + rows */}
      <View style={sk.card}>
        <View style={sk.lbHead}>
          <Skeleton width={30} height={30} radius={9} color={base} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton width="40%" height={13} color={base} />
            <Skeleton width="55%" height={10} color={base} />
          </View>
        </View>
        {Array.from({ length: 5 }).map((_, i) => (
          <View key={i} style={sk.lbRow}>
            <Skeleton width={26} height={13} color={base} />
            <Skeleton width={30} height={30} radius={15} color={base} />
            <Skeleton width="40%" height={13} color={base} style={{ flex: 1 }} />
            <Skeleton width={54} height={13} color={base} />
          </View>
        ))}
      </View>

      {/* PAST QUESTIONS — search + segment + rows */}
      <View>
        <Skeleton width={140} height={14} color={base} style={{ marginBottom: 10 }} />
        <View style={{ gap: 9, marginBottom: 11 }}>
          {/* search box only — the filter chips are gone (the page tab filters now) */}
          <Skeleton width="100%" height={38} radius={10} color={base} />
        </View>
        <View style={{ gap: 9 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <View key={i} style={sk.pastCard}>
              <Skeleton width={30} height={30} radius={8} color={base} />
              <View style={{ flex: 1, gap: 6 }}>
                <Skeleton width="80%" height={13} color={base} />
                <Skeleton width="50%" height={10} color={base} />
              </View>
              <Skeleton width={16} height={16} radius={4} color={base} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
};

const HEAT_WEEKS_SK = 4;

const sk = StyleSheet.create({
  // Matches the screen's ScrollView contentContainerStyle: padding 16, gap 16.
  root: { padding: 16, gap: 16 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // today
  todayCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    overflow: 'hidden',
  },
  todayStripe: { height: 5, backgroundColor: T.surfaceAlt },
  todayHead: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 11 },
  // stats
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  statCard: {
    width: '31.5%',
    flexGrow: 1,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 11,
  },
  // card
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  heatTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  heatBody: { flexDirection: 'row', gap: 10 },
  heatSummary: { flex: 1, justifyContent: 'center', paddingLeft: 6 },
  // leaderboard
  lbHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingBottom: 13,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  lbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
  },
  // past questions
  pastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    padding: 13,
  },
});

const styles = StyleSheet.create({
  row1: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: { fontFamily: FONTS.serif, fontSize: 23, color: T.ink, lineHeight: 26 },
  pageSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, marginTop: 2 },
  secHead: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginBottom: 10 },
  secLabel: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  secEyebrow: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, letterSpacing: 0.4 },
  primaryBtn: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold },
  lbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderBottomColor: T.lineSoft,
  },
  lbRank: { width: 26, fontFamily: FONTS.monoBold, fontSize: 13 },
  lbName: { flex: 1, fontFamily: FONTS.sans, fontSize: 13.5, color: T.ink },
  lbStreak: { fontFamily: FONTS.mono, fontSize: 11.5, color: ORANGE.ink, fontWeight: '600' },
  lbXp: {
    fontFamily: FONTS.monoBold,
    fontSize: 13,
    color: T.ink,
    minWidth: 54,
    textAlign: 'right',
  },
  celOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 120,
    backgroundColor: 'rgba(18,16,14,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    overflow: 'hidden',
  },
  celCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: T.surface,
    borderRadius: 22,
    paddingTop: 30,
    paddingBottom: 24,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  celIcon: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  celTitle: { fontFamily: FONTS.serif, fontSize: 21, color: T.ink, textAlign: 'center' },
  celSub: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    marginTop: 5,
    lineHeight: 19,
    textAlign: 'center',
  },
  celXp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 999,
  },
  celXpNum: { fontFamily: FONTS.monoBold, fontSize: 22 },
  celXpUnit: { fontFamily: FONTS.monoBold, fontSize: 11 },
  celStreak: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 13 },
  celStreakText: { fontFamily: FONTS.sansBold, fontSize: 13, color: ORANGE.ink },
  celBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    width: '100%',
    borderRadius: 10,
    marginTop: 20,
  },
  celBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 14 },
});

export { ST };
