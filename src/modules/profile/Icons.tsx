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
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronRight: make(p('M9 6l6 6-6 6')),
  chevronDown: make(p('M6 9l6 6 6-6')),
  check: make(p('M5 12l4 4 10-10')),
  x: make(p('M6 6l12 12M18 6L6 18')),
  plus: make(p('M12 5v14M5 12h14')),
  search: make((c, sw) => (
    <>
      <Circle cx={11} cy={11} r={7} stroke={c} strokeWidth={sw} />
      {s('M21 21l-5-5', c, sw)}
    </>
  )),
  arrowRight: make(p('M5 12h14M13 6l6 6-6 6')),
  arrowDown: make(p('M12 5v14M6 13l6 6 6-6')),
  zap: make(p('M13 2L4 14h7l-1 8 9-12h-7z')),
  flame: make(p('M12 3s5 4 5 9a5 5 0 01-10 0c0-2 1-3 1-3s0 2 2 2c0-3 2-5 2-8z')),
  play: make(p('M7 4l13 8-13 8V4z')),
  code: make(p('M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14')),
  shield: make(p('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z')),
  flag: make(p('M5 22V3l8 2 6-1v11l-6 1-6-1v7')),
  user: make((c, sw) => (
    <>
      <Circle cx={12} cy={8} r={4} stroke={c} strokeWidth={sw} />
      {s('M4 21c0-4 4-6 8-6s8 2 8 6', c, sw)}
    </>
  )),
  users: make((c, sw) => (
    <>
      <Circle cx={9} cy={8} r={3.4} stroke={c} strokeWidth={sw} />
      {s('M2.5 20c0-3.3 3-5 6.5-5s6.5 1.7 6.5 5', c, sw)}
      {s('M17 5.2a3.4 3.4 0 010 6.4M22 20c0-2.6-1.6-4.2-4-4.8', c, sw)}
    </>
  )),
  info: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M12 11v5M12 8h.01', c, sw)}
    </>
  )),
  phone: make(p('M5 4h4l2 5-3 2a11 11 0 005 5l2-3 5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z')),
  mail: make((c, sw) => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2} stroke={c} strokeWidth={sw} />
      {s('M3 7l9 6 9-6', c, sw)}
    </>
  )),
  link: make((c, sw) => (
    <>
      {s('M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1', c, sw)}
      {s('M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1', c, sw)}
    </>
  )),
  edit: make((c, sw) => (
    <>
      {s('M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6', c, sw)}
      {s('M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z', c, sw)}
    </>
  )),
  trend: make((c, sw) => (
    <>
      {s('M3 17l6-6 4 4 8-9', c, sw)}
      {s('M16 6h5v5', c, sw)}
    </>
  )),
  book: make((c, sw) => (
    <>
      {s('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', c, sw)}
      {s('M20 4h-5v17h5z', c, sw)}
    </>
  )),
  briefcase: make((c, sw) => (
    <>
      <Rect x={3} y={7} width={18} height={13} rx={2} stroke={c} strokeWidth={sw} />
      {s('M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18', c, sw)}
    </>
  )),
  trophy: make((c, sw) => (
    <>
      {s('M8 4h8v4a4 4 0 01-8 0V4z', c, sw)}
      {s('M8 5H5v1a3 3 0 003 3M16 5h3v1a3 3 0 01-3 3', c, sw)}
      {s('M10 13h4M9 20h6M11 16h2v4h-2z', c, sw)}
    </>
  )),
  award: make((c, sw) => (
    <>
      <Circle cx={12} cy={9} r={6} stroke={c} strokeWidth={sw} />
      {s('M9 14l-1.5 7L12 18l4.5 3L15 14', c, sw)}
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
  home: make((c, sw) => (
    <>
      {s('M4 11l8-7 8 7', c, sw)}
      {s('M6 10v9a1 1 0 001 1h10a1 1 0 001-1v-9', c, sw)}
    </>
  )),
  docs: make((c, sw) => (
    <>
      {s('M5 3h11l4 4v14H5z', c, sw)}
      {s('M15 3v5h5', c, sw)}
      {s('M9 13h7M9 17h7M9 9h3', c, sw)}
    </>
  )),
  refresh: make((c, sw) => (
    <>
      {s('M4 4v6h6', c, sw)}
      {s('M20 20v-6h-6', c, sw)}
      {s('M5 14a8 8 0 0014 5M19 10A8 8 0 005 5', c, sw)}
    </>
  )),
};
