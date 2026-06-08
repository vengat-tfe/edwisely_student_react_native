// Shared presentational pieces for the Case Study module (1:1 with the prototype).
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, inkOn, ORANGE, ST, T, TONE, type Tone } from './theme';
import type { ChatMsg, RubricRow } from './types';
import { RUBRIC_STATUS } from './data/caseStudy';

const mmss = (secs: number): string => {
  const s = Math.max(0, secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const Chip = ({
  children,
  color = T.muted,
  bg = T.surfaceAlt,
  mono,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  mono?: boolean;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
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

export const Stars = ({
  n,
  max = 5,
  color,
}: {
  n: number;
  max?: number;
  color: string;
}): JSX.Element => (
  <View style={styles.row2}>
    {Array.from({ length: max }).map((_, i) => (
      <View
        key={i}
        style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i < n ? color : T.line }}
      />
    ))}
  </View>
);

export const LevelDots = ({ level }: { level: number }): JSX.Element => (
  <View style={styles.row3}>
    {[1, 2, 3].map((l) => (
      <View
        key={l}
        style={{
          width: 7,
          height: 7,
          borderRadius: 2,
          backgroundColor: l <= level ? (level >= 3 ? ST.success : TONE.solid) : T.line,
        }}
      />
    ))}
  </View>
);

export const TimerPill = ({ secs, label }: { secs: number; label?: string }): JSX.Element => {
  const s = Math.max(0, secs);
  const low = s <= 120;
  const mid = s <= 300;
  const col = low ? ST.danger : mid ? ST.warning : T.ink;
  const bg = low ? ST.dangerSoft : mid ? ST.warningSoft : T.surfaceAlt;
  const bd = low ? ST.danger : mid ? ST.warning : T.line;
  return (
    <View style={[styles.timerPill, { backgroundColor: bg, borderColor: bd }]}>
      <Icon.clock size={12} color={low ? ST.danger : mid ? ST.warning : T.muted} />
      {label ? (
        <Text style={[styles.timerLabel, { color: col }]}>{label.toUpperCase()}</Text>
      ) : null}
      <Text style={[styles.timerText, { color: col }]}>{mmss(s)}</Text>
    </View>
  );
};

export const CreditChip = ({ left, total }: { left: number; total: number }): JSX.Element => {
  const out = left <= 0;
  return (
    <View style={[styles.creditChip, { backgroundColor: out ? ST.dangerSoft : TONE.soft }]}>
      <Icon.sparkles size={11} color={out ? ST.danger : TONE.solid} />
      <Text style={[styles.creditText, { color: out ? ST.danger : TONE.ink }]}>
        {left}/{total} AI
      </Text>
    </View>
  );
};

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
        <Text style={styles.pageSub} numberOfLines={1}>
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

/** Solid plum CTA matching the prototype `primaryBtn`. */
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
  tone = TONE,
  icon,
  height = 48,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: Tone;
  icon?: 'play' | 'check' | 'arrowRight' | null;
  height?: number;
}): JSX.Element => {
  const fg = inkOn(tone.solid);
  const Lead = icon === 'play' ? Icon.play : icon === 'check' ? Icon.check : null;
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
          {Lead ? <Lead size={16} color={fg} /> : null}
          <Text style={[styles.primaryLabel, { color: fg }]}>{label}</Text>
          {icon === 'arrowRight' ? <Icon.arrowRight size={15} color={fg} /> : null}
        </View>
      )}
    </Touchable>
  );
};

export const MsgBubble = ({
  m,
  roleColorFor,
}: {
  m: ChatMsg;
  roleColorFor: (name: string) => Tone;
}): JSX.Element => {
  const self = m.from === 'student';
  const ai = m.from === 'ai';
  const col = ai ? TONE : self ? ORANGE : roleColorFor(m.who ?? '');
  const initials = (m.who ?? '')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2);
  return (
    <View style={[styles.msgRow, self ? styles.msgRowSelf : null]}>
      {!self ? (
        ai ? (
          <View style={[styles.aiAvatar, { backgroundColor: TONE.soft }]}>
            <Icon.sparkles size={14} color={TONE.solid} />
          </View>
        ) : (
          <Avatar initials={initials} size={30} color={col.solid} />
        )
      ) : null}
      <View style={{ maxWidth: '82%' }}>
        {!self ? (
          <Text style={[styles.msgName, { color: col.ink }]}>
            {ai ? 'Facilitator' : m.who}
            {!ai && m.role ? ` · ${m.role}` : ''}
          </Text>
        ) : null}
        <View
          style={[
            styles.bubble,
            self
              ? { backgroundColor: ORANGE.solid, borderTopRightRadius: 4 }
              : ai
                ? {
                    backgroundColor: TONE.soft,
                    borderColor: `${TONE.solid}33`,
                    borderWidth: 1,
                    borderTopLeftRadius: 4,
                  }
                : {
                    backgroundColor: T.surface,
                    borderColor: T.line,
                    borderWidth: 1,
                    borderTopLeftRadius: 4,
                  },
          ]}
        >
          <Text
            style={{
              color: self ? inkOn(ORANGE.solid) : T.ink,
              fontSize: 13.5,
              fontFamily: FONTS.sans,
              lineHeight: 20,
            }}
          >
            {m.text}
          </Text>
        </View>
      </View>
    </View>
  );
};

export const PerfHero = ({ score, label }: { score: number; label: string }): JSX.Element => (
  <View style={[styles.perfHero, { backgroundColor: TONE.solid }]}>
    <Ring value={score} size={62} stroke={7} color="#fff" track="rgba(255,255,255,0.25)">
      <Text style={styles.perfRingText}>{score}</Text>
    </Ring>
    <View>
      <Text style={styles.perfLabel}>{label.toUpperCase()}</Text>
      <Text style={styles.perfScore}>{score} / 100</Text>
    </View>
  </View>
);

export const RubricRows = ({ rows }: { rows: RubricRow[] }): JSX.Element => (
  <View style={{ gap: 9 }}>
    {rows.map((rw, i) => {
      const st = RUBRIC_STATUS[rw.status];
      return (
        <View key={i} style={styles.rubricRow}>
          <Text style={styles.rubricCriterion}>{rw.criterion}</Text>
          <LevelDots level={rw.level} />
          <Text style={[styles.rubricStatus, { color: st.fg, backgroundColor: st.bg }]}>
            {rw.status.toUpperCase()}
          </Text>
        </View>
      );
    })}
  </View>
);

export const Card = ({ children }: { children: ReactNode }): JSX.Element => (
  <View style={styles.card}>{children}</View>
);

export const CardList = ({
  label,
  items,
  color,
  icon,
}: {
  label: string;
  items: string[];
  color: string;
  icon: 'check' | 'arrowUp';
}): JSX.Element => {
  const Ic = icon === 'check' ? Icon.check : Icon.arrowUp;
  return (
    <Card>
      <SecHead label={label} />
      <View style={{ gap: 7 }}>
        {items.map((s, i) => (
          <View key={i} style={styles.listItem}>
            <Ic size={14} color={color} style={{ marginTop: 1 }} />
            <Text style={styles.listText}>{s}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  row2: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row3: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  center: { alignItems: 'center', justifyContent: 'center' },
  chip: { alignSelf: 'flex-start', paddingVertical: 2, paddingHorizontal: 9, borderRadius: 999 },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 9,
  },
  timerLabel: { fontFamily: FONTS.monoBold, fontSize: 8.5, letterSpacing: 0.3 },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 14 },
  creditChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  creditText: { fontFamily: FONTS.monoBold, fontSize: 10.5 },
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
  pageSub: { fontSize: 11.5, color: T.muted, marginTop: 2 },
  secHead: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginBottom: 10 },
  secLabel: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  secEyebrow: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, letterSpacing: 0.4 },
  primaryBtn: {
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryLabel: { fontFamily: FONTS.sansSemibold, fontSize: 15 },
  msgRow: { flexDirection: 'row', gap: 9, alignItems: 'flex-start' },
  msgRowSelf: { flexDirection: 'row-reverse' },
  aiAvatar: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msgName: { fontFamily: FONTS.monoBold, fontSize: 10, marginBottom: 3 },
  bubble: { paddingVertical: 10, paddingHorizontal: 13, borderRadius: 14 },
  perfHero: { flexDirection: 'row', alignItems: 'center', gap: 15, borderRadius: 16, padding: 16 },
  perfRingText: { fontFamily: FONTS.monoBold, fontSize: 16, color: '#fff' },
  perfLabel: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: 'rgba(255,255,255,0.9)',
    letterSpacing: 0.4,
  },
  perfScore: { fontFamily: FONTS.sansBold, fontSize: 22, color: '#fff', marginTop: 2 },
  rubricRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rubricCriterion: {
    flex: 1,
    fontSize: 12.5,
    color: T.ink,
    fontFamily: FONTS.sansMedium,
    lineHeight: 17,
  },
  rubricStatus: {
    width: 70,
    textAlign: 'center',
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    paddingVertical: 2,
    borderRadius: 5,
    overflow: 'hidden',
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  listItem: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  listText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
});
