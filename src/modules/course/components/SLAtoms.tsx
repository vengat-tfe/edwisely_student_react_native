// Self-learning presentational atoms — transcribed 1:1 from the prototype's mobile
// self-learning helpers (MK, M_CARD, M_TITLE, M_BODY, mBtn, mGhost, SLMStepIcon, SLMSheet).
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon, type IconProps } from '../Icons';
import { fmtClock, pctCol, pctSoft } from '../selflearn/flow';
import { FONTS, inkOn, serifBold, ST, T, type Tone } from '../theme';

// ───── Text + box styles (prototype MK / M_CARD / M_TITLE / M_BODY) ─────

/** Mono uppercase kicker: 9.5 / 700 / ls 0.5. */
export const mk = (color: string): TextStyle => ({
  fontSize: 9.5,
  fontFamily: FONTS.monoBold,
  textTransform: 'uppercase',
  letterSpacing: 0.5,
  color,
});

/** Serif 700 title, line-height 1.2, ls -0.2. */
export const mTitle = (fs = 17): TextStyle => ({
  fontFamily: FONTS.serif,
  fontSize: fs,
  color: T.ink,
  lineHeight: Math.round(fs * 1.2),
  letterSpacing: -0.2,
  ...serifBold(T.ink),
});

/** Body copy: 12.5 / muted / line-height 1.5. Pass a size to override (line-height follows). */
export const mBody = (fs = 12.5): TextStyle => ({
  fontSize: fs,
  fontFamily: FONTS.sans,
  color: T.muted,
  lineHeight: Math.round(fs * 1.5),
});

export const slStyles = StyleSheet.create({
  /** M_CARD: surface, 1px line, r14, padding 14/15. */
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  /** Screen body stack: padding 14/14/24, gap 12. */
  stack: { paddingTop: 14, paddingHorizontal: 14, paddingBottom: 24, gap: 12 },
});

// ───── Buttons (prototype mBtn / mGhost) ─────

const btnShape = (h: number): ViewStyle => ({
  height: h,
  borderRadius: h >= 42 ? 12 : 9,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
});

/** Solid CTA. `arrow` appends the trailing arrow the prototype's `cta()` adds. */
export const SLButton = ({
  label,
  color,
  onPress,
  h = 46,
  fs = 14,
  arrow = false,
  arrowSize = 15,
  leading: Lead,
  disabled,
  style,
}: {
  label: string;
  color: string;
  onPress: () => void;
  h?: number;
  fs?: number;
  arrow?: boolean;
  /** 15 for the prototype's `cta()`; the material players use 14. */
  arrowSize?: number;
  leading?: ComponentType<IconProps>;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => {
  const fg = inkOn(color);
  return (
    <Touchable
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={[
        btnShape(h),
        { backgroundColor: color, paddingHorizontal: h >= 42 ? 18 : 13 },
        disabled ? { opacity: 0.45 } : null,
        style,
      ]}
    >
      {Lead ? <Lead size={Math.round(fs)} color={fg} /> : null}
      <Text style={[styles.btnLabel, { color: fg, fontSize: fs }]} numberOfLines={1}>
        {label}
      </Text>
      {arrow ? <Icon.arrowRight size={arrowSize} color={fg} /> : null}
    </Touchable>
  );
};

/** Outlined, neutral button. */
export const SLGhost = ({
  label,
  onPress,
  h = 46,
  fs = 13.5,
  leading: Lead,
  leadingColor = T.muted,
  leadingSize = 13,
  disabled,
  style,
}: {
  label: string;
  onPress: () => void;
  h?: number;
  fs?: number;
  leading?: ComponentType<IconProps>;
  leadingColor?: string;
  leadingSize?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    onPress={onPress}
    disabled={disabled}
    style={[
      btnShape(h),
      styles.ghost,
      { paddingHorizontal: h >= 42 ? 16 : 12 },
      disabled ? { opacity: 0.45 } : null,
      style,
    ]}
  >
    {Lead ? <Lead size={leadingSize} color={leadingColor} /> : null}
    <Text style={[styles.btnLabel, { color: T.ink, fontSize: fs }]} numberOfLines={1}>
      {label}
    </Text>
  </Touchable>
);

// ───── Chips ─────

/** Status chip: 9 / mono 700 / uppercase / ls 0.3, padding 3/8, pill. */
export const SLChip = ({
  label,
  fg,
  bg,
}: {
  label: string;
  fg: string;
  bg: string;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }]}>
    <Text style={[styles.chipText, { color: fg }]} numberOfLines={1}>
      {label}
    </Text>
  </View>
);

/** Attempt % chip: mono 10 / 700, padding 2/6, r5, colored against the module's pass marks. */
export const PctChip = ({
  pct,
  pass,
  floor,
}: {
  pct: number;
  pass: number;
  floor: number;
}): JSX.Element => (
  <View style={[styles.pct, { backgroundColor: pctSoft(pct, pass, floor) }]}>
    <Text style={[styles.pctText, { color: pctCol(pct, pass, floor) }]}>{Math.round(pct)}%</Text>
  </View>
);

// ───── Step state icon (prototype SLMStepIcon) ─────

export type SLIconState = 'done' | 'fail' | 'stuck' | 'locked' | 'warn' | 'current' | 'todo';

/** The attempt timer, in its own container so it stands out from the header (ISS_014). */
export const SLTimerChip = ({ sec }: { sec: number }): JSX.Element => {
  const low = sec <= 60;
  return (
    <View
      style={[
        chipStyles.timer,
        low ? { backgroundColor: ST.dangerSoft, borderColor: `${ST.danger}55` } : null,
      ]}
    >
      <Icon.clock size={13} color={low ? ST.danger : T.muted} />
      <Text style={[chipStyles.timerText, low ? { color: ST.danger } : null]}>{fmtClock(sec)}</Text>
    </View>
  );
};

/** Live "time spent" — its own 1 s tick, so the screen around it (a PDF, a WebView) never
 *  re-renders for it (ISS_002). */
export const SLTimeSpent = ({ secs }: { secs: () => number }): JSX.Element => {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <View style={chipStyles.timer}>
      <Icon.clock size={13} color={T.muted} />
      <Text style={chipStyles.timerText}>{fmtClock(secs())}</Text>
    </View>
  );
};

/** Shown while the device is offline; goes away by itself when the connection returns (ISS_040). */
export const SLOfflineBanner = (): JSX.Element => (
  <View style={chipStyles.offline} accessibilityRole="alert">
    <Icon.info size={14} color={ST.warning} style={{ marginTop: 1 }} />
    <Text style={chipStyles.offlineText}>
      You’re offline. Your work is kept and sends when you’re back online.
    </Text>
  </View>
);

const chipStyles = StyleSheet.create({
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surfaceAlt,
  },
  timerText: { fontFamily: FONTS.monoBold, fontSize: 12.5, color: T.ink },
  offline: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    paddingVertical: 9,
    paddingHorizontal: 14,
    backgroundColor: ST.warningSoft,
    borderBottomWidth: 1,
    borderBottomColor: `${ST.warning}33`,
  },
  offlineText: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: FONTS.sans, color: T.ink },
});

export const SLStepIcon = ({
  state,
  tone,
  size = 22,
}: {
  state: SLIconState;
  tone: Tone;
  size?: number;
}): JSX.Element => {
  const s = size;
  const round = { width: s, height: s, borderRadius: s / 2 } as const;
  const ring = Math.max(3, Math.round(s * 0.24));
  if (state === 'done')
    return (
      <View style={[round, styles.center, { backgroundColor: ST.success }]}>
        <Icon.check size={Math.round(s * 0.52)} color="#fff" strokeWidth={2.6} />
      </View>
    );
  if (state === 'fail')
    return (
      <View style={[round, styles.center, { backgroundColor: ST.danger }]}>
        <Icon.x size={Math.round(s * 0.46)} color="#fff" strokeWidth={2.6} />
      </View>
    );
  if (state === 'stuck')
    return (
      <Svg width={s} height={s} viewBox="0 0 24 24">
        <Path d="M12 2.5l10.5 19h-21z" fill={ST.danger} />
        <Path d="M12 10v5M12 18.2v.3" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" />
      </Svg>
    );
  if (state === 'locked')
    return (
      <View style={[round, styles.center, { backgroundColor: T.chip }]}>
        <Icon.lock size={Math.round(s * 0.5)} color={T.muted} strokeWidth={2} />
      </View>
    );
  if (state === 'warn')
    return (
      <View
        style={[
          round,
          { borderWidth: ring, borderColor: ST.warning, backgroundColor: ST.warningSoft },
        ]}
      />
    );
  if (state === 'current')
    return (
      <View
        style={[round, { borderWidth: ring, borderColor: tone.solid, backgroundColor: T.surface }]}
      />
    );
  return (
    <View style={[round, { borderWidth: 1.5, borderColor: T.line, backgroundColor: T.surface }]} />
  );
};

// ───── Bottom sheet (prototype SLMSheet) ─────
// An absolute-fill overlay, NOT a native Modal — so the global toast/loader render above it
// (CLAUDE.md overlay rule). Fades the scrim and slides the sheet up by animating `bottom`:
// no transform, since a transform over react-native-svg icons throws on the New Arch.

const EASE = Easing.bezier(0.2, 0.7, 0.3, 1);

export const SLSheet = ({
  title,
  sub,
  onClose,
  footer,
  bottomInset,
  children,
}: {
  title: string;
  sub?: string;
  onClose: () => void;
  footer?: ReactNode;
  /** Device bottom inset — clears the home indicator / Android nav bar. */
  bottomInset: number;
  children?: ReactNode;
}): JSX.Element => {
  const fade = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(-Dimensions.get('window').height)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: false }),
      Animated.timing(lift, { toValue: 0, duration: 280, easing: EASE, useNativeDriver: false }),
    ]).start();
  }, [fade, lift]);

  return (
    <View style={[StyleSheet.absoluteFill, styles.sheetLayer]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: fade }]}>
        <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View accessibilityLabel={title} style={[styles.sheet, { bottom: lift }]}>
        <View style={styles.handleRow}>
          <View style={styles.handle} />
        </View>
        <View style={styles.sheetHead}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.sheetTitle}>{title}</Text>
            {sub ? <Text style={styles.sheetSub}>{sub}</Text> : null}
          </View>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.sheetClose}>
            <Icon.x size={15} color={T.muted} />
          </Touchable>
        </View>
        <ScrollView
          style={styles.sheetBody}
          contentContainerStyle={{
            paddingTop: 4,
            paddingHorizontal: 16,
            paddingBottom: 16 + (footer ? 0 : bottomInset),
          }}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {footer ? (
          <View style={[styles.sheetFoot, { paddingBottom: 16 + bottomInset }]}>{footer}</View>
        ) : null}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  btnLabel: { fontFamily: FONTS.sansSemibold, flexShrink: 1 },
  ghost: { borderWidth: 1, borderColor: T.line, backgroundColor: T.surface },
  chip: { paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, flexShrink: 0 },
  chipText: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  pct: { paddingVertical: 2, paddingHorizontal: 6, borderRadius: 5 },
  pctText: { fontFamily: FONTS.monoBold, fontSize: 10 },
  // sheet
  sheetLayer: { zIndex: 85, justifyContent: 'flex-end' },
  scrim: { backgroundColor: 'rgba(18,16,14,0.5)' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '86%',
    overflow: 'hidden',
  },
  handleRow: { alignItems: 'center', paddingTop: 8 },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: T.line },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  sheetTitle: {
    fontSize: 17,
    fontFamily: FONTS.serif,
    color: T.ink,
    lineHeight: 21,
    ...serifBold(T.ink),
  },
  sheetSub: { fontSize: 11.5, fontFamily: FONTS.sans, color: T.mutedSoft, marginTop: 1 },
  sheetClose: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: { flexGrow: 0 },
  sheetFoot: {
    flexDirection: 'row',
    gap: 9,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
});
