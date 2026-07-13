// SVG charts transcribed 1:1 from the prototype's chart functions (arcSVG / radarSVG
// + the ResultQ score ring). All react-native-svg.
import { View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { A, C } from '../theme';

/** Confidence arc — an area+line sparkline of per-segment confidence (0..1). */
export const ConfidenceArc = ({ values }: { values: number[] }): JSX.Element => {
  const w = 100;
  const h = 40;
  const n = values.length;
  const pts = values.map((v, i): [number, number] => [(i / (n - 1)) * w, h - v * (h - 6) - 3]);
  const line = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
    .join(' ');
  const area =
    `M0,${h} ` +
    pts.map((p) => `L${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') +
    ` L${w},${h} Z`;
  return (
    <Svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="rgba(120,175,235,.55)" />
          <Stop offset="1" stopColor="rgba(120,175,235,0)" />
        </LinearGradient>
      </Defs>
      <Path d={area} fill="url(#ag)" />
      <Path
        d={line}
        fill="none"
        stroke="#7FB0EB"
        strokeWidth={1.4}
        vectorEffect="non-scaling-stroke"
      />
      {pts
        .filter((_, i) => i % 2 === 0)
        .map((p, i) => (
          <Circle key={i} cx={p[0].toFixed(1)} cy={p[1].toFixed(1)} r={1.6} fill="#bfe0ff" />
        ))}
    </Svg>
  );
};

/** Delivery radar — [label, value/10] pairs on a 5-axis polygon. */
export const RadarChart = ({ data }: { data: [string, number][] }): JSX.Element => {
  const cx = 120;
  const cy = 104;
  const R = 70;
  const n = data.length;
  const pt = (i: number, r: number): [number, number] => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const poly = data
    .map((d, i) =>
      pt(i, R * (d[1] / 10))
        .map((v) => v.toFixed(1))
        .join(','),
    )
    .join(' ');
  return (
    // Wrap in an aspect-sized box: an Svg with only `width="100%"` and no height
    // collapses in react-native-svg and doesn't render.
    <View style={{ width: '100%', maxWidth: 260, aspectRatio: 240 / 208, alignSelf: 'center' }}>
      <Svg viewBox="0 0 240 208" width="100%" height="100%">
        {[0.34, 0.67, 1].map((f, gi) => (
          <Polygon
            key={gi}
            points={data
              .map((_, i) =>
                pt(i, R * f)
                  .map((v) => v.toFixed(1))
                  .join(','),
              )
              .join(' ')}
            fill="none"
            stroke={C.line}
            strokeWidth={1}
          />
        ))}
        {data.map((_, i) => {
          const [x, y] = pt(i, R);
          return (
            <Line
              key={i}
              x1={cx}
              y1={cy}
              x2={x.toFixed(1)}
              y2={y.toFixed(1)}
              stroke={C.lineSoft}
              strokeWidth={1}
            />
          );
        })}
        <Polygon points={poly} fill={A.primary18} stroke={C.primary} strokeWidth={1.7} />
        {data.map((d, i) => {
          const [x, y] = pt(i, R * (d[1] / 10));
          return <Circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={2.5} fill={C.primary} />;
        })}
        {data.map((d, i) => {
          const [x, y] = pt(i, R + 16);
          const ax = Math.cos(-Math.PI / 2 + (i * 2 * Math.PI) / n);
          const anchor = ax > 0.2 ? 'start' : ax < -0.2 ? 'end' : 'middle';
          return (
            <SvgText
              key={i}
              x={x.toFixed(1)}
              y={(y + 3).toFixed(1)}
              fontSize={9}
              fill={C.muted}
              textAnchor={anchor}
            >
              {d[0]}
            </SvgText>
          );
        })}
      </Svg>
    </View>
  );
};

/** Score ring — a 58×58 progress ring (score / marks) with the score in the centre. */
export const ScoreRing = ({ score, marks }: { score: number; marks: number }): JSX.Element => {
  const c = 2 * Math.PI * 20;
  const off = c - (score / marks) * c;
  return (
    <Svg width={58} height={58}>
      <G rotation={-90} originX={29} originY={29}>
        <Circle cx={29} cy={29} r={20} fill="none" stroke={C.primarySoft} strokeWidth={5} />
        <Circle
          cx={29}
          cy={29}
          r={20}
          fill="none"
          stroke={C.primary}
          strokeWidth={5}
          strokeDasharray={c}
          strokeDashoffset={off}
          strokeLinecap="round"
        />
      </G>
    </Svg>
  );
};
