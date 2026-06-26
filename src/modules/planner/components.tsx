// Shared presentational pieces for the My Planner module (1:1 with the prototype).
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { Skeleton, Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, inkOn, PRIMARY, ST, T } from './theme';

/** First-paint placeholder for either tab (task rows / goal card shape). */
export const PlannerSkeleton = ({ goals }: { goals?: boolean }): JSX.Element =>
  goals ? (
    <View style={{ gap: 14 }}>
      <View style={pSkel.card}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Skeleton width={56} height={56} radius={28} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="70%" height={14} />
            <Skeleton width="100%" height={6} radius={3} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          <Skeleton width={120} height={30} radius={8} />
          <Skeleton width={70} height={30} radius={8} />
        </View>
      </View>
      {Array.from({ length: 3 }).map((_, i) => (
        <Skeleton key={i} height={52} radius={12} />
      ))}
    </View>
  ) : (
    <View style={{ gap: 10 }}>
      {Array.from({ length: 6 }).map((_, i) => (
        <View key={i} style={pSkel.row}>
          <Skeleton width={22} height={22} radius={6} />
          <View style={{ flex: 1, gap: 7 }}>
            <Skeleton width="75%" height={13} />
            <Skeleton width="40%" height={10} />
          </View>
        </View>
      ))}
    </View>
  );

const pSkel = StyleSheet.create({
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 14,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
});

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

export const OverduePill = (): JSX.Element => (
  <View style={styles.overdue}>
    <Icon.flag size={9} color={ST.danger} />
    <Text style={styles.overdueText}>Overdue</Text>
  </View>
);

export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track = 'rgba(0,0,0,0.06)',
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

export const Ring = ({
  value,
  size = 46,
  stroke = 5,
  color,
  track = 'rgba(0,0,0,0.08)',
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color: string;
  track?: string;
  children?: ReactNode;
}): JSX.Element => {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const off = circ - (Math.min(100, value) / 100) * circ;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={track}
            strokeWidth={stroke}
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={`${circ}`}
            strokeDashoffset={off}
            strokeLinecap="round"
          />
        </G>
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
};

/** −/value/+ stepper used by the goal editor (1 … 20). */
export const Stepper = ({
  value,
  onChange,
  min = 1,
  max = 20,
}: {
  value: number;
  onChange: (v: number) => void;
  /** Lower bound — e.g. a goal's already-logged count, so the target can't drop below it. */
  min?: number;
  max?: number;
}): JSX.Element => {
  const atMin = value <= min;
  return (
    <View style={styles.stepper}>
      <Touchable
        accessibilityLabel="Decrease"
        disabled={atMin}
        onPress={() => onChange(Math.max(min, value - 1))}
        style={[styles.stepBtn, atMin ? { opacity: 0.4 } : null]}
      >
        <Text style={styles.stepSign}>−</Text>
      </Touchable>
      <Text style={styles.stepVal}>{value}</Text>
      <Touchable
        accessibilityLabel="Increase"
        onPress={() => onChange(Math.min(max, value + 1))}
        style={styles.stepBtn}
      >
        <Text style={styles.stepSign}>+</Text>
      </Touchable>
    </View>
  );
};

/** Solid CTA matching the prototype `primaryBtn`. */
export const PrimaryButton = ({
  label,
  leading,
  onPress,
  disabled,
  height = 34,
  fontSize = 13,
}: {
  label: string;
  leading?: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  height?: number;
  fontSize?: number;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    disabled={disabled}
    onPress={onPress}
    style={[styles.primaryBtn, { height, opacity: disabled ? 0.5 : 1 }]}
  >
    {leading}
    <Text style={[styles.primaryLabel, { fontSize }]}>{label}</Text>
  </Touchable>
);

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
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
  pageSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },
  overdue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: `${ST.danger}1A`,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  overdueText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: ST.danger,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    overflow: 'hidden',
    height: 38,
    backgroundColor: T.bg,
  },
  stepBtn: { width: 34, height: '100%', alignItems: 'center', justifyContent: 'center' },
  stepSign: { fontSize: 17, color: T.muted },
  stepVal: {
    width: 30,
    textAlign: 'center',
    fontFamily: FONTS.monoBold,
    fontSize: 14,
    color: T.ink,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: PRIMARY,
    borderRadius: 9,
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold, color: inkOn(PRIMARY) },
});
