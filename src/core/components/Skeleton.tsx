import { useEffect, useId, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type DimensionValue,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@core/theme';

interface SkeletonProps {
  /** Block width — number (px) or percent string. Default '100%'. */
  width?: DimensionValue;
  /** Block height in px. Default 14. */
  height?: number;
  /** Corner radius. Default 6. */
  radius?: number;
  /** Base block color. Defaults to the theme's muted surface. */
  color?: string;
  /** Sweep highlight color. Default soft white. */
  highlight?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * A single shimmering placeholder block with a left-to-right gradient sweep.
 * Compose several into a screen-shaped skeleton (see profile's `ProfileSkeleton`)
 * to show structure while data loads. Uses react-native-svg (already a dep) for the
 * soft gradient band — no extra native module / rebuild needed.
 */
export const Skeleton = ({
  width = '100%',
  height = 14,
  radius = 6,
  color,
  highlight = 'rgba(255,255,255,0.65)',
  style,
}: SkeletonProps): JSX.Element => {
  const theme = useTheme();
  const gradId = useId();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const base = color ?? theme.colors.surfaceMuted;

  useEffect(() => {
    if (w === 0) return undefined;
    const loop = Animated.loop(
      Animated.timing(x, {
        toValue: 1,
        duration: 1200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [w, x]);

  const onLayout = (e: LayoutChangeEvent): void => {
    const next = Math.round(e.nativeEvent.layout.width);
    if (next !== w) setW(next);
  };

  // The gradient band is one block-width wide and slides from fully off the left
  // (-w) to fully off the right (+w); overflow:hidden clips it to the block.
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [-w, w] });

  return (
    <View
      onLayout={onLayout}
      style={[
        { width, height, borderRadius: radius, backgroundColor: base, overflow: 'hidden' },
        style,
      ]}
    >
      {w > 0 ? (
        <Animated.View
          style={[StyleSheet.absoluteFillObject, { transform: [{ translateX }] }]}
          pointerEvents="none"
        >
          <Svg width={w} height={height}>
            <Defs>
              <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={highlight} stopOpacity={0} />
                <Stop offset="0.5" stopColor={highlight} stopOpacity={1} />
                <Stop offset="1" stopColor={highlight} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width={w} height={height} fill={`url(#${gradId})`} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
};
