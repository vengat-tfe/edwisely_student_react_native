// Shared presentational atoms for the Mentoring module (1:1 with the prototype).
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Keyboard,
  Platform,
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
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import type { EdgeInsets } from 'react-native-safe-area-context';
import Svg, { Defs, G, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import { C, FONTS, ST, T, type Tone } from '../theme';

export { Icon };

// ── hexagon points (prototype .hex clip-path), positioned by top-left box ──
const hexBoxPoints = (bx: number, by: number, w: number, h: number): string =>
  [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

/** Fixed-size hex (used for HexIcon, which starts its box at the origin). */
const hexPoints = (w: number, h: number): string => hexBoxPoints(0, 0, w, h);

// ── GradientPanel: self-measuring N-stop gradient fill + optional decorative hex ──
export const GradientPanel = ({
  from,
  to,
  colors,
  offsets,
  radius = 0,
  hex = true,
  hexBox = { size: 130, top: -34, right: -18 },
  style,
  children,
}: {
  /** 2-stop sugar — ignored if `colors` is given. */
  from?: string;
  to?: string;
  /** N-stop gradient (overrides from/to). */
  colors?: string[];
  offsets?: number[];
  radius?: number;
  hex?: boolean;
  hexBox?: { size: number; top: number; right: number };
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const stops = colors ?? [from ?? '#000', to ?? '#000'];
  const gid = `mg-${stops.map((c) => c.replace('#', '')).join('-')}`;
  return (
    <View
      style={[{ borderRadius: radius, overflow: 'hidden' }, style]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {size.w > 0 && size.h > 0 ? (
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
          <Defs>
            <LinearGradient
              id={gid}
              x1="0"
              y1="0"
              x2={size.w}
              y2={size.h}
              gradientUnits="userSpaceOnUse"
            >
              {stops.map((c, i) => (
                <Stop
                  key={i}
                  offset={offsets ? offsets[i] : i / (stops.length - 1)}
                  stopColor={c}
                />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${gid})`} />
          {hex ? (
            <G
              rotation={12}
              origin={`${size.w - hexBox.size / 2 + hexBox.right}, ${hexBox.top + hexBox.size / 2}`}
            >
              <Polygon
                points={hexBoxPoints(
                  size.w - hexBox.size + hexBox.right,
                  hexBox.top,
                  hexBox.size,
                  hexBox.size,
                )}
                fill="rgba(255,255,255,0.1)"
              />
            </G>
          ) : null}
        </Svg>
      ) : null}
      {children}
    </View>
  );
};

// ── HexIcon: fixed-size hexagon badge with a gradient fill ──────────
export const HexIcon = ({
  size = 40,
  from,
  to,
  children,
}: {
  size?: number;
  from: string;
  to?: string;
  children?: ReactNode;
}): JSX.Element => {
  const gid = `hi-${from.replace('#', '')}-${(to ?? from).replace('#', '')}-${size}`;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg pointerEvents="none" width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2={size} y2={size} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to ?? from} />
          </LinearGradient>
        </Defs>
        <Polygon points={hexPoints(size, size)} fill={`url(#${gid})`} />
      </Svg>
      {children}
    </View>
  );
};

// ── Avatar: fixed-size gradient circle with initials ────────────────
export const Avatar = ({
  initials,
  size = 34,
  from = C.plum.solid,
  to = C.plum.ink,
  style,
}: {
  initials: string;
  size?: number;
  from?: string;
  to?: string;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => {
  const gid = `av-${from.replace('#', '')}-${to.replace('#', '')}-${size}`;
  return (
    <View style={[{ width: size, height: size, borderRadius: size, overflow: 'hidden' }, style]}>
      <Svg pointerEvents="none" width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2={size} y2={size} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={size} height={size} fill={`url(#${gid})`} />
      </Svg>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontSize: size * 0.38, fontFamily: FONTS.sansBold }}>
          {initials}
        </Text>
      </View>
    </View>
  );
};

// ── Chip ──────────────────────────────────────────────────────────────
export const Chip = ({
  children,
  color = T.muted,
  bg = 'transparent',
  mono,
  icon,
  style,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  mono?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg }, style]}>
    {icon}
    <Text style={{ color, fontSize: 11, fontFamily: mono ? FONTS.monoBold : FONTS.sansSemibold }}>
      {children}
    </Text>
  </View>
);

// ── SubHead ───────────────────────────────────────────────────────────
export const SubHead = ({
  label,
  action,
  onAction,
}: {
  label: string;
  action?: string;
  onAction?: () => void;
}): JSX.Element => (
  <View style={styles.subHead}>
    <Text style={styles.subHeadLabel}>{label}</Text>
    {action ? (
      <Touchable
        accessibilityLabel={action}
        onPress={onAction ?? (() => undefined)}
        style={styles.subHeadAction}
      >
        <Text style={styles.subHeadActionText}>{action}</Text>
        <Icon.chevronRight size={12} color={C.plum.solid} />
      </Touchable>
    ) : null}
  </View>
);

// ── Card ──────────────────────────────────────────────────────────────
export const Card = ({
  children,
  style,
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}): JSX.Element =>
  onPress ? (
    <Touchable accessibilityLabel="Card" onPress={onPress} style={[styles.card, style]}>
      {children}
    </Touchable>
  ) : (
    <View style={[styles.card, style]}>{children}</View>
  );

// ── RetryNotice: inline "couldn't load X · Retry" for ONE section ────
// Used instead of a full-screen ErrorState so one failed query (feed, growth,
// a counselling list…) doesn't take the whole screen down with it.
export const RetryNotice = ({
  label,
  onRetry,
}: {
  label: string;
  onRetry: () => void;
}): JSX.Element => (
  <View style={styles.retryNotice}>
    <Text style={styles.retryNoticeText}>{label}</Text>
    <Touchable accessibilityLabel="Retry" onPress={onRetry} style={styles.retryNoticeBtn}>
      <Icon.refresh size={12} color={C.plum.solid} />
      <Text style={styles.retryNoticeBtnText}>Retry</Text>
    </Touchable>
  </View>
);

// ── Tabs (horizontal scroll, icon + label + count badge) ─────────────
export interface TabDef {
  k: string;
  label: string;
  icon?: (p: { size: number; color: string }) => JSX.Element;
  count?: number;
}
export const Tabs = ({
  tabs,
  active,
  onChange,
}: {
  tabs: TabDef[];
  active: string;
  onChange: (k: string) => void;
}): JSX.Element => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={styles.tabsRow}
    contentContainerStyle={{ paddingHorizontal: 4 }}
  >
    {tabs.map((t) => {
      const on = active === t.k;
      const TabIcon = t.icon;
      return (
        <Touchable
          key={t.k}
          accessibilityLabel={t.label}
          onPress={() => onChange(t.k)}
          style={[styles.tab, on ? { borderBottomColor: C.plum.solid } : null]}
        >
          {TabIcon ? <TabIcon size={13} color={on ? C.plum.solid : T.muted} /> : null}
          <Text
            style={[
              styles.tabLabel,
              {
                color: on ? C.plum.ink : T.muted,
                fontFamily: on ? FONTS.sansBold : FONTS.sansMedium,
              },
            ]}
          >
            {t.label}
          </Text>
          {typeof t.count === 'number' ? (
            <View style={[styles.tabCount, { backgroundColor: on ? C.plum.solid : T.surfaceAlt }]}>
              <Text style={[styles.tabCountText, { color: on ? '#fff' : T.mutedSoft }]}>
                {t.count}
              </Text>
            </View>
          ) : null}
        </Touchable>
      );
    })}
  </ScrollView>
);

// ── ExpandText: clamp + "Show more/less" (prototype ExpandText) ──────
export const ExpandText = ({
  text,
  clamp = 3,
  style,
}: {
  text: string;
  clamp?: number;
  style?: StyleProp<TextStyle>;
}): JSX.Element => {
  const [open, setOpen] = useState(false);
  const long = text.length > 140;
  return (
    <View>
      <Text style={style} numberOfLines={open ? undefined : clamp}>
        {text}
      </Text>
      {long ? (
        <Touchable
          accessibilityLabel={open ? 'Show less' : 'Show more'}
          onPress={() => setOpen(!open)}
          style={styles.expandBtn}
        >
          <Text style={styles.expandBtnText}>{open ? 'Show less' : 'Show more'}</Text>
        </Touchable>
      ) : null}
    </View>
  );
};

// ── ActionItems: checklist with "Show all N items" (prototype ActionItems) ──
export const ActionItems = ({ items, max = 3 }: { items: string[]; max?: number }): JSX.Element => {
  const [all, setAll] = useState(false);
  const list = all ? items : items.slice(0, max);
  return (
    <View>
      {list.map((a, i) => (
        <View key={i} style={styles.actionItem}>
          <Icon.check size={12} color={T.mutedSoft} style={{ marginTop: 2 }} />
          <Text style={styles.actionItemText}>{a}</Text>
        </View>
      ))}
      {items.length > max ? (
        <Touchable
          accessibilityLabel={all ? 'Show fewer' : `Show all ${items.length} items`}
          onPress={() => setAll(!all)}
          style={styles.expandBtn}
        >
          <Text style={styles.expandBtnText}>
            {all ? 'Show fewer' : `Show all ${items.length} items`}
          </Text>
        </Touchable>
      ) : null}
    </View>
  );
};

// ── FileChip: a shared/attached file pill (prototype FileChip) ───────
export const FileChip = ({
  name,
  iconName,
  tone,
  by,
  onOpen,
}: {
  name: string;
  iconName: keyof typeof Icon;
  tone: Tone;
  by?: 'you' | 'mentor';
  onOpen?: () => void;
}): JSX.Element => {
  const FI = Icon[iconName];
  return (
    <Touchable
      accessibilityLabel={name}
      onPress={onOpen ?? (() => undefined)}
      style={styles.fileChip}
    >
      <View style={[styles.fileChipIcon, { backgroundColor: tone.soft }]}>
        <FI size={13} color={tone.solid} />
      </View>
      <Text style={styles.fileChipName} numberOfLines={1}>
        {name}
      </Text>
      {by ? <Text style={styles.fileChipBy}>{by === 'you' ? 'you' : 'mentor'}</Text> : null}
      <Icon.arrowRight
        size={12}
        color={T.mutedSoft}
        style={iconName === 'link' ? { transform: [{ rotate: '-45deg' }] } : undefined}
      />
    </Touchable>
  );
};

// ── Header: top gradient screen header (prototype Header()) ──────────
export const Header = ({
  title,
  subtitle,
  onBack,
  right,
  tone = C.plum,
  topInset = 0,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  right?: ReactNode;
  tone?: Tone;
  topInset?: number;
}): JSX.Element => (
  <GradientPanel
    from={tone.solid}
    to={tone.ink}
    style={[styles.header, { paddingTop: 12 + topInset }]}
  >
    <View style={styles.headerRow}>
      <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.headerBack}>
        <Icon.chevronLeft size={17} color="#fff" />
      </Touchable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.headerSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  </GradientPanel>
);

// ── Sheet: bottom-sheet shell with gradient header + scroll body + footer ──
// Lets content inside a Sheet bring one of its own views to the TOP of the
// sheet's scroll area — e.g. a search box whose results list sits directly
// below it. The sheet shrinks to the space above the keyboard, so a focused
// input near the bottom of a long body otherwise leaves everything under it
// (the results) hidden behind the keyboard. No-op outside a Sheet.
type SheetScrollApi = { scrollToTop: (node: View | null) => void };
const SheetScrollContext = createContext<SheetScrollApi>({ scrollToTop: () => {} });
export const useSheetScroll = (): SheetScrollApi => useContext(SheetScrollContext);

export const Sheet = ({
  title,
  sub,
  onClose,
  children,
  footer,
  tone = C.plum,
  insets,
}: {
  title: string;
  sub?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  tone?: Tone;
  insets: EdgeInsets;
}): JSX.Element => {
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);

  const scrollToTop = useCallback((node: View | null) => {
    const run = (): void => {
      const content = contentRef.current;
      if (!node || !content) return;
      node.measureLayout(
        content,
        (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }),
        () => {},
      );
    };
    run();
    // The sheet only finishes shrinking once the keyboard is fully up (both
    // platforms fire keyboardDidShow) — scroll again then, against the final size.
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      sub.remove();
      run();
    });
    setTimeout(() => sub.remove(), 1000);
  }, []);
  const scrollApi = useMemo(() => ({ scrollToTop }), [scrollToTop]);

  return (
    // Absolute-fill overlay (NOT a root RN Modal) — a Modal is a separate native window
    // that doesn't reliably extend behind the Android edge-to-edge system nav bar, which
    // left an undimmed gap at the bottom where the screen behind showed through. This
    // overlay lives inside the same view tree as the screen, so it always matches it exactly.
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Every sheet with a footer also has a text input in its body (reason,
        note, update composer) — without this, the keyboard covers the
        footer's buttons instead of the sheet shifting up above it.
        'padding' is an iOS-shaped behavior; on Android, react-native-keyboard-
        controller's 'padding' can mis-measure inside this nested (auto-height,
        flex-end-justified) overlay and collapse the body — 'height' is the
        correct behavior there (matches the same working overlay pattern in
        FacultyCounsellingMobilefe's BottomSheet). */}
      <KeyboardAvoidingView
        style={sheetStyles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        {/* Bottom safe-area clearance lives in exactly ONE place: the footer when
          there is one (the buttons sit right above the home indicator/gesture
          bar), otherwise here on the sheet itself (for the scroll content). */}
        <View style={[sheetStyles.sheet, !footer ? { paddingBottom: insets.bottom } : null]}>
          <View>
            <GradientPanel from={tone.solid} to={tone.ink} style={sheetStyles.sheetHeader}>
              <Text style={sheetStyles.sheetTitle}>{title}</Text>
              {sub ? <Text style={sheetStyles.sheetSub}>{sub}</Text> : null}
            </GradientPanel>
            {/* Rendered as a sibling ON TOP of GradientPanel (not nested inside it) so it
              never shares a view subtree with the decorative Svg — react-native-svg's
              native view can swallow touches for overlapping siblings even with
              pointerEvents="none" on some Android paths. */}
            <Touchable accessibilityLabel="Close" onPress={onClose} style={sheetStyles.closeBtn}>
              <Icon.x size={15} color="#fff" />
            </Touchable>
          </View>
          {/* flexShrink (NOT flex/flexGrow) is load-bearing: `sheet`'s own height is
            intrinsic (maxHeight caps it, nothing sets it), so a flex:1 ScrollView
            here — flexBasis 0% with nothing definite to grow from — collapses to
            near-zero on this RN/Fabric combo instead of taking its content size.
            flexShrink:1 starts from the content's natural height (so a short body
            renders in full) and only shrinks once the sheet actually hits
            maxHeight (so a tall body scrolls instead of pushing the footer off
            past the bottom) — matches FacultyCounsellingMobilefe's BottomSheet. */}
          <ScrollView
            style={[sheetStyles.body, { flexShrink: 1 }]}
            contentContainerStyle={{ paddingBottom: 20 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View ref={contentRef} collapsable={false}>
              <SheetScrollContext.Provider value={scrollApi}>
                {children}
              </SheetScrollContext.Provider>
            </View>
          </ScrollView>
          {footer ? (
            <View style={[sheetStyles.footer, { paddingBottom: 12 + insets.bottom }]}>
              {footer}
            </View>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

// ── StepDots: wizard progress (prototype StepDots) ────────────────────
export const StepDots = ({ steps, current }: { steps: string[]; current: number }): JSX.Element => (
  <View style={styles.stepDotsRow}>
    {steps.flatMap((label, i) => {
      const done = i < current;
      const on = i === current;
      const dot = (
        <View
          key={`dot-${label}`}
          style={[
            styles.stepDotBase,
            on ? styles.stepDotActive : styles.stepDotInactive,
            { backgroundColor: done ? ST.successSoft : on ? C.plum.solid : T.chip },
          ]}
        >
          {done ? (
            <Icon.check size={11} color={ST.success} />
          ) : on ? (
            <Text style={styles.stepDotLabel} numberOfLines={1}>
              {label}
            </Text>
          ) : (
            <Text style={styles.stepDotIndex}>{i + 1}</Text>
          )}
        </View>
      );
      if (i === 0) return [dot];
      return [
        <View
          key={`line-${label}`}
          style={[styles.stepConnector, { backgroundColor: done || on ? C.plum.solid : T.line }]}
        />,
        dot,
      ];
    })}
  </View>
);

// ── shared text input style (prototype inputStyle) ────────────────────
export const SheetInput = TextInput;
export const inputStyle: StyleProp<TextStyle> = {
  width: '100%',
  borderWidth: 1,
  borderColor: T.line,
  borderRadius: 10,
  paddingVertical: 10,
  paddingHorizontal: 12,
  fontSize: 13.5,
  color: T.ink,
  backgroundColor: T.bg,
};

const styles = StyleSheet.create({
  retryNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ST.warningSoft,
    borderWidth: 1,
    borderColor: `${ST.warning}44`,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  retryNoticeText: { flex: 1, fontSize: 12, lineHeight: 17, color: T.ink },
  retryNoticeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  retryNoticeBtnText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: C.plum.solid },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  subHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 11,
  },
  subHeadLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  subHeadAction: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  subHeadActionText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: C.plum.ink },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  tabsRow: {
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
    flexGrow: 0,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabLabel: { fontSize: 13 },
  tabCount: { borderRadius: 999, paddingVertical: 1, paddingHorizontal: 6 },
  tabCountText: { fontSize: 9.5, fontFamily: FONTS.monoBold },
  expandBtn: { marginTop: 4, paddingVertical: 0 },
  expandBtnText: { fontSize: 11.5, fontFamily: FONTS.sansBold, color: C.plum.ink },
  actionItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 4 },
  actionItemText: { flex: 1, fontSize: 12, color: T.ink, lineHeight: 17 },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 9,
    paddingVertical: 7,
    paddingHorizontal: 11,
    maxWidth: '100%',
  },
  fileChipIcon: {
    width: 24,
    height: 24,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileChipName: { flex: 1, fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  fileChipBy: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
  },
  header: { paddingBottom: 15, paddingHorizontal: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  headerBack: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: FONTS.serif,
    color: '#fff',
    letterSpacing: -0.3,
    lineHeight: 21,
  },
  headerSub: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 1,
  },
  stepDotsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  stepConnector: { flex: 1, height: 2, borderRadius: 2 },
  stepDotBase: {
    height: 22,
    minWidth: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotInactive: { width: 22 },
  stepDotActive: { paddingHorizontal: 9 },
  stepDotLabel: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: '#fff' },
  stepDotIndex: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.mutedSoft },
});

const sheetStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.5)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: T.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '92%',
    overflow: 'hidden',
  },
  sheetHeader: { paddingVertical: 16, paddingHorizontal: 18 },
  closeBtn: {
    position: 'absolute',
    top: 13,
    right: 13,
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontSize: 18,
    fontFamily: FONTS.serif,
    color: '#fff',
    letterSpacing: -0.3,
    lineHeight: 21,
    paddingRight: 34,
  },
  sheetSub: { fontSize: 11.5, color: 'rgba(255,255,255,0.9)', marginTop: 3 },
  body: { paddingHorizontal: 18, paddingTop: 16 },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    flexDirection: 'row',
    gap: 10,
  },
});
