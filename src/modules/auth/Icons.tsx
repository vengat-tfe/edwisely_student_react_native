// Icons for the login flow — react-native-svg with the EXACT path data from the
// prototype's stroke icon set (strokeWidth 1.6, round caps/joins, no fill).
/* eslint-disable react/display-name -- icon factory returns small stateless SVG components */
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}

const make =
  (render: (stroke: string, sw: number) => JSX.Element) =>
  ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {render(color, strokeWidth)}
    </Svg>
  );

const stroke = (d: string) => (c: string, sw: number) => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);

export const Icon = {
  check: make(stroke('M5 12l4 4 10-10')),
  arrowRight: make(stroke('M5 12h14M13 6l6 6-6 6')),
  chevronLeft: make(stroke('M15 6l-6 6 6 6')),
  chevronRight: make(stroke('M9 6l6 6-6 6')),
  shield: make(stroke('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z')),
  phone: make(
    stroke('M5 4h4l2 5-3 2a11 11 0 005 5l2-3 5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z'),
  ),
  bell: make((c, sw) => (
    <>
      <Path
        d="M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z"
        stroke={c}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M10 21h4" stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
    </>
  )),
  mail: make((c, sw) => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2} stroke={c} strokeWidth={sw} />
      <Path
        d="M3 7l9 6 9-6"
        stroke={c}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  )),
  grid: make((c, sw) => (
    <>
      <Rect x={3} y={3} width={7} height={7} rx={1.5} stroke={c} strokeWidth={sw} />
      <Rect x={14} y={3} width={7} height={7} rx={1.5} stroke={c} strokeWidth={sw} />
      <Rect x={3} y={14} width={7} height={7} rx={1.5} stroke={c} strokeWidth={sw} />
      <Rect x={14} y={14} width={7} height={7} rx={1.5} stroke={c} strokeWidth={sw} />
    </>
  )),
  eye: make((c, sw) => (
    <>
      <Path
        d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"
        stroke={c}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={12} r={3} stroke={c} strokeWidth={sw} />
    </>
  )),
  eyeOff: make(
    stroke(
      'M3 3l18 18M10.6 10.6a3 3 0 004.2 4.2M9.4 5.2A9.6 9.6 0 0112 5c6 0 10 7 10 7a17 17 0 01-3 3.6M6.3 6.3A17 17 0 002 12s4 7 10 7a9.5 9.5 0 004-.9',
    ),
  ),
};
