// Mentoring icons — react-native-svg with exact prototype path data (never emoji).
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
  x: make(p('M6 6l12 12M18 6L6 18')),
  check: make(p('M5 12l4 4 10-10')),
  plus: make(p('M12 5v14M5 12h14')),
  chevronRight: make(p('M9 6l6 6-6 6')),
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronDown: make(p('M6 9l6 6 6-6')),
  arrowRight: make(p('M5 12h14M13 6l6 6-6 6')),
  clock: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M12 7v5l3 2', c, sw)}
    </>
  )),
  calendar: make((c, sw) => (
    <>
      <Rect x={3} y={5} width={18} height={16} rx={2} stroke={c} strokeWidth={sw} />
      {s('M3 9h18M8 3v4M16 3v4', c, sw)}
    </>
  )),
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
  chat: make((c, sw) => (
    <>
      <Path d="M4 5h16v11H9l-4 4V5z" stroke={c} strokeWidth={sw} strokeLinejoin="round" />
      {s('M8 9.5h8M8 12.5h5', c, sw)}
    </>
  )),
  bell: make((c, sw) => (
    <>
      {s('M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z', c, sw)}
      {s('M10 21h4', c, sw)}
    </>
  )),
  flag: make(p('M5 22V3l8 2 6-1v11l-6 1-6-1v7')),
  star: make(p('M12 3l3 6 6 1-4.5 4 1 6L12 17l-5.5 3 1-6L3 10l6-1z')),
  trend: make((c, sw) => (
    <>
      {s('M3 17l6-6 4 4 8-9', c, sw)}
      {s('M16 6h5v5', c, sw)}
    </>
  )),
  shield: make(p('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z')),
  briefcase: make((c, sw) => (
    <>
      <Rect x={3} y={7} width={18} height={13} rx={2} stroke={c} strokeWidth={sw} />
      {s('M8 7V4h8v3', c, sw)}
    </>
  )),
  bulb: make((c, sw) => (
    <>
      {s('M9 21h6M10 18h4', c, sw)}
      {s('M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z', c, sw)}
    </>
  )),
  video: make((c, sw) => (
    <>
      <Rect x={3} y={6} width={13} height={12} rx={2} stroke={c} strokeWidth={sw} />
      {s('M16 10l5-3v10l-5-3z', c, sw)}
    </>
  )),
  pin: make((c, sw) => (
    <>
      {s('M12 21s7-6.4 7-12a7 7 0 10-14 0c0 5.6 7 12 7 12z', c, sw)}
      <Circle cx={12} cy={9} r={2.5} stroke={c} strokeWidth={sw} />
    </>
  )),
  sparkles: make((c, sw) => (
    <>
      {s('M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z', c, sw)}
      {s('M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z', c, sw)}
    </>
  )),
  book: make((c, sw) => (
    <>
      {s('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', c, sw)}
      {s('M20 4h-5v17h5z', c, sw)}
    </>
  )),
  send: make(p('M22 2L11 13M22 2l-7 20-4-9-9-4z')),
  refresh: make(p('M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5')),
  message: make(
    p(
      'M21 11c0 4-4 7-9 7-1.4 0-2.7-.2-3.9-.6L3 19l1.6-3.5C3.6 14 3 12.6 3 11c0-4 4-7 9-7s9 3 9 7z',
    ),
  ),
  fileText: make((c, sw) => (
    <>
      <Path d="M6 3h8l4 4v14H6z" stroke={c} strokeWidth={sw} strokeLinejoin="round" />
      {s('M14 3v5h5', c, sw)}
      {s('M9 13h6M9 17h6', c, sw)}
    </>
  )),
  link: make((c, sw) => (
    <>
      {s('M10 13a5 5 0 007 0l2-2a5 5 0 00-7-7l-1 1', c, sw)}
      {s('M14 11a5 5 0 00-7 0l-2 2a5 5 0 007 7l1-1', c, sw)}
    </>
  )),
  upload: make((c, sw) => (
    <>
      {s('M12 16V4', c, sw)}
      {s('M7 9l5-5 5 5', c, sw)}
      {s('M4 18v2h16v-2', c, sw)}
    </>
  )),
  history: make((c, sw) => (
    <>
      {s('M3 12a9 9 0 1 0 3-6.7L3 8', c, sw)}
      {s('M3 4v4h4', c, sw)}
      {s('M12 8v4l3 2', c, sw)}
    </>
  )),
  calX: make((c, sw) => (
    <>
      <Rect x={3} y={5} width={18} height={16} rx={2} stroke={c} strokeWidth={sw} />
      {s('M3 9h18M8 3v4M16 3v4', c, sw)}
      {s('M10 13l4 4M14 13l-4 4', c, sw)}
    </>
  )),
  heart: make(p('M12 20s-7-4.6-7-9.5A3.9 3.9 0 0112 8a3.9 3.9 0 017 2.5C19 15.4 12 20 12 20z')),
  lock: make((c, sw) => (
    <>
      <Rect x={4} y={10} width={16} height={11} rx={2} stroke={c} strokeWidth={sw} />
      {s('M8 10V7a4 4 0 018 0v3', c, sw)}
    </>
  )),
  search: make((c, sw) => (
    <>
      <Circle cx={11} cy={11} r={7} stroke={c} strokeWidth={sw} />
      {s('M21 21l-5-5', c, sw)}
    </>
  )),
  phone: make(p('M5 4h4l2 5-3 2a12 12 0 005 5l2-3 5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z')),
  list: make(p('M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01')),
};

export type IconName = keyof typeof Icon;
