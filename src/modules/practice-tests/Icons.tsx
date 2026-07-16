/* eslint-disable react/display-name -- icon factory returns small stateless SVG components */
// Exact SVG paths from the Student_Mobile_Quizzes&tests prototype icon set.
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}

const make =
  (render: (c: string, sw: number) => JSX.Element) =>
  ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {render(color, strokeWidth)}
    </Svg>
  );

const p = (d: string) => (c: string, sw: number) => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);
const stroke = (d: string, c: string, sw: number): JSX.Element => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);

export const Icon = {
  search: make((c, sw) => (
    <>
      <Circle cx={11} cy={11} r={7} stroke={c} strokeWidth={sw} />
      {stroke('M21 21l-5-5', c, sw)}
    </>
  )),
  x: make(p('M6 6l12 12M18 6L6 18')),
  check: make(p('M5 12l4 4 10-10')),
  plus: make(p('M12 5v14M5 12h14')),
  clock: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {stroke('M12 7v5l3 2', c, sw)}
    </>
  )),
  sparkles: make((c, sw) => (
    <>
      {stroke('M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z', c, sw)}
      {stroke('M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z', c, sw)}
    </>
  )),
  zap: make(p('M13 2L4 14h7l-1 8 9-12h-7z')),
  arrowRight: make(p('M5 12h14M13 6l6 6-6 6')),
  chevronRight: make(p('M9 6l6 6-6 6')),
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronDown: make(p('M6 9l6 6 6-6')),
  play: make(p('M7 4l13 8-13 8V4z')),
  trend: make((c, sw) => (
    <>
      {stroke('M3 17l6-6 4 4 8-9', c, sw)}
      {stroke('M16 6h5v5', c, sw)}
    </>
  )),
  target: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={5} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={1.4} fill={c} />
    </>
  )),
  refresh: make((c, sw) => (
    <>
      {stroke('M4 4v6h6', c, sw)}
      {stroke('M20 20v-6h-6', c, sw)}
      {stroke('M5 14a8 8 0 0014 5M19 10A8 8 0 005 5', c, sw)}
    </>
  )),
  info: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {stroke('M12 11v5M12 8h.01', c, sw)}
    </>
  )),
  bulb: make((c, sw) => (
    <>
      {stroke('M9 21h6M10 18h4', c, sw)}
      {stroke('M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z', c, sw)}
    </>
  )),
  flag: make(p('M5 22V3l8 2 6-1v11l-6 1-6-1v7')),
  shield: make(p('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z')),
  docs: make((c, sw) => (
    <>
      {stroke('M5 3h11l4 4v14H5z', c, sw)}
      {stroke('M15 3v5h5', c, sw)}
      {stroke('M9 13h7M9 17h7M9 9h3', c, sw)}
    </>
  )),
  book: make((c, sw) => (
    <>
      {stroke('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', c, sw)}
      {stroke('M20 4h-5v17h5z', c, sw)}
    </>
  )),
  barChart: make((c, sw) => (
    <>
      {stroke('M3 21h18', c, sw)}
      {stroke('M7 21V11M12 21V4M17 21V14', c, sw)}
    </>
  )),
};

export type IconCmp = (typeof Icon)[keyof typeof Icon];
