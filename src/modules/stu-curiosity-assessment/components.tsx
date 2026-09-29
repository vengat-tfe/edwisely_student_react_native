// Shared local pieces for the Curiosity Assessment screens — pixel-transcribed
// from the prototype's small primitives (card/Eyebrow/Chip/HexIcon/Bar/Ring/
// QCard/GradingCard) plus a hero gradient background and a right-side reading
// drawer, both copied from established in-repo patterns:
//   - hero gradient via react-native-svg <LinearGradient> — see
//     src/modules/subjective/screens/SubjectiveScreen.tsx `HeroBg`.
//   - slide-in drawer via Animated — see
//     src/modules/casestudy/components.tsx `SlideDrawer`.
// Local by design (CONVENTIONS.md — single-use pieces stay in the module).
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Pdf from 'react-native-pdf';
import Reanimated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';

import { Skeleton, Touchable } from '@core/components';

import { Icon } from './Icons';
import { BLOOM_LABEL, FONTS, HERO_GRADIENT, PRIMARY, ST, T, scoreTone } from './theme';

// ── card + eyebrow + chip ───────────────────────────────────────────────────
export const cardStyle = (extra?: ViewStyle): ViewStyle => ({
  backgroundColor: T.surface,
  borderWidth: 1,
  borderColor: T.line,
  borderRadius: 14,
  paddingVertical: 14,
  paddingHorizontal: 15,
  ...extra,
});

export const Eyebrow = ({
  children,
  color,
  style,
}: {
  children: ReactNode;
  color?: string;
  style?: StyleProp<TextStyle>;
}): JSX.Element => (
  <Text style={[styles.eyebrow, { color: color ?? T.muted }, style]}>{children}</Text>
);

export const Chip = ({
  children,
  color,
  bg,
  mono,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  mono?: boolean;
}): JSX.Element => (
  <View style={[styles.chip, { backgroundColor: bg ?? 'transparent' }]}>
    <Text
      style={[
        styles.chipText,
        { color: color ?? T.ink, fontFamily: mono ? FONTS.monoBold : FONTS.sansSemibold },
      ]}
    >
      {children}
    </Text>
  </View>
);

// ── hexagon icon badge ──────────────────────────────────────────────────────
const hexPoints = (size: number): string =>
  [
    [0.25 * size, 0.04 * size],
    [0.75 * size, 0.04 * size],
    [size, 0.5 * size],
    [0.75 * size, 0.96 * size],
    [0.25 * size, 0.96 * size],
    [0, 0.5 * size],
  ]
    .map(([x, y]) => `${x ?? 0},${y ?? 0}`)
    .join(' ');

export const HexIcon = ({
  size = 46,
  colors,
  children,
}: {
  size?: number;
  /** [start, end] fill a diagonal gradient; a single color fills flat. */
  colors: [string, string] | string;
  children: ReactNode;
}): JSX.Element => {
  const gid = `hex-${size}-${typeof colors === 'string' ? colors.replace('#', '') : colors[0].replace('#', '')}`;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg style={StyleSheet.absoluteFill} width={size} height={size}>
        {typeof colors !== 'string' && (
          <Defs>
            <LinearGradient
              id={gid}
              x1="0"
              y1="0"
              x2={size}
              y2={size}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={colors[0]} />
              <Stop offset="1" stopColor={colors[1]} />
            </LinearGradient>
          </Defs>
        )}
        <Polygon
          points={hexPoints(size)}
          fill={typeof colors === 'string' ? colors : `url(#${gid})`}
        />
      </Svg>
      <View>{children}</View>
    </View>
  );
};

// ── progress bar + ring ──────────────────────────────────────────────────────
export const Bar = ({
  value,
  max = 100,
  color,
  height = 6,
  track,
}: {
  value: number;
  max?: number;
  color: string;
  height?: number;
  track?: string;
}): JSX.Element => (
  <View
    style={{
      height,
      borderRadius: height,
      backgroundColor: track ?? 'rgba(0,0,0,0.06)',
      overflow: 'hidden',
    }}
  >
    <View
      style={{
        width: `${Math.min(100, (value / max) * 100)}%`,
        height: '100%',
        borderRadius: height,
        backgroundColor: color,
      }}
    />
  </View>
);

export const Ring = ({
  value,
  size = 74,
  stroke = 8,
  color,
  track,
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
  const c = 2 * Math.PI * r;
  const off = c - (Math.min(100, value) / 100) * c;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={track ?? 'rgba(0,0,0,0.08)'}
          strokeWidth={stroke}
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={c}
          strokeDashoffset={off}
          strokeLinecap="round"
        />
      </Svg>
      <View style={StyleSheet.absoluteFill}>
        <View style={styles.ringCenter}>{children}</View>
      </View>
    </View>
  );
};

// Decorative hex outline in the hero's top-right corner (matches the prototype's
// `hexPoints` helper — see subjective/screens/SubjectiveScreen.tsx `HeroBg`).
const heroDecorationPoints = (heroWidth: number): string => {
  const [bx, by, w, h] = [heroWidth - 148, -28, 180, 180];
  return [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => `${x ?? 0},${y ?? 0}`)
    .join(' ');
};

// ── hero gradient background (fills its parent) ─────────────────────────────
export const HeroBackground = (): JSX.Element => {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((s) => (s.w === width && s.h === height ? s : { w: width, h: height }));
      }}
    >
      {size.w > 0 && size.h > 0 ? (
        <Svg style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
          <Defs>
            <LinearGradient
              id="ca-hero"
              x1="0"
              y1="0"
              x2={size.w}
              y2={size.h}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={HERO_GRADIENT[0]} />
              <Stop offset="0.55" stopColor={HERO_GRADIENT[1]} />
              <Stop offset="1" stopColor={HERO_GRADIENT[2]} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={size.w} height={size.h} fill="url(#ca-hero)" />
          <Polygon points={heroDecorationPoints(size.w)} fill="rgba(255,255,255,0.09)" />
        </Svg>
      ) : null}
    </View>
  );
};

/** First-paint placeholder for `ResultsScreen` while `getCuriosityResults` is
 *  in flight — mirrors the real hero/tabs/stat-grid/skill-breakdown shape so
 *  there's no layout jump once the data arrives. */
export const ResultsSkeleton = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const onHero = 'rgba(255,255,255,0.22)';
  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <View
        style={{
          overflow: 'hidden',
          paddingBottom: 20,
          paddingHorizontal: 16,
          paddingTop: insets.top + 14,
        }}
      >
        <HeroBackground />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <Skeleton width={34} height={34} radius={10} color={onHero} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton width="30%" height={14} radius={4} color={onHero} />
            <Skeleton width="55%" height={11} radius={4} color={onHero} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Skeleton width={74} height={74} radius={37} color={onHero} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="45%" height={10} radius={4} color={onHero} />
            <Skeleton width="80%" height={16} radius={4} color={onHero} />
            <Skeleton width="50%" height={10} radius={4} color={onHero} />
          </View>
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          gap: 3,
          backgroundColor: T.surface,
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: 9,
        }}
      >
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <Skeleton width="60%" height={12} radius={4} color={T.surfaceAlt} />
          </View>
        ))}
      </View>
      <View style={{ height: 1, backgroundColor: T.line }} />

      <View style={{ padding: 16, gap: 14 }}>
        <View style={cardStyle({ padding: 16 })}>
          <Skeleton width="90%" height={14} radius={4} color={T.surfaceAlt} />
          <Skeleton
            width="60%"
            height={14}
            radius={4}
            color={T.surfaceAlt}
            style={{ marginTop: 8 }}
          />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={[cardStyle({ padding: 12 }), { width: '23%', alignItems: 'center', gap: 6 }]}
            >
              <Skeleton width="70%" height={13} radius={4} color={T.surfaceAlt} />
              <Skeleton width="50%" height={8} radius={3} color={T.surfaceAlt} />
            </View>
          ))}
        </View>
        <View style={cardStyle({ padding: 16 })}>
          <Skeleton width="40%" height={13} radius={4} color={T.surfaceAlt} />
          <View style={{ gap: 10, marginTop: 12 }}>
            <Skeleton width="100%" height={10} radius={5} color={T.surfaceAlt} />
            <Skeleton width="100%" height={10} radius={5} color={T.surfaceAlt} />
          </View>
        </View>
      </View>
    </View>
  );
};

// ── metric bar + bloom dots ─────────────────────────────────────────────────
export const MetricBar = ({
  label,
  value,
  max = 10,
}: {
  label: string;
  value: number;
  max?: number;
}): JSX.Element => {
  const tone = scoreTone(value);
  return (
    <View>
      <View style={styles.metricRow}>
        <Text style={styles.metricLabel}>{label}</Text>
        <Text style={[styles.metricValue, { color: tone.fg }]}>
          {value.toFixed(1)}
          <Text style={styles.metricMax}> / {max}</Text>
        </Text>
      </View>
      <Bar value={(value / max) * 100} color={tone.fg} track={T.surfaceAlt} />
    </View>
  );
};

export const BloomDots = ({ level }: { level: number }): JSX.Element => (
  <View>
    <View style={styles.metricRow}>
      <Text style={styles.metricLabel}>Bloom level</Text>
      <Text style={[styles.metricValue, { color: PRIMARY.ink }]}>
        L{level} · {BLOOM_LABEL[level]}
      </Text>
    </View>
    <View style={styles.bloomRow}>
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <View
          key={i}
          style={[styles.bloomDot, { backgroundColor: i <= level ? PRIMARY.solid : T.surfaceAlt }]}
        />
      ))}
    </View>
  </View>
);

// ── delta arrow (▲/▼ via the shared arrowUp icon, never a text glyph) ──────
export const DeltaArrow = ({
  value,
  size = 10,
  color,
}: {
  value: number;
  size?: number;
  /** Override the default success/danger tint — e.g. white on a colored hero. */
  color?: string;
}): JSX.Element => (
  <Icon.arrowUp
    size={size}
    color={color ?? (value >= 0 ? ST.success : ST.danger)}
    style={{ transform: [{ rotate: value >= 0 ? '0deg' : '180deg' }] }}
  />
);

// ── expandable question card ────────────────────────────────────────────────
export interface QCardQuestion {
  id: number;
  text: string;
  score: number;
  top?: boolean;
  verdict: string;
  relevance: number;
  depth: number;
  bloom: number;
  nudge: string | null;
  stronger: string | null;
  /** Topic tag — results-only, absent until the worker end-pass tags it. */
  topicName?: string;
  /** This question's rank among the class's questions (`class_rank`). */
  classRank?: number;
}

export const QCard = ({
  q,
  n,
  open,
  onToggle,
  coaching,
}: {
  q: QCardQuestion;
  n: number;
  open: boolean;
  onToggle: () => void;
  coaching: boolean;
}): JSX.Element => {
  const tone = scoreTone(q.score);
  return (
    <Touchable
      onPress={onToggle}
      style={cardStyle({
        padding: 0,
        overflow: 'hidden',
        borderColor: q.top ? `${PRIMARY.solid}40` : T.line,
      })}
    >
      <View style={styles.qHeadRow}>
        <View style={[styles.qIndex, { backgroundColor: q.top ? PRIMARY.soft : T.surfaceAlt }]}>
          <Text style={[styles.qIndexText, { color: q.top ? PRIMARY.ink : T.muted }]}>{n}</Text>
        </View>
        <View style={styles.qBody}>
          <Text style={styles.qText}>{q.text}</Text>
          {q.topicName || q.top || q.classRank ? (
            <View style={styles.qBadgeRow}>
              {q.topicName ? (
                <Chip bg={T.surfaceAlt} color={T.muted} mono>
                  {q.topicName.toUpperCase()}
                </Chip>
              ) : null}
              {q.top ? (
                <View style={styles.topBadge}>
                  <Icon.trophy size={10} color={PRIMARY.solid} />
                  <Text style={styles.topBadgeText}>TOP QUESTION</Text>
                </View>
              ) : null}
              {q.classRank ? (
                <Chip bg={ST.successSoft} color={ST.success} mono>
                  #{q.classRank} IN CLASS
                </Chip>
              ) : null}
            </View>
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.qScore, { color: tone.fg }]}>{q.score.toFixed(2)}</Text>
          <Text style={styles.qScoreMax}>/ 10</Text>
        </View>
        <Icon.chevronDown
          size={16}
          color={T.mutedSoft}
          style={{ marginTop: 3, transform: [{ rotate: open ? '180deg' : '0deg' }] }}
        />
      </View>
      {open ? (
        <View style={styles.qExpanded}>
          <Text style={styles.qVerdict}>{q.verdict}</Text>
          <Eyebrow>Breakdown</Eyebrow>
          <View style={{ gap: 11, marginTop: 10 }}>
            <MetricBar label="Relevance" value={q.relevance} />
            <MetricBar label="Depth" value={q.depth} />
            <BloomDots level={q.bloom} />
          </View>
          {coaching && q.nudge ? (
            <>
              <Eyebrow style={{ marginTop: 16 }}>Coach</Eyebrow>
              <View
                style={[
                  cardStyle({ backgroundColor: PRIMARY.soft, borderColor: `${PRIMARY.solid}33` }),
                  styles.coachRow,
                ]}
              >
                <Icon.sparkles size={15} color={PRIMARY.solid} style={{ marginTop: 2 }} />
                <Text style={styles.coachText}>
                  <Text style={styles.coachBold}>Try next → </Text>
                  {q.nudge}
                </Text>
              </View>
            </>
          ) : null}
          {coaching && q.stronger ? (
            <>
              <Eyebrow style={{ marginTop: 16 }}>Stronger phrasing</Eyebrow>
              <View style={cardStyle({ backgroundColor: T.surfaceAlt, marginTop: 9 })}>
                <Text style={styles.strongerText}>&ldquo;{q.stronger}&rdquo;</Text>
              </View>
            </>
          ) : null}
        </View>
      ) : null}
    </Touchable>
  );
};

// ── spinner (shared by the grading card + the composer's send button) ──────
export const Spinner = ({
  size = 14,
  color = PRIMARY.solid,
  track,
}: {
  size?: number;
  color?: string;
  track?: string;
}): JSX.Element => {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 800,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  // An SVG arc, not a per-side `borderTopColor` ring: RN/Android doesn't reliably
  // rasterize a distinctly-colored border side on a circular (fully-rounded)
  // border — it renders as a plain uniform ring, so a spin transform on it looks
  // frozen (a symmetric circle is identical at every rotation angle). `Ring`
  // elsewhere in this file already uses the SVG-stroke technique for the same
  // reason; this is the same fix.
  const stroke = 2;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const arcLength = circumference * 0.28;
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ rotate }] }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={track ?? 'rgba(255,255,255,0.4)'}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={`${arcLength} ${circumference - arcLength}`}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
};

// ── grading animation card ──────────────────────────────────────────────────
const GRADING_PHASES = [
  'Reading your question',
  'Checking the passage',
  'Scoring relevance · Bloom · depth',
];

export const GradingCard = ({ text }: { text: string }): JSX.Element => {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPhase((p) => (p + 1) % GRADING_PHASES.length), 620);
    return () => clearInterval(id);
  }, []);
  return (
    <View style={cardStyle({ backgroundColor: PRIMARY.soft, borderColor: `${PRIMARY.solid}33` })}>
      <View style={styles.gradingHead}>
        <Spinner size={14} color={PRIMARY.solid} track={`${PRIMARY.solid}33`} />
        <Eyebrow color={PRIMARY.ink}>Grading</Eyebrow>
      </View>
      <Text style={styles.gradingQuestion}>&ldquo;{text}&rdquo;</Text>
      <Text style={styles.gradingPhase}>› {GRADING_PHASES[phase]}…</Text>
    </View>
  );
};

// ── top warning toast (1-minute-left notice) ────────────────────────────────
// Not the shared showToast() (@core/utils) — that's a fixed-duration, bottom,
// plain-text pill (see ToastHost.tsx). This is a top-anchored banner with a
// manual dismiss AND a ring that fills over `duration` ms to auto-dismiss —
// a distinct shape none of the shared global overlays cover, so per
// CONVENTIONS.md ("build LOCAL by default") it lives here, module-only.
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const CountdownRing = ({
  size = 24,
  stroke = 2,
  duration = 3000,
  color,
  track,
  onComplete,
}: {
  size?: number;
  stroke?: number;
  duration?: number;
  color: string;
  track?: string;
  onComplete: () => void;
}): JSX.Element => {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished) onComplete();
    });
    return () => anim.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run the fill once per mount
  }, []);
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const strokeDashoffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, 0],
  });
  return (
    <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={track ?? `${color}33`}
        strokeWidth={stroke}
        fill="none"
      />
      <AnimatedCircle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth={stroke}
        strokeDasharray={circumference}
        strokeDashoffset={strokeDashoffset}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
};

export const TimeWarningToast = ({
  visible,
  message,
  topInset,
  onDismiss,
}: {
  visible: boolean;
  message: string;
  topInset: number;
  onDismiss: () => void;
}): JSX.Element | null => {
  const translateY = useRef(new Animated.Value(-80)).current;
  useEffect(() => {
    if (visible) {
      translateY.setValue(-80);
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, friction: 8 }).start();
    }
  }, [visible, translateY]);
  if (!visible) return null;
  return (
    <Animated.View style={[styles.warnToast, { top: topInset + 10, transform: [{ translateY }] }]}>
      <Icon.clock size={15} color={ST.warning} />
      <Text style={styles.warnToastText}>{message}</Text>
      <Touchable accessibilityLabel="Dismiss" onPress={onDismiss} style={styles.warnToastClose}>
        <CountdownRing size={24} duration={5000} color={ST.warning} onComplete={onDismiss} />
        <View style={[StyleSheet.absoluteFill, styles.warnToastCloseIcon]}>
          <Icon.x size={11} color={ST.warning} />
        </View>
      </Touchable>
    </Animated.View>
  );
};

// ── inline PDF reading pane (Assessment screen's Reading tab) ──────────────
// The live/results endpoints hand back a presigned S3 PDF, not passage text —
// download it locally first, then render natively via react-native-pdf. Same
// technique as profile/components/DocPreview.tsx (avoids the S3-fetch latency
// a WebView/Google-viewer approach hits, and react-native-pdf needs a plain
// local file, not a query-string-bearing remote URL, to page reliably).
// Cache filename must be unique PER ASSESSMENT. Keying it on the basename alone collided:
// the backend names most readings `reading.pdf`, so every assessment mapped to the same cache
// file and one assessment could render another's PDF (or fail on a half-overwritten file).
// Hash the S3 object PATH — stable per assessment — and deliberately NOT the query string,
// whose presigned `X-Amz-*` params rotate on every API response and would defeat caching.
const hashString = (s: string): string => {
  let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
};

const pdfCacheNameFor = (url: string): string => {
  const path = url.split('?')[0] ?? url;
  const clean = (path.split('/').pop() || 'reading.pdf').replace(/[^\w.-]+/g, '_');
  return `curiosity-reading-${hashString(path)}-${clean}`;
};

/**
 * ONE download per url per app session, shared by every mount.
 *
 * The Reading tab is unmounted the moment the student flips to Questions (the Assessment
 * screen renders one tab or the other), so flipping back used to start a SECOND
 * `downloadAsync` writing the SAME cache path while the first was still running — two writers
 * on one file, a truncated PDF, and the intermittent "Couldn't load the reading." Sharing the
 * in-flight promise means a re-mount either joins the running download or reuses the finished
 * file, so a tab flip is now free.
 *
 * Memory-only on purpose: a file left half-written by a killed app must be re-downloaded on
 * the next launch, never trusted because it happens to exist on disk.
 */
const pdfDownloads = new Map<string, Promise<string>>();

const downloadReading = (url: string): Promise<string> => {
  const inFlight = pdfDownloads.get(url);
  if (inFlight) return inFlight;
  const started = (async () => {
    const target = FileSystem.cacheDirectory + pdfCacheNameFor(url);
    const dl = await FileSystem.downloadAsync(url, target);
    // ⚠️ downloadAsync RESOLVES on 4xx/5xx — it only rejects on a transport-level failure.
    // An expired/invalid presigned S3 url returns 403 and the XML error body gets written
    // INTO the file; react-native-pdf then fails to parse it, which is what surfaced as
    // "Couldn't load the reading". Check the status explicitly (same pattern as
    // profile/components/ResumeBuilder.tsx) and bin the poisoned file so a retry — or a
    // later visit with a fresh presigned url — can't be served the cached error body.
    if (dl.status !== 200) {
      await FileSystem.deleteAsync(target, { idempotent: true }).catch(() => {});
      throw new Error(`reading download failed (HTTP ${dl.status})`);
    }
    return dl.uri;
  })();
  pdfDownloads.set(url, started);
  // Never cache a failure — the next mount (or Try again) has to be free to retry.
  void started.catch(() => pdfDownloads.delete(url));
  return started;
};

// Faculty can attach an IMAGE as the reading (CreateAssessment's picker accepts
// `application/pdf` and `image/*`), and the url is served as-is — so a png/jpg must NOT go
// through react-native-pdf (it fails to parse and shows "Couldn't load the reading").
// Detected from the S3 object path's extension (the query string is presigned noise).
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i;
const isImageUrl = (url: string): boolean => IMAGE_EXT.test(url.split('?')[0] ?? url);

const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;

/** Pinch-to-zoom + pan + double-tap image viewer for an image reading. Pure JS on
 *  gesture-handler + reanimated (both already native in the app) — identical on iOS and
 *  Android (RN's ScrollView `maximumZoomScale` is iOS-only, so it can't be used here). */
const ZoomableImage = ({
  uri,
  width,
  height,
  onError,
}: {
  uri: string;
  width: number;
  height: number;
  onError: () => void;
}): JSX.Element => {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);

  // Keep the zoomed image covering the pane — never let it be dragged off into blank space.
  const clamp = (v: number, s: number, size: number): number => {
    'worklet';
    const max = (size * (s - 1)) / 2;
    return Math.min(max, Math.max(-max, v));
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.min(MAX_ZOOM, Math.max(1, savedScale.value * e.scale));
      tx.value = clamp(tx.value, scale.value, width);
      ty.value = clamp(ty.value, scale.value, height);
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    });

  const pan = Gesture.Pan()
    .averageTouches(true)
    .onUpdate((e) => {
      tx.value = clamp(savedTx.value + e.translationX, scale.value, width);
      ty.value = clamp(savedTy.value + e.translationY, scale.value, height);
    })
    .onEnd(() => {
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      const next = scale.value > 1 ? 1 : DOUBLE_TAP_ZOOM;
      scale.value = withTiming(next);
      savedScale.value = next;
      tx.value = withTiming(0);
      ty.value = withTiming(0);
      savedTx.value = 0;
      savedTy.value = 0;
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
      <Reanimated.View style={[{ width, height, overflow: 'hidden' }]}>
        <Reanimated.View style={[{ width, height }, animatedStyle]}>
          <Image
            source={{ uri }}
            style={{ width, height }}
            resizeMode="contain"
            onError={onError}
          />
        </Reanimated.View>
      </Reanimated.View>
    </GestureDetector>
  );
};

export const PdfReading = ({
  url,
  onRetry,
}: {
  url: string;
  /** Called alongside a "Try again" tap so the caller can refetch a FRESH presigned url —
   *  re-downloading an expired one only ever 403s again. */
  onRetry?: () => void;
}): JSX.Element => {
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    let cancelled = false;
    setLocalUri(null);
    setFailed(false);
    // No reading attached (or the backend sent an empty url) — there is nothing to download,
    // so fail fast instead of handing downloadAsync a junk target and reporting it as a
    // network problem.
    if (!url) {
      setFailed(true);
      return undefined;
    }
    // A "Try again" must genuinely re-download: drop even a SUCCESSFUL cached download, since
    // the failure may have come from the renderer choking on a file that arrived with a 200
    // (an error page served as the PDF, or a corrupt body).
    if (attempt > 0) pdfDownloads.delete(url);
    downloadReading(url)
      .then((uri) => {
        if (!cancelled) setLocalUri(uri);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [url, attempt]);

  return (
    <View
      style={styles.pdfPane}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setPageSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
      }}
    >
      {failed ? (
        <View style={styles.pdfPlaceholder}>
          <Icon.info size={26} color={T.mutedSoft} />
          {/* Distinguish "there is no reading" from "the reading failed to download" — retrying
              a missing url can never succeed, so don't offer a button that does nothing. */}
          <Text style={styles.pdfPlaceholderText}>
            {url ? 'Couldn’t load the reading.' : 'No reading was attached to this assessment.'}
          </Text>
          {url ? (
            <Touchable
              accessibilityLabel="Try again"
              onPress={() => {
                // Ask for a fresh presigned url as well — S3 links expire, and re-downloading
                // an expired one can only 403 again. The url prop changing re-runs the effect
                // on its own; `attempt` covers the case where it comes back identical.
                onRetry?.();
                setAttempt((a) => a + 1);
              }}
              style={styles.pdfRetryBtn}
            >
              <Text style={styles.pdfRetryText}>Try again</Text>
            </Touchable>
          ) : null}
        </View>
      ) : localUri && pageSize.w > 0 && pageSize.h > 0 && isImageUrl(url) ? (
        <ZoomableImage
          uri={localUri}
          width={pageSize.w}
          height={pageSize.h}
          onError={() => setFailed(true)}
        />
      ) : localUri && pageSize.w > 0 && pageSize.h > 0 ? (
        <Pdf
          source={{ uri: localUri, cache: true }}
          onError={() => setFailed(true)}
          trustAllCerts={false}
          horizontal={false}
          enablePaging={false}
          enableAnnotationRendering={false}
          spacing={8}
          fitPolicy={0}
          // Pinch-to-zoom (QA: small text in the reading needed zooming). The floor stays at
          // 1 so the page can never shrink below the pane width — that's what used to let it
          // drift sideways on iOS; zoomed-in, horizontal pan is expected and returns on zoom-out.
          minScale={1}
          maxScale={3}
          scale={1}
          style={{ width: pageSize.w, height: pageSize.h }}
        />
      ) : (
        <View style={styles.pdfPlaceholder}>
          <Skeleton width="60%" height={16} radius={5} color={T.surfaceAlt} />
          <Skeleton
            width="90%"
            height={11}
            radius={4}
            color={T.surfaceAlt}
            style={{ marginTop: 12 }}
          />
          <Skeleton
            width="80%"
            height={11}
            radius={4}
            color={T.surfaceAlt}
            style={{ marginTop: 8 }}
          />
        </View>
      )}
    </View>
  );
};

// ── right-side reading drawer (prototype "reading drawer") ─────────────────
const SCREEN_W = Dimensions.get('window').width;

export const ReadingDrawer = ({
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

const styles = StyleSheet.create({
  eyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  chipText: { fontSize: 11, lineHeight: 15 },
  ringCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 5,
  },
  metricLabel: { fontSize: 11, color: T.muted },
  metricValue: { fontSize: 11.5, fontFamily: FONTS.monoBold, fontWeight: '700' },
  metricMax: { color: T.mutedSoft, fontFamily: FONTS.mono, fontWeight: '400' },
  bloomRow: { flexDirection: 'row', gap: 5 },
  bloomDot: { flex: 1, height: 6, borderRadius: 3 },
  qHeadRow: { flexDirection: 'row', gap: 11, alignItems: 'flex-start', padding: 5 },
  qIndex: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qIndexText: { fontFamily: FONTS.monoBold, fontSize: 11.5, fontWeight: '700' },
  qBody: { flex: 1, minWidth: 0 },
  qText: { fontSize: 14, color: T.ink, lineHeight: 19.6, fontFamily: FONTS.sansMedium },
  qBadgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  topBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: PRIMARY.soft,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  topBadgeText: { fontFamily: FONTS.monoBold, fontSize: 9, color: PRIMARY.ink, letterSpacing: 0.4 },
  qScore: { fontFamily: FONTS.monoBold, fontSize: 16, fontWeight: '800' },
  qScoreMax: { fontSize: 8.5, fontFamily: FONTS.mono, color: T.mutedSoft, letterSpacing: 0.3 },
  qExpanded: {
    paddingHorizontal: 5,
    paddingBottom: 5,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  qVerdict: {
    fontFamily: FONTS.serifItalic,
    fontSize: 15,
    color: T.ink,
    paddingVertical: 9,
    letterSpacing: 0.3,
  },
  coachRow: { flexDirection: 'row', gap: 9, marginTop: 9 },
  coachText: { flex: 1, fontSize: 13, color: T.ink, lineHeight: 19.5, fontFamily: FONTS.sans },
  coachBold: { fontFamily: FONTS.sansBold, color: PRIMARY.ink },
  strongerText: {
    fontFamily: FONTS.serifItalic,
    fontSize: 14,
    color: T.ink,
    lineHeight: 21,
    letterSpacing: 0.3,
  },
  gradingHead: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  gradingQuestion: {
    fontFamily: FONTS.serifItalic,
    fontSize: 15,
    color: T.ink,
    marginVertical: 10,
    lineHeight: 21,
    letterSpacing: 0.3,
  },
  gradingPhase: {
    fontFamily: FONTS.monoBold,
    fontSize: 11.5,
    color: PRIMARY.ink,
    letterSpacing: 0.3,
  },
  pdfPane: { flex: 1, backgroundColor: '#fff' },
  pdfPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  pdfPlaceholderText: { fontSize: 12.5, color: T.muted, textAlign: 'center', lineHeight: 19 },
  pdfRetryBtn: {
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
  },
  pdfRetryText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  drawerOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 130,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  drawerBackdrop: { backgroundColor: 'rgba(18,16,14,0.5)' },
  drawerPanel: { width: '92%', maxWidth: 380, height: '100%', backgroundColor: T.bg },
  warnToast: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 150,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: `${ST.warning}52`,
    borderRadius: 13,
    paddingVertical: 11,
    paddingHorizontal: 13,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  warnToastText: { flex: 1, fontSize: 12.5, fontFamily: FONTS.sansMedium, color: T.ink },
  warnToastClose: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  warnToastCloseIcon: { alignItems: 'center', justifyContent: 'center' },
});
