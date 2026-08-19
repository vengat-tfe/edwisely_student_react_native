// GoCode icons — react-native-svg with exact prototype path data (never emoji).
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
  (render: (c: string, sw: number) => JSX.Element) =>
  ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {render(color, strokeWidth)}
    </Svg>
  );

const p = (d: string) => (c: string, sw: number) => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);
const s = (d: string, c: string, sw: number): JSX.Element => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);

export const Icon = {
  code: make(p('M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14')),
  // Result tab / submission glyphs — same path data as the coding-assessment test screen's
  // icon set, so both modules' Code|Result tab bars and submission cards read identically.
  terminal: make(p('M5 5h14v14H5zM8 9l3 3-3 3M13 15h3')),
  flag: make(p('M5 21V4h11l-1.5 4L16 12H5')),
  play: make(p('M7 4l13 8-13 8V4z')),
  check: make(p('M5 12l4 4 10-10')),
  x: make(p('M6 6l12 12M18 6L6 18')),
  plus: make(p('M12 5v14M5 12h14')),
  bell: make((c, sw) => (
    <>
      {s('M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z', c, sw)}
      {s('M10 21h4', c, sw)}
    </>
  )),
  chevronRight: make(p('M9 6l6 6-6 6')),
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronDown: make(p('M6 9l6 6 6-6')),
  arrowRight: make(p('M5 12h14M13 6l6 6-6 6')),
  arrowUp: make(p('M12 19V5M6 11l6-6 6 6')),
  arrowDown: make(p('M12 5v14M6 13l6 6 6-6')),
  refresh: make((c, sw) => (
    <>
      {s('M4 4v6h6', c, sw)}
      {s('M20 20v-6h-6', c, sw)}
      {s('M5 14a8 8 0 0014 5M19 10A8 8 0 005 5', c, sw)}
    </>
  )),
  search: make((c, sw) => (
    <>
      <Circle cx={11} cy={11} r={7} stroke={c} strokeWidth={sw} />
      {s('M21 21l-5-5', c, sw)}
    </>
  )),
  flame: make(p('M12 3s5 4 5 9a5 5 0 01-10 0c0-2 1-3 1-3s0 2 2 2c0-3 2-5 2-8z')),
  zap: make(p('M13 2L4 14h7l-1 8 9-12h-7z')),
  trophy: make((c, sw) => (
    <>
      {s('M8 4h8v4a4 4 0 01-8 0V4z', c, sw)}
      {s('M8 5H5v1a3 3 0 003 3M16 5h3v1a3 3 0 01-3 3', c, sw)}
      {s('M10 13h4M9 20h6M11 16h2v4h-2z', c, sw)}
    </>
  )),
  trend: make((c, sw) => (
    <>
      {s('M3 17l6-6 4 4 8-9', c, sw)}
      {s('M16 6h5v5', c, sw)}
    </>
  )),
  sparkles: make((c, sw) => (
    <>
      {s('M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z', c, sw)}
      {s('M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z', c, sw)}
    </>
  )),
  bulb: make((c, sw) => (
    <>
      {s('M9 21h6M10 18h4', c, sw)}
      {s('M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z', c, sw)}
    </>
  )),
  docs: make((c, sw) => (
    <>
      {s('M5 3h11l4 4v14H5z', c, sw)}
      {s('M15 3v5h5', c, sw)}
      {s('M9 13h7M9 17h7M9 9h3', c, sw)}
    </>
  )),
  clock: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M12 7v5l3 2', c, sw)}
    </>
  )),
  info: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M12 11v5M12 8h.01', c, sw)}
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
  hash: make(p('M4 9h16M4 15h16M10 3 8 21M16 3l-2 18')),
  list: make(p('M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01')),
  edit: make(
    p(
      'M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z',
    ),
  ),
  target: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={5} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={1.4} fill={c} />
    </>
  )),
  users: make((c, sw) => (
    <>
      <Circle cx={9} cy={8} r={3.4} stroke={c} strokeWidth={sw} />
      {s('M2.5 20c0-3.3 3-5 6.5-5s6.5 1.7 6.5 5', c, sw)}
      {s('M17 5.2a3.4 3.4 0 010 6.4M22 20c0-2.6-1.6-4.2-4-4.8', c, sw)}
    </>
  )),
  book: make((c, sw) => (
    <>
      {s('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', c, sw)}
      {s('M20 4h-5v17h5z', c, sw)}
    </>
  )),
  layers: make((c, sw) => (
    <>
      {s('M12 2L2 7l10 5 10-5-10-5z', c, sw)}
      {s('M2 17l10 5 10-5M2 12l10 5 10-5', c, sw)}
    </>
  )),
  briefcase: make((c, sw) => (
    <>
      <Rect x={3} y={7} width={18} height={13} rx={2} stroke={c} strokeWidth={sw} />
      {s('M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M3 13h18', c, sw)}
    </>
  )),
};
