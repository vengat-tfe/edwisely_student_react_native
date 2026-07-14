// Practice trend — SVG line chart of practice_trend.tests[].performance over time
// (oldest → newest, pre-sorted by the API). Mirrors the Ring atom's SVG usage.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { T, type Tone } from '../theme';

const H = 64;
const PAD_X = 6;
const PAD_Y = 8;

export const PracticeTrendChart = ({
  values,
  tone,
}: {
  /** performance % per test, oldest → newest. */
  values: number[];
  tone: Tone;
}): JSX.Element | null => {
  const [w, setW] = useState(0);
  if (values.length === 0) return null;

  const pw = Math.max(0, w - PAD_X * 2);
  const ph = H - PAD_Y * 2;
  const n = values.length;
  const xAt = (i: number): number => (n === 1 ? PAD_X + pw / 2 : PAD_X + (i / (n - 1)) * pw);
  const yAt = (v: number): number => PAD_Y + (1 - Math.min(100, Math.max(0, v)) / 100) * ph;
  const pts = values.map((v, i) => `${xAt(i)},${yAt(v)}`).join(' ');

  return (
    <View style={styles.wrap} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 ? (
        <Svg width={w} height={H}>
          {/* baseline + midline */}
          <Line
            x1={PAD_X}
            y1={PAD_Y + ph}
            x2={w - PAD_X}
            y2={PAD_Y + ph}
            stroke={T.lineSoft}
            strokeWidth={1}
          />
          <Line
            x1={PAD_X}
            y1={PAD_Y + ph / 2}
            x2={w - PAD_X}
            y2={PAD_Y + ph / 2}
            stroke={T.lineSoft}
            strokeWidth={1}
            strokeDasharray="3 4"
          />
          {n > 1 ? (
            <Polyline
              points={pts}
              fill="none"
              stroke={tone.solid}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
          {values.map((v, i) => {
            const last = i === n - 1;
            return (
              <Circle
                key={i}
                cx={xAt(i)}
                cy={yAt(v)}
                r={last ? 4 : 3}
                fill={last ? tone.solid : T.surface}
                stroke={tone.solid}
                strokeWidth={2}
              />
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { height: H, marginBottom: 13 },
});
