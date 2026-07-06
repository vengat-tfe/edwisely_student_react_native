/* eslint-disable react/display-name -- icon factory returns small stateless SVG components */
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
  check: make(p('M5 12l4 4 10-10')),
  x: make(p('M6 6l12 12M18 6L6 18')),
  arrowRight: make(p('M5 12h14M13 6l6 6-6 6')),
  arrowUp: make(p('M12 19V5M6 11l6-6 6 6')),
  arrowDown: make(p('M12 5v14M6 13l6 6 6-6')),
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronRight: make(p('M9 6l6 6-6 6')),
  play: make(p('M7 4l13 8-13 8V4z')),
  clock: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {stroke('M12 7v5l3 2', c, sw)}
    </>
  )),
  lock: make((c, sw) => (
    <>
      {stroke('M5.5 10.5h13v10h-13z', c, sw)}
      {stroke('M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3', c, sw)}
      <Circle cx={12} cy={15} r={1.4} stroke={c} strokeWidth={sw} />
    </>
  )),
  docs: make((c, sw) => (
    <>
      {stroke('M5 3h11l4 4v14H5z', c, sw)}
      {stroke('M15 3v5h5', c, sw)}
      {stroke('M9 13h7M9 17h7M9 9h3', c, sw)}
    </>
  )),
  target: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={5} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={1.4} fill={c} />
    </>
  )),
  user: make((c, sw) => (
    <>
      <Circle cx={12} cy={8} r={4} stroke={c} strokeWidth={sw} />
      {stroke('M4 21c0-4 4-6 8-6s8 2 8 6', c, sw)}
    </>
  )),
  users: make((c, sw) => (
    <>
      <Circle cx={9} cy={8} r={3.4} stroke={c} strokeWidth={sw} />
      {stroke('M2.5 20c0-3.3 3-5 6.5-5s6.5 1.7 6.5 5', c, sw)}
      {stroke('M17 5.2a3.4 3.4 0 010 6.4M22 20c0-2.6-1.6-4.2-4-4.8', c, sw)}
    </>
  )),
  sparkles: make((c, sw) => (
    <>
      {stroke('M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z', c, sw)}
      {stroke('M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z', c, sw)}
    </>
  )),
  refresh: make((c, sw) => (
    <>
      {stroke('M4 4v6h6', c, sw)}
      {stroke('M20 20v-6h-6', c, sw)}
      {stroke('M5 14a8 8 0 0014 5M19 10A8 8 0 005 5', c, sw)}
    </>
  )),
};
