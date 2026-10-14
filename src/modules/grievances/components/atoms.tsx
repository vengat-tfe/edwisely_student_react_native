// Presentational atoms for the Grievances flow — each transcribed from the prototype CSS
// (Student_Mobile_Grievances.html). Local to this module by design (CONVENTIONS →
// "Components — reuse core first"): nothing here is shared with another module, and core
// components are untouched.
import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import type { PillTone } from '../data';
import { Icon, type IconName } from '../Icons';
import { C, FONTS, T } from '../theme';

// ── box-shadow → platform shadows ───────────────────────────────────
// ⚠️ PLATFORM: CSS box-shadow has no single RN equivalent — iOS uses shadow* props, Android
// uses `elevation` (a softer, grey approximation; it can't be tinted). Looks close, not identical.
const shadow = (color: string, opacity: number, radius: number, y: number): ViewStyle =>
  Platform.select<ViewStyle>({
    ios: {
      shadowColor: color,
      shadowOpacity: opacity,
      shadowRadius: radius,
      shadowOffset: { width: 0, height: y },
    },
    android: { elevation: 3 },
    default: {},
  });

// ── AppHeader (.app-header + .breadcrumb + .app-title) ──────────────
// The prototype's fake 44px `.statusbar` is replaced by the real top safe-area inset.
export const AppHeader = ({
  crumbs,
  title,
  sub,
  onBack,
  right,
}: {
  crumbs: string[];
  title: string;
  sub?: string;
  onBack?: () => void;
  right?: ReactNode;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <>
      <View style={[styles.statusbar, { height: insets.top }]} />
      <View style={styles.appHeader}>
        {onBack ? (
          <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.iconBtn}>
            <Icon.chevL size={16} color={T.muted} />
          </Touchable>
        ) : null}
        <View style={styles.titleBlock}>
          <View style={styles.breadcrumb}>
            <View style={styles.sparkle}>
              <Icon.scale size={11} color={C.accent} />
            </View>
            <Text style={styles.crumbs} numberOfLines={1}>
              {crumbs.map((c, i) => (
                <Text key={`${c}-${i}`}>
                  {i ? <Text style={styles.crumbSep}>/</Text> : null}
                  {c}
                </Text>
              ))}
            </Text>
          </View>
          <Text style={styles.appTitle} numberOfLines={1}>
            {title}
          </Text>
          {sub ? (
            <Text style={styles.appSub} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </>
  );
};

// ── Pill (.gv-pill) ─────────────────────────────────────────────────
const PILL: Record<PillTone, { bg: string; fg: string; border?: string }> = {
  new: { bg: T.chip, fg: T.muted },
  warn: { bg: C.warningSoft, fg: C.warning },
  primary: { bg: C.primarySoft, fg: C.primaryInk },
  resolved: { bg: C.successSoft, fg: C.success },
  closed: { bg: T.surfaceAlt, fg: T.mutedSoft },
  accent: { bg: C.accentSoft, fg: C.accentInk },
  soft: { bg: T.surfaceAlt, fg: T.ink2 },
  danger: { bg: C.dangerSoft, fg: C.danger },
};

export const Pill = ({
  tone,
  label,
  icon,
}: {
  tone: PillTone;
  label: string;
  icon?: IconName;
}): JSX.Element => {
  const t = PILL[tone];
  const I = icon ? Icon[icon] : null;
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }]}>
      {I ? <I size={10} color={t.fg} /> : null}
      <Text style={[styles.pillText, { color: t.fg }]}>{label}</Text>
    </View>
  );
};

// ── Card (.a-card + .a-card-head) ───────────────────────────────────
export const Card = ({
  kick,
  title,
  sub,
  style,
  children,
}: {
  kick?: string;
  title?: string;
  sub?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}): JSX.Element => (
  <View style={[styles.card, style]}>
    {kick || title || sub ? (
      <View style={styles.cardHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {kick ? <Text style={styles.cardKick}>{kick}</Text> : null}
          {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
          {sub ? <Text style={styles.cardSub}>{sub}</Text> : null}
        </View>
      </View>
    ) : null}
    {children}
  </View>
);

// ── Buttons (.btn-primary / .btn-ghost + tone variants) ─────────────
export type BtnTone = 'primary' | 'accent' | 'danger' | 'dark' | 'ghost';

export const Btn = ({
  tone,
  label,
  icon,
  onPress,
  disabled,
  height = 40,
  fontSize = 13.5,
  radius = 8,
  style,
}: {
  tone: BtnTone;
  label: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  height?: number;
  fontSize?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => {
  const ghost = tone === 'ghost';
  const fg = ghost ? T.ink : '#FFFFFF';
  const bg = ghost
    ? T.surface
    : disabled
      ? T.muted
      : tone === 'accent'
        ? C.accent
        : tone === 'danger'
          ? C.danger
          : tone === 'dark'
            ? T.ink
            : C.primary;
  const glow =
    !ghost && !disabled && (tone === 'accent' || tone === 'primary')
      ? tone === 'accent'
        ? shadow(C.accent, 0.2, 12, 4)
        : shadow(C.primary, 0.2, 12, 4)
      : null;
  const I = icon ? Icon[icon] : null;
  return (
    <Touchable
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.btn,
        { height, borderRadius: radius, backgroundColor: bg },
        ghost && { borderWidth: 1, borderColor: T.line },
        disabled && !ghost && { opacity: 0.45 },
        glow,
        style,
      ]}
    >
      {I ? <I size={fontSize >= 14 ? 14 : 13} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg, fontSize }]} numberOfLines={1}>
        {label}
      </Text>
    </Touchable>
  );
};

// ── Avatar (.gv-av.accent — 135° accent → accent-ink gradient) ──────
export const Avatar = ({
  initials,
  size = 32,
}: {
  initials: string;
  size?: number;
}): JSX.Element => (
  <View style={{ width: size, height: size }}>
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="gv-av" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={C.accent} />
          <Stop offset="1" stopColor={C.accentInk} />
        </LinearGradient>
      </Defs>
      <Rect width={size} height={size} rx={size / 2} fill="url(#gv-av)" />
    </Svg>
    <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={styles.avText}>{initials}</Text>
    </View>
  </View>
);

// ── Toggle (.toggle) ────────────────────────────────────────────────
export const Toggle = ({
  on,
  onPress,
  label,
}: {
  on: boolean;
  onPress: () => void;
  label: string;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    onPress={onPress}
    style={[styles.toggle, { backgroundColor: on ? C.accent : T.line }]}
  >
    <View style={[styles.knob, { left: on ? 19.5 : 2.5 }]} />
  </Touchable>
);

// ── Action bar (.actionbar — fades from transparent into the page bg) ─
export const ActionBar = ({
  children,
  column,
}: {
  children: ReactNode;
  column?: boolean;
}): JSX.Element => {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.actionbarWrap} pointerEvents="box-none">
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="gv-ab" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={T.bg} stopOpacity="0" />
              <Stop offset="0.32" stopColor={T.bg} stopOpacity="1" />
              <Stop offset="1" stopColor={T.bg} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#gv-ab)" />
        </Svg>
      </View>
      <View
        style={[
          styles.actionbar,
          { paddingBottom: Math.max(20, insets.bottom) },
          column && { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
        ]}
      >
        {children}
      </View>
    </View>
  );
};

// ── Sheet (.sheet-backdrop + .sheet) ────────────────────────────────
// Built as an ABSOLUTE-FILL overlay (not a native Modal) so the global loader / toast / alert
// hosts render above it (CLAUDE.md → shared global overlays).
export const Sheet = ({
  title,
  sub,
  onClose,
  footer,
  children,
  padBody,
}: {
  title: string;
  sub?: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
  padBody?: boolean;
}): JSX.Element => {
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(rise, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [fade, rise]);
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.sheetRoot} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        {/* Plain Pressable: the backdrop is a dismiss surface, not a button — no press dimming. */}
        <Pressable accessibilityLabel="Close" onPress={onClose} style={styles.backdrop} />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          {
            transform: [
              { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, 600] }) },
            ],
          },
        ]}
      >
        <View style={styles.sheetHandle} />
        <View style={styles.sheetHead}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.sTitle}>{title}</Text>
            {sub ? <Text style={styles.sSub}>{sub}</Text> : null}
          </View>
          <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.sClose}>
            <Icon.close size={14} color={T.muted} />
          </Touchable>
        </View>
        <ScrollView
          style={styles.sheetBody}
          contentContainerStyle={[
            { paddingVertical: 8 },
            padBody && { paddingVertical: 14, paddingHorizontal: 18 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        {footer ? (
          <View style={[styles.sheetFoot, { paddingBottom: Math.max(16, insets.bottom) }]}>
            {footer}
          </View>
        ) : null}
      </Animated.View>
    </KeyboardAvoidingView>
  );
};

// ── Empty state (.empty) ────────────────────────────────────────────
export const Empty = ({ text }: { text: string }): JSX.Element => (
  <View style={styles.empty}>
    <Text style={styles.emptyP}>{text}</Text>
  </View>
);

// ── Inline bold run helper (HTML <b>) ───────────────────────────────
export const B = ({ children, color }: { children: ReactNode; color?: string }): JSX.Element => (
  <Text style={{ fontFamily: FONTS.sansBold, ...(color ? { color } : null) }}>{children}</Text>
);

const styles = StyleSheet.create({
  // .statusbar stand-in + .app-header
  statusbar: { backgroundColor: T.surface },
  appHeader: {
    paddingTop: 8,
    paddingRight: 16,
    paddingBottom: 12,
    paddingLeft: 16,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: { flex: 1, minWidth: 0 },
  breadcrumb: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  sparkle: {
    width: 18,
    height: 18,
    borderRadius: 4,
    backgroundColor: C.accent14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crumbs: {
    flexShrink: 1,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    color: T.mutedSoft,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  crumbSep: { color: T.lineSoft },
  appTitle: {
    fontFamily: FONTS.serif,
    fontSize: 22,
    letterSpacing: -0.4,
    color: T.ink,
    lineHeight: 25,
    margin: 0,
  },
  appSub: { fontFamily: FONTS.sans, fontSize: 11.5, color: T.muted, lineHeight: 16, marginTop: 1 },

  // .gv-pill
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },

  // .a-card
  card: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    backgroundColor: T.surface,
    paddingVertical: 14,
    paddingHorizontal: 15,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 12 },
  cardKick: {
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: T.mutedSoft,
    marginBottom: 3,
  },
  cardTitle: {
    fontFamily: FONTS.serif,
    fontSize: 18,
    color: T.ink,
    letterSpacing: -0.3,
    lineHeight: 22,
  },
  cardSub: { fontFamily: FONTS.sans, fontSize: 12, color: T.muted, lineHeight: 17, marginTop: 3 },

  // .btn-primary / .btn-ghost
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  btnText: { fontFamily: FONTS.sansMedium },

  // .gv-av
  avText: { fontFamily: FONTS.sansBold, fontSize: 11, color: '#FFFFFF' },

  // .toggle
  toggle: { width: 42, height: 25, borderRadius: 999 },
  knob: {
    position: 'absolute',
    top: 2.5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    ...shadow('#000000', 0.2, 3, 1),
  },

  // .actionbar
  actionbarWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 5 },
  actionbar: {
    paddingTop: 14,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  // .sheet
  sheetRoot: { ...StyleSheet.absoluteFillObject, zIndex: 50, justifyContent: 'flex-end' },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,20,18,0.36)' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    maxHeight: '86%',
    ...Platform.select<ViewStyle>({
      ios: {
        shadowColor: 'rgb(20,20,18)',
        shadowOpacity: 0.18,
        shadowRadius: 32,
        shadowOffset: { width: 0, height: -8 },
      },
      android: { elevation: 16 },
      default: {},
    }),
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 3,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginBottom: 8,
  },
  sheetHead: {
    paddingTop: 6,
    paddingRight: 18,
    paddingBottom: 12,
    paddingLeft: 18,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sTitle: { fontFamily: FONTS.serif, fontSize: 18, color: T.ink, letterSpacing: -0.3 },
  sSub: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: T.mutedSoft,
    letterSpacing: 0.3,
    marginTop: 1,
  },
  sClose: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: { flexGrow: 0, flexShrink: 1, minHeight: 0 },
  sheetFoot: {
    paddingTop: 12,
    paddingHorizontal: 18,
    borderTopWidth: 1,
    borderTopColor: T.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  // .empty
  empty: {
    paddingTop: 40,
    paddingHorizontal: 22,
    paddingBottom: 28,
    alignItems: 'center',
    gap: 12,
  },
  emptyP: {
    marginTop: 2,
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.muted,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 300,
  },
});
