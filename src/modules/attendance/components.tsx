// Shared presentational pieces for the Attendance module (1:1 with the prototype).
import type { ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { Skeleton, Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, ST, T } from './theme';

/** First-paint placeholder for the Overview tab (ring + trend + by-course rows). */
export const AttendanceSkeleton = (): JSX.Element => (
  <View style={{ gap: 16 }}>
    <View style={skelStyles.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Skeleton width={76} height={76} radius={38} />
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton width="60%" height={14} />
          <Skeleton width="80%" height={11} />
          <Skeleton width="50%" height={20} radius={8} />
        </View>
      </View>
    </View>
    <View style={skelStyles.card}>
      <Skeleton width={140} height={10} style={{ marginBottom: 12 }} />
      <Skeleton width="100%" height={70} radius={8} />
    </View>
    <View style={{ gap: 11 }}>
      {Array.from({ length: 4 }).map((_, i) => (
        <View key={i} style={skelStyles.card}>
          <Skeleton width="55%" height={13} style={{ marginBottom: 8 }} />
          <Skeleton width="100%" height={6} radius={3} />
        </View>
      ))}
    </View>
  </View>
);

const skelStyles = StyleSheet.create({
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 14,
  },
});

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

export const Ring = ({
  value,
  size = 46,
  stroke = 5,
  color,
  track = T.surfaceAlt,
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

export const PageHeader = ({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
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
  </View>
);

export const ELabel = ({ children }: { children: ReactNode }): JSX.Element => (
  <Text style={styles.eLabel}>{children}</Text>
);

export const EInput = ({
  value,
  onChange,
  placeholder,
  area,
  rows = 3,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  area?: boolean;
  rows?: number;
  error?: string | null;
}): JSX.Element => {
  const bad = !!error;
  return (
    <View>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={T.mutedSoft}
        multiline={area}
        textAlignVertical={area ? 'top' : 'center'}
        style={[
          styles.input,
          { borderColor: bad ? ST.danger : T.line },
          area ? { minHeight: rows * 22, paddingTop: 9 } : null,
        ]}
      />
      {bad ? <Text style={styles.inputError}>{error}</Text> : null}
    </View>
  );
};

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
  pageSub: { fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },
  eLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.ink,
    backgroundColor: T.surface,
  },
  inputError: { fontSize: 10.5, color: ST.danger, marginTop: 3 },
});
