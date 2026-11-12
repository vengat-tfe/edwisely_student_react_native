// Shared leaf components for the playground screens, transcribed from the prototype's
// `PageHeader`, `Eyebrow`, `PgmVerdict`, `PgmSheet`, `Scrim`, `pgmSeg`, `pgmGhost`, `pgmMono`.
//
// ⚠️ Press feedback: the prototype's `.tap:active { transform: scale(0.98) }` becomes
// `Touchable`'s opacity dim. That is deliberate and app-wide — a transform on a view containing
// a react-native-svg icon crashes on the New Architecture (see @core/components/Touchable).
import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

// RN's own KeyboardAvoidingView no-ops on Android (behavior=undefined), which left a sheet's
// text field hidden behind the keyboard. The keyboard-controller one avoids it on BOTH
// platforms; KeyboardProvider is already mounted in AppProviders. Same choice casestudy made.
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

import { Touchable } from '@core/components';

import { Icon, type IconProps } from './Icons';
import { FONTS, ST, T, TONE, base, card, inkOn, monoBlock } from './theme';
import type { CompareResult, Verdict } from './types';

// ─────────────────────────────── text bits ───────────────────────────────

export const Eyebrow = ({
  children,
  color,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  color?: string;
  style?: StyleProp<TextStyle>;
  /** Clamp when the eyebrow shares a row with something that must not be overlapped. */
  numberOfLines?: number;
}): JSX.Element => (
  <Text style={[base.eyebrow, color ? { color } : null, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);

/** Prototype `pgmMono` — a scrollable monospace block for stdout / stderr / file contents. */
export const MonoBlock = ({
  children,
  style,
  textStyle,
  maxHeight,
}: {
  children: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  maxHeight?: number;
}): JSX.Element => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={[styles.monoWrap, maxHeight ? { maxHeight } : null, style]}
    contentContainerStyle={styles.monoContent}
  >
    <Text style={[styles.monoText, textStyle]}>{children}</Text>
  </ScrollView>
);

// ───────────────────────────────── header ─────────────────────────────────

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
}): JSX.Element => {
  // The prototype is a browser mock with a drawn status bar; on a device the header has to
  // clear the real one, so the design's 14px top padding is measured from the safe area.
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
      <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.headerBack}>
        <Icon.chevronLeft size={17} color={T.muted} />
      </Touchable>
      <View style={styles.headerBody}>
        <Text style={styles.headerTitle} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.headerSub}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
};

// ───────────────────────────────── verdict ─────────────────────────────────

const verdictLook = (
  key: Verdict['key'],
): { fg: string; bg: string; Ic: (p: IconProps) => JSX.Element } => {
  if (key === 'match') return { fg: ST.success, bg: ST.successSoft, Ic: Icon.check };
  if (key === 'mismatch' || key === 're') return { fg: ST.danger, bg: ST.dangerSoft, Ic: Icon.x };
  if (key === 'ce') return { fg: ST.danger, bg: ST.dangerSoft, Ic: Icon.alert };
  if (key === 'tle') return { fg: ST.warning, bg: ST.warningSoft, Ic: Icon.clock };
  return { fg: T.muted, bg: T.surfaceAlt, Ic: key === 'snap' ? Icon.file : Icon.play };
};

export const VerdictChip = ({ v }: { v: Verdict | null | undefined }): JSX.Element | null => {
  if (!v) return null;
  const { fg, bg, Ic } = verdictLook(v.key);
  return (
    <View style={[styles.verdict, { backgroundColor: bg }]}>
      <Ic size={10} color={fg} strokeWidth={2.4} />
      <Text style={[styles.verdictText, { color: fg }]} numberOfLines={1}>
        {v.label}
      </Text>
    </View>
  );
};

// ───────────────────────────────── buttons ─────────────────────────────────

export const GhostButton = ({
  label,
  onPress,
  icon: Ic,
  style,
  textStyle,
  disabled,
  accessibilityLabel,
  children,
}: {
  label?: string;
  onPress: () => void;
  icon?: (p: IconProps) => JSX.Element;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
  children?: ReactNode;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={accessibilityLabel ?? label}
    onPress={onPress}
    disabled={disabled}
    style={[base.ghost, disabled ? styles.dim : null, style]}
  >
    {Ic ? <Ic size={14} color={T.muted} /> : null}
    {label ? <Text style={[base.ghostText, textStyle]}>{label}</Text> : null}
    {children}
  </Touchable>
);

export const PrimaryButton = ({
  label,
  onPress,
  icon: Ic,
  style,
  disabled,
  tone = TONE.solid,
  accessibilityLabel,
  children,
}: {
  label: string;
  onPress: () => void;
  icon?: (p: IconProps) => JSX.Element;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  tone?: string;
  accessibilityLabel?: string;
  children?: ReactNode;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={accessibilityLabel ?? label}
    onPress={onPress}
    disabled={disabled}
    style={[base.primary, { backgroundColor: tone }, disabled ? styles.dim : null, style]}
  >
    {children ?? (Ic ? <Ic size={13} color={inkOn(tone)} /> : null)}
    <Text style={[base.primaryText, { color: inkOn(tone) }]}>{label}</Text>
  </Touchable>
);

// ──────────────────────────── segments and pills ────────────────────────────

export interface SegmentItem<K extends string> {
  key: K;
  label: string;
  icon?: (p: IconProps) => JSX.Element;
}

export const Segmented = <K extends string>({
  items,
  value,
  onChange,
  style,
}: {
  items: SegmentItem<K>[];
  value: K;
  onChange: (k: K) => void;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => (
  <View style={[base.segTrack, style]}>
    {items.map((it) => {
      const on = it.key === value;
      return (
        <Touchable
          key={it.key}
          accessibilityLabel={it.label}
          onPress={() => onChange(it.key)}
          style={[base.seg, on ? base.segOn : null]}
        >
          {it.icon ? <it.icon size={13} color={on ? TONE.solid : T.mutedSoft} /> : null}
          <Text style={[base.segText, on ? base.segTextOn : null]}>{it.label}</Text>
        </Touchable>
      );
    })}
  </View>
);

/** Prototype filter pill: plum border + soft fill when on, hairline + muted when off. */
export const FilterPill = ({
  label,
  on,
  onPress,
  dashed,
  icon: Ic,
}: {
  label: string;
  on?: boolean;
  onPress: () => void;
  dashed?: boolean;
  icon?: (p: IconProps) => JSX.Element;
}): JSX.Element => (
  <Touchable
    accessibilityLabel={label}
    onPress={onPress}
    style={[
      styles.pill,
      dashed ? styles.pillDashed : null,
      on ? { borderColor: TONE.solid, backgroundColor: TONE.soft } : null,
    ]}
  >
    {Ic ? <Ic size={12} color={on ? TONE.solid : T.muted} /> : null}
    <Text style={[styles.pillText, on ? styles.pillTextOn : null]}>{label}</Text>
  </Touchable>
);

export const SearchBox = ({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}): JSX.Element => (
  <View style={[styles.search, value ? { borderColor: TONE.solid } : null]}>
    <Icon.search size={16} color={T.muted} />
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={T.mutedSoft}
      style={styles.searchInput}
      autoCorrect={false}
      autoCapitalize="none"
    />
    {value ? (
      <Touchable
        accessibilityLabel="Clear search"
        onPress={() => onChange('')}
        onPressIn={() => onChange('')}
      >
        <Icon.x size={15} color={T.mutedSoft} />
      </Touchable>
    ) : null}
  </View>
);

// ────────────────────────────────── sheet ──────────────────────────────────

/**
 * Prototype `PgmSheet` — a bottom sheet as an ABSOLUTE-FILL OVERLAY, never a native `Modal`.
 * Two reasons, both from CONVENTIONS: a root `Modal` renders inconsistently above
 * react-native-screens, and a JS overlay (toast / alert / the global loader) renders BELOW a
 * native `Modal` — so a native-modal sheet would hide the very loader a Run needs to show.
 */
export const Sheet = ({
  title,
  sub,
  onClose,
  children,
  footer,
  tall,
}: {
  title: string;
  sub?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  tall?: boolean;
}): JSX.Element => {
  // The sheet is bottom-anchored, so its footer has to clear the home indicator.
  const insets = useSafeAreaInsets();
  // Prototype `l1-rise .26s ease`: opacity 0 → 1, translateY 6 → 0.
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [anim]);
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View style={[styles.scrim, { opacity: anim }]}>
        <Pressable accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={0}
        style={styles.sheetWrap}
        pointerEvents="box-none"
      >
        <Animated.View
          style={[
            styles.sheet,
            { maxHeight: tall ? '90%' : '82%', opacity: anim, transform: [{ translateY }] },
          ]}
        >
          <View style={styles.sheetGrip} />
          <View style={styles.sheetHead}>
            <View style={styles.flex1}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {sub ? <Text style={styles.sheetSub}>{sub}</Text> : null}
            </View>
            <Touchable accessibilityLabel="Close" onPress={onClose} style={styles.sheetClose}>
              <Icon.x size={15} color={T.muted} />
            </Touchable>
          </View>
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={[
              styles.sheetBody,
              footer ? null : { paddingBottom: 16 + insets.bottom },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {footer ? (
            <View style={[styles.sheetFooter, { paddingBottom: 16 + insets.bottom }]}>
              {footer}
            </View>
          ) : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
};

// ─────────────────────────── expected-vs-yours diff ───────────────────────────

/** Prototype Output-sheet diff: per line, "expected" in green over "yours" in red. */
export const ExpectedDiff = ({ cmp }: { cmp: CompareResult }): JSX.Element => (
  <View>
    <Text style={[styles.diffHead, { color: cmp.match ? ST.success : ST.danger }]}>
      {cmp.match ? 'Matches the expected output.' : `First difference on line ${cmp.first + 1}.`}
    </Text>
    {cmp.rows.map((r) => (
      <View key={r.i} style={[styles.diffRow, r.i ? styles.diffRowBorder : null]}>
        <Text style={[styles.diffNo, { color: r.same ? T.mutedSoft : ST.danger }]}>{r.i + 1}</Text>
        <View style={styles.flex1}>
          {r.same ? (
            <Text style={styles.diffSame}>{r.got || ' '}</Text>
          ) : (
            <>
              <Text style={styles.diffExp}>
                <Text style={styles.diffLabel}>expected </Text>
                {r.exp === undefined ? '(no line)' : r.exp}
              </Text>
              <Text style={[styles.diffGot, r.i === cmp.first ? styles.diffGotFirst : null]}>
                <Text style={styles.diffLabel}>yours{'    '}</Text>
                {r.got === undefined ? '(no line)' : r.got}
              </Text>
            </>
          )}
        </View>
      </View>
    ))}
  </View>
);

export const Card = ({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => <View style={[card, style]}>{children}</View>;

const styles = StyleSheet.create({
  flex1: { flex: 1, minWidth: 0 },
  dim: { opacity: 0.6 },

  // PageHeader — padding 14px 16px 12px, 1px bottom line, 12 gap.
  header: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingRight: 16,
    paddingBottom: 12,
    paddingLeft: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  headerBack: {
    width: 36,
    height: 36,
    flexShrink: 0,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBody: { flex: 1, minWidth: 0 },
  // serif 23 / lineHeight 1.2 → 28, letterSpacing -0.4.
  headerTitle: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    lineHeight: 28,
    letterSpacing: -0.4,
    color: T.ink,
  },
  headerSub: {
    fontSize: 11.5,
    lineHeight: 16,
    color: T.muted,
    marginTop: 5,
    fontFamily: FONTS.sans,
  },

  // PgmVerdict — padding 2px 8px, radius 6, mono 11 bold.
  verdict: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 6,
    alignSelf: 'flex-start',
    flexShrink: 0,
  },
  verdictText: { fontFamily: FONTS.monoBold, fontSize: 11 },

  // filter pill — padding 7px 13px, radius 999.
  pill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 999,
  },
  pillDashed: { borderStyle: 'dashed', backgroundColor: 'transparent' },
  pillText: { fontFamily: FONTS.sansMedium, fontSize: 12.5, color: T.muted },
  pillTextOn: { fontFamily: FONTS.sansBold, color: TONE.ink },

  // search — height 42, radius 11, 1.5px border.
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    height: 42,
    paddingHorizontal: 13,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  searchInput: {
    flex: 1,
    padding: 0,
    fontFamily: FONTS.sans,
    fontSize: 14,
    color: T.ink,
  },

  // mono block
  monoWrap: {
    backgroundColor: monoBlock.backgroundColor,
    borderRadius: monoBlock.borderRadius,
  },
  monoContent: { paddingTop: 9, paddingRight: 11, paddingBottom: 9, paddingLeft: 11 },
  monoText: { fontFamily: FONTS.mono, fontSize: 12, lineHeight: 18, color: T.ink },

  // sheet
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(18,16,14,0.45)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  sheetGrip: {
    width: 40,
    height: 5,
    borderRadius: 5,
    backgroundColor: T.line,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingRight: 18,
    paddingBottom: 10,
    paddingLeft: 18,
  },
  sheetTitle: { fontFamily: FONTS.serif, fontSize: 19, lineHeight: 24, color: T.ink },
  sheetSub: { fontFamily: FONTS.sans, fontSize: 12, lineHeight: 17, color: T.muted, marginTop: 3 },
  sheetClose: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // NOT flex:1 — the panel is capped with maxHeight and has no height of its own to share out,
  // so flex:1 measures to zero and the sheet renders as a header and a footer with nothing
  // between them. flexShrink lets the body take its content height, up to the cap.
  sheetScroll: { flexShrink: 1 },
  sheetBody: { paddingRight: 18, paddingBottom: 16, paddingLeft: 18 },
  sheetFooter: {
    flexShrink: 0,
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    paddingRight: 18,
    paddingBottom: 16,
    paddingLeft: 18,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },

  // diff
  diffHead: { fontFamily: FONTS.sansBold, fontSize: 13, marginBottom: 8 },
  diffRow: { flexDirection: 'row', gap: 8, paddingVertical: 6 },
  diffRowBorder: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  diffNo: {
    width: 18,
    fontFamily: FONTS.monoBold,
    fontSize: 11,
    textAlign: 'right',
    paddingTop: 2,
  },
  diffSame: { fontFamily: FONTS.mono, fontSize: 12.5, lineHeight: 18, color: T.ink },
  diffExp: { fontFamily: FONTS.mono, fontSize: 12.5, lineHeight: 18, color: ST.success },
  diffGot: {
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 18,
    color: ST.danger,
    borderRadius: 4,
    paddingHorizontal: 3,
    marginLeft: -3,
  },
  diffGotFirst: { backgroundColor: ST.dangerSoft },
  diffLabel: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
});
