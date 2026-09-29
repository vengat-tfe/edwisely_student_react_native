// Shared presentational pieces for the Case Study module (1:1 with the prototype).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Dimensions,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Skeleton, Touchable } from '@core/components';

import { Icon } from './Icons';
import { FONTS, inkOn, ORANGE, ST, T, TONE, type Tone } from './theme';
import type { CaseItem, ChatMsg, RubricRow } from './types';
import { RUBRIC_STATUS } from './data/caseStudy';

// seconds → "HH:MM:SS" (always shows the hours group, e.g. 00:07:30).
const hhmmss = (secs: number): string => {
  const s = Math.max(0, secs);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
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

// Diagonal solid→ink gradient (1:1 with the prototype's Avatar). Per-color id is
// deterministic and safe with many avatars on screen.
export const Avatar = ({
  initials,
  size = 34,
  tone = ORANGE,
}: {
  initials: string;
  size?: number;
  tone?: Tone;
}): JSX.Element => {
  const gid = `csav-${tone.solid.replace('#', '')}-${tone.ink.replace('#', '')}`;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2={size} y2={size} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={tone.solid} />
            <Stop offset="1" stopColor={tone.ink} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${gid})`} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text style={{ color: '#fff', fontSize: size * 0.38, fontFamily: FONTS.sansBold }}>
          {initials}
        </Text>
      </View>
    </View>
  );
};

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
      <Text style={[styles.timerText, { color: col }]}>{hhmmss(s)}</Text>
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
    {/* #2: title and subtitle WRAP instead of truncating to one line. On the case screens the
        title IS the case study title, and the report/time-out subtitles carry it too — cut to a
        single line with an ellipsis there was no way for the student to read it in full. Every
        short, fixed header ("Case study", "Your report") still renders on one line. */}
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={styles.pageTitle}>{title}</Text>
      {subtitle ? <Text style={styles.pageSub}>{subtitle}</Text> : null}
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

// epoch ms → "16:23" (24-hour, device-local time) for the chat timestamp — #22: same format as web.
const clockLabel = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const MsgBubble = ({
  m,
  roleColorFor,
  showTime,
}: {
  m: ChatMsg;
  roleColorFor: (name: string) => Tone;
  /** #22 / #31: render the send time under the bubble (group chat, matching web). */
  showTime?: boolean;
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
          <Avatar initials={initials} size={30} tone={col} />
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
        {showTime && m.at != null ? (
          <Text style={[styles.msgTime, self ? styles.msgTimeSelf : null]}>{clockLabel(m.at)}</Text>
        ) : null}
      </View>
    </View>
  );
};

// One pulsing dot for the typing indicator. Plain View + opacity/translateY (native
// driver), so it's Fabric-safe (no transform wrapping an SVG).
const TypingDot = ({ delay }: { delay: number }): JSX.Element => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]),
    );
    const t = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [delay, v]);
  return (
    <Animated.View
      style={[
        styles.typingDot,
        {
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) }],
        },
      ]}
    />
  );
};

// Animated "Facilitator is typing" bubble — used in both individual and group chat.
export const TypingBubble = (): JSX.Element => (
  <View style={styles.msgRow}>
    <View style={[styles.aiAvatar, { backgroundColor: TONE.soft }]}>
      <Icon.sparkles size={14} color={TONE.solid} />
    </View>
    <View style={{ maxWidth: '82%' }}>
      <Text style={[styles.msgName, { color: TONE.ink }]}>Facilitator</Text>
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: TONE.soft,
            borderColor: `${TONE.solid}33`,
            borderWidth: 1,
            borderTopLeftRadius: 4,
          },
        ]}
      >
        <View style={styles.typingDots}>
          <TypingDot delay={0} />
          <TypingDot delay={150} />
          <TypingDot delay={300} />
        </View>
      </View>
    </View>
  </View>
);

// Right-side drawer that slides in (right→left) on open and out (left→right) on
// close. Stays mounted through the exit animation, then unmounts.
const SCREEN_W = Dimensions.get('window').width;
export const SlideDrawer = ({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}): JSX.Element | null => {
  const [mounted, setMounted] = useState(open);
  const tx = useRef(new Animated.Value(SCREEN_W)).current;
  const backdrop = useRef(new Animated.Value(0)).current;
  // Keep the last content so it stays visible while sliding out (the parent may
  // clear its children — e.g. transcript=null — the moment close is requested).
  const retained = useRef<ReactNode>(null);
  if (open) retained.current = children;
  useEffect(() => {
    if (open) {
      setMounted(true);
      Animated.parallel([
        Animated.timing(tx, { toValue: 0, duration: 260, useNativeDriver: true }),
        Animated.timing(backdrop, { toValue: 1, duration: 260, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(tx, { toValue: SCREEN_W, duration: 220, useNativeDriver: true }),
        Animated.timing(backdrop, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [open, tx, backdrop]);
  if (!mounted) return null;
  return (
    <View style={styles.drawerOverlay}>
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.drawerBackdrop, { opacity: backdrop }]}
      >
        <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
          <View style={StyleSheet.absoluteFill} />
        </Touchable>
      </Animated.View>
      <Animated.View style={[styles.drawerPanel, { transform: [{ translateX: tx }] }]}>
        {open ? children : retained.current}
      </Animated.View>
    </View>
  );
};

export const PerfHero = ({
  score,
  label,
  tone = TONE,
  badge,
}: {
  score: number;
  label: string;
  tone?: Tone;
  /** IOS_009: optional pill under the score (e.g. "Content Quality: 0"), matching web. */
  badge?: string;
}): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const gid = `csperf-${tone.solid.replace('#', '')}`;
  return (
    <View
      style={[styles.perfHero, { backgroundColor: tone.solid }]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (s.w === width && s.h === height ? s : { w: width, h: height }));
      }}
    >
      {size.w > 0 ? (
        <Svg style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
          <Defs>
            <LinearGradient
              id={gid}
              x1="0"
              y1="0"
              x2={size.w}
              y2={size.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={tone.solid} />
              <Stop offset="1" stopColor={tone.ink} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${gid})`} />
        </Svg>
      ) : null}
      <Ring value={score} size={62} stroke={7} color="#fff" track="rgba(255,255,255,0.25)">
        <Text style={styles.perfRingText}>{score}</Text>
      </Ring>
      <View style={{ flex: 1 }}>
        <Text style={styles.perfLabel}>{label.toUpperCase()}</Text>
        <Text style={styles.perfScore}>{score} / 100</Text>
        {badge ? (
          <View style={styles.perfBadge}>
            <Text style={styles.perfBadgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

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

// IOS_009: web-style breakdown table (CRITERION | LEVEL | RATING) used by the Individual and
// Group reports. Rating text is coloured off the rubric status (Below = red, Met = plum,
// Exceeded = green) and the level is shown as a plain number, matching the web layout.
const RATING_LABEL: Record<RubricRow['status'], string> = {
  Exceeded: 'Exceeded',
  Met: 'Met',
  'Not met': 'Below',
};
export const RubricTable = ({ rows }: { rows: RubricRow[] }): JSX.Element => (
  <View>
    <View style={[styles.rubricTableRow, styles.rubricTableHead]}>
      <Text style={[styles.rubricTableHeadText, { flex: 1 }]}>CRITERION</Text>
      <Text style={[styles.rubricTableHeadText, styles.rubricTableLevel]}>LEVEL</Text>
      <Text style={[styles.rubricTableHeadText, styles.rubricTableRating]}>RATING</Text>
    </View>
    {rows.map((rw, i) => {
      const st = RUBRIC_STATUS[rw.status];
      return (
        <View
          key={i}
          style={[styles.rubricTableRow, i < rows.length - 1 ? styles.rubricTableBorder : null]}
        >
          <Text style={[styles.rubricTableCriterion, { flex: 1 }]}>{rw.criterion}</Text>
          <Text style={[styles.rubricTableLevelText, styles.rubricTableLevel]}>{rw.level}</Text>
          <Text style={[styles.rubricTableRatingText, styles.rubricTableRating, { color: st.fg }]}>
            {RATING_LABEL[rw.status]}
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

// One placeholder case card — mirrors `renderTile`'s real layout in
// CaseStudyListScreen (card container, head row with icon + eyebrow/title + badge,
// deadline box, foot row with faculty + Start). Shown during the INITIAL list fetch.
const SkelCard = (): JSX.Element => (
  <View style={styles.skelCard}>
    <View style={styles.skelHeadRow}>
      <Skeleton width={44} height={44} radius={12} color={T.surfaceAlt} />
      <View style={styles.skelHeadText}>
        <Skeleton width="42%" height={11} radius={4} color={T.surfaceAlt} />
        <Skeleton width="78%" height={17} radius={5} color={T.surfaceAlt} />
      </View>
      <Skeleton width={66} height={22} radius={999} color={T.surfaceAlt} />
    </View>
    <Skeleton width="100%" height={46} radius={12} color={T.surfaceAlt} />
    <View style={styles.skelFootRow}>
      <Skeleton width="48%" height={14} radius={5} color={T.surfaceAlt} />
      <Skeleton width={92} height={38} radius={12} color={T.surfaceAlt} />
    </View>
  </View>
);

/**
 * Screen-shaped skeleton for the Case Study list. Renders ~6 placeholder cards
 * that mirror the real card layout so there's no jump when data arrives. Pure RN +
 * core `<Skeleton>` (cross-platform).
 */
// Bottom sheet that slides up from the bottom edge. A plain absolute-fill overlay (NOT a native
// Modal) so the global loader / toast / alert hosts still render above it. Stays mounted through
// the exit animation, then unmounts. `footer` is pinned below the scrollable body.
const SCREEN_H = Dimensions.get('window').height;
export const BottomSheet = ({
  open,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}): JSX.Element | null => {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(open);
  const ty = useRef(new Animated.Value(SCREEN_H)).current;
  const backdrop = useRef(new Animated.Value(0)).current;
  // Keep the last content visible while sliding out (the parent clears it on close).
  const retained = useRef<{ body: ReactNode; footer: ReactNode }>({ body: null, footer: null });
  if (open) retained.current = { body: children, footer };
  useEffect(() => {
    if (open) {
      setMounted(true);
      Animated.parallel([
        Animated.timing(ty, { toValue: 0, duration: 260, useNativeDriver: true }),
        Animated.timing(backdrop, { toValue: 1, duration: 260, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(ty, { toValue: SCREEN_H, duration: 220, useNativeDriver: true }),
        Animated.timing(backdrop, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [open, ty, backdrop]);
  // ⚠️ PLATFORM: Android-only — the hardware back button closes the sheet (instead of leaving the
  // screen). iOS has no hardware back; there the sheet closes via the backdrop / close button.
  useEffect(() => {
    if (!open || Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);
  if (!mounted) return null;
  const body = open ? children : retained.current.body;
  const foot = open ? footer : retained.current.footer;
  return (
    <View style={styles.sheetOverlay}>
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.drawerBackdrop, { opacity: backdrop }]}
      >
        <Touchable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
          <View style={StyleSheet.absoluteFill} />
        </Touchable>
      </Animated.View>
      <Animated.View
        style={[
          styles.sheetPanel,
          { maxHeight: SCREEN_H * 0.88 - insets.top, transform: [{ translateY: ty }] },
        ]}
      >
        <View style={styles.sheetGrip} />
        <ScrollView
          style={styles.sheetScroll}
          contentContainerStyle={styles.sheetBody}
          showsVerticalScrollIndicator={false}
        >
          {body}
        </ScrollView>
        {foot ? (
          <View style={[styles.sheetFooter, { paddingBottom: insets.bottom + 12 }]}>{foot}</View>
        ) : (
          <View style={{ height: insets.bottom }} />
        )}
      </Animated.View>
    </View>
  );
};

/** Full details of one case on the picker, shown in a BottomSheet before the student picks it. */
export const CaseDetailSheet = ({
  item,
  onClose,
  action,
}: {
  item: CaseItem | null;
  onClose: () => void;
  /** Footer CTA. `null` → read-only (e.g. a completed case): no pick button. */
  action: { label: string; disabled: boolean; onPress: () => void } | null;
}): JSX.Element | null => (
  <BottomSheet
    open={!!item}
    onClose={onClose}
    footer={
      item && action ? (
        <PrimaryButton
          label={action.label}
          icon={action.disabled ? null : 'check'}
          disabled={action.disabled}
          onPress={action.onPress}
        />
      ) : null
    }
  >
    {item ? (
      <>
        <View style={styles.sheetHeadRow}>
          <View style={styles.sheetTags}>
            <Chip
              mono
              color={item.mode === 'solo' ? ORANGE.ink : TONE.ink}
              bg={item.mode === 'solo' ? ORANGE.soft : TONE.soft}
            >
              {item.mode === 'solo' ? 'Solo' : 'Group'}
            </Chip>
            {item.bloom ? <Chip mono>{item.bloom}</Chip> : null}
            {item.durationMins > 0 ? (
              <View style={styles.row2}>
                <Icon.clock size={12} color={T.mutedSoft} />
                <Text style={styles.sheetMeta}>{item.durationMins}m</Text>
              </View>
            ) : null}
            {item.selected ? (
              <View style={[styles.sheetPill, { backgroundColor: TONE.solid }]}>
                <Icon.check size={10} color={inkOn(TONE.solid)} />
                <Text style={[styles.sheetPillText, { color: inkOn(TONE.solid) }]}>YOUR PICK</Text>
              </View>
            ) : null}
          </View>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.sheetClose}>
            <Icon.x size={15} color={T.muted} />
          </Touchable>
        </View>
        <Text style={styles.sheetTitle}>{item.title}</Text>
        {item.subject ? <Text style={styles.sheetSubject}>{item.subject}</Text> : null}
        {/* Exactly the case's Context → Problem Statement → Key Facts sections (matched by their
            fixed section_title), then the topics. Discussion questions stay in the case brief. */}
        {item.context ? (
          <View style={styles.sheetSection}>
            <Text style={styles.sheetEyebrow}>CONTEXT</Text>
            <Text style={styles.sheetBodyInk}>{item.context}</Text>
          </View>
        ) : null}
        {item.scenario ? (
          <View style={styles.sheetSection}>
            <Text style={styles.sheetEyebrow}>PROBLEM STATEMENT</Text>
            <Text style={styles.sheetBodyInk}>{item.scenario}</Text>
          </View>
        ) : null}
        {item.keyFacts?.length ? (
          <View style={styles.sheetSection}>
            <Text style={styles.sheetEyebrow}>KEY FACTS</Text>
            {/* Matches web: plain list, round plum dot + ink text, roomy spacing (no shaded box). */}
            <View style={styles.sheetFacts}>
              {item.keyFacts.map((f, i) => (
                <View key={i} style={styles.sheetFactRow}>
                  <View style={styles.sheetDot} />
                  <Text style={styles.sheetFactText}>{f}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        {item.tags.length > 0 ? (
          <View style={styles.sheetSection}>
            <Text style={styles.sheetEyebrow}>TOPICS COVERED</Text>
            <View style={styles.sheetTags}>
              {item.tags.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </View>
          </View>
        ) : null}
      </>
    ) : null}
  </BottomSheet>
);

export const CaseStudyListSkeleton = (): JSX.Element => (
  <View style={styles.skelScreen}>
    {Array.from({ length: 6 }).map((_, i) => (
      <SkelCard key={i} />
    ))}
  </View>
);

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
  // Same mono 10 as the sender label, muted, so the time reads as metadata rather than content.
  msgTime: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft, marginTop: 3 },
  msgTimeSelf: { textAlign: 'right' },
  bubble: { paddingVertical: 10, paddingHorizontal: 13, borderRadius: 14 },
  typingDots: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 3 },
  typingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: TONE.solid },
  drawerOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 130,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  sheetOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 130, justifyContent: 'flex-end' },
  sheetPanel: {
    backgroundColor: T.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  sheetGrip: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: T.line,
    marginTop: 8,
    marginBottom: 4,
  },
  sheetScroll: { flexGrow: 0 },
  sheetBody: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 18 },
  sheetFooter: {
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  sheetHeadRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  sheetTags: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  sheetMeta: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  sheetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  sheetPillText: { fontFamily: FONTS.monoBold, fontSize: 10, letterSpacing: 0.4 },
  sheetClose: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: T.surfaceAlt,
  },
  sheetTitle: { fontFamily: FONTS.sansBold, fontSize: 18, lineHeight: 24, color: T.ink },
  sheetSubject: { fontSize: 12.5, color: T.muted, marginTop: 3 },
  sheetSection: { marginTop: 18 },
  // Section headings: bold mono at 11px in ink (the 10px muted version read as regular text).
  sheetEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: T.ink,
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  sheetBodyInk: { fontSize: 13, color: T.ink, lineHeight: 21 },
  sheetBodyMuted: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 20 },
  sheetFacts: { gap: 12 },
  sheetFactRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  // Centred on the first line: (lineHeight 21 - dot 7) / 2 = 7.
  sheetDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: TONE.solid, marginTop: 7 },
  sheetFactText: { flex: 1, fontSize: 13, color: T.ink, lineHeight: 21 },
  drawerBackdrop: { backgroundColor: 'rgba(18,16,14,0.5)' },
  drawerPanel: { width: '92%', maxWidth: 380, height: '100%', backgroundColor: T.bg },
  perfHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    borderRadius: 16,
    padding: 16,
    overflow: 'hidden',
  },
  perfRingText: { fontFamily: FONTS.monoBold, fontSize: 16, color: '#fff' },
  perfLabel: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: 'rgba(255,255,255,0.9)',
    letterSpacing: 0.4,
  },
  perfScore: { fontFamily: FONTS.sansBold, fontSize: 22, color: '#fff', marginTop: 2 },
  perfBadge: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  perfBadgeText: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, color: '#fff' },
  // IOS_009: breakdown table (CRITERION | LEVEL | RATING)
  rubricTableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 10 },
  rubricTableHead: { paddingTop: 0, paddingBottom: 9 },
  rubricTableBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  rubricTableHeadText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9,
    letterSpacing: 0.4,
    color: T.mutedSoft,
  },
  rubricTableLevel: { width: 46, textAlign: 'center' },
  rubricTableRating: { width: 66, textAlign: 'right' },
  rubricTableCriterion: { fontSize: 12.5, color: T.ink, fontFamily: FONTS.sansSemibold },
  rubricTableLevelText: { fontSize: 12.5, color: T.ink, fontFamily: FONTS.mono },
  rubricTableRatingText: { fontSize: 12, fontFamily: FONTS.sansBold },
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
  // Skeleton — mirrors the list screen's ScrollView contentContainer + card.
  skelScreen: { padding: 16, gap: 14 },
  skelCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderLeftWidth: 3,
    borderLeftColor: T.line,
    borderRadius: 18,
    padding: 16,
    gap: 14,
  },
  skelHeadRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
  skelHeadText: { flex: 1, minWidth: 0, gap: 8 },
  skelFootRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
