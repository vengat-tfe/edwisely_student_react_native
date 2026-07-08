// Help Center icons — react-native-svg with exact prototype path data (never emoji).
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
  // ── navigation / actions ──────────────────────────────────────────
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronRight: make(p('M9 6l6 6-6 6')),
  chevronDown: make(p('M6 9l6 6 6-6')),
  arrowRight: make(p('M5 12h14M13 6l6 6-6 6')),
  plus: make(p('M12 5v14M5 12h14')),
  x: make(p('M6 6l12 12M18 6l-12 12')),
  check: make(p('M20 6L9 17l-5-5')),
  search: make((c, sw) => (
    <>
      <Circle cx={11} cy={11} r={7} stroke={c} strokeWidth={sw} />
      {s('M21 21l-5-5', c, sw)}
    </>
  )),
  chat: make((c, sw) => (
    <>
      {s('M4 5h16v11H9l-4 4V5z', c, sw)}
      {s('M8 9.5h8M8 12.5h5', c, sw)}
    </>
  )),
  bell: make((c, sw) => (
    <>
      {s('M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z', c, sw)}
      {s('M10 21h4', c, sw)}
    </>
  )),
  phone: make(p('M5 4h4l2 5-3 2a11 11 0 005 5l2-3 5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z')),
  info: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M12 11v5M12 8h.01', c, sw)}
    </>
  )),
  // ── feature-guide category icons ──────────────────────────────────
  home: make((c, sw) => (
    <>
      {s('M4 11l8-7 8 7', c, sw)}
      {s('M6 10v9a1 1 0 001 1h10a1 1 0 001-1v-9', c, sw)}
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
  bulb: make((c, sw) => (
    <>
      {s('M9 21h6M10 18h4', c, sw)}
      {s('M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z', c, sw)}
    </>
  )),
  target: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={5} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={1.4} fill={c} />
    </>
  )),
  code: make(p('M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14')),
  flame: make(p('M12 3s5 4 5 9a5 5 0 01-10 0c0-2 1-3 1-3s0 2 2 2c0-3 2-5 2-8z')),
  docs: make((c, sw) => (
    <>
      {s('M5 3h11l4 4v14H5z', c, sw)}
      {s('M15 3v5h5', c, sw)}
      {s('M9 13h7M9 17h7M9 9h3', c, sw)}
    </>
  )),
  user: make((c, sw) => (
    <>
      <Circle cx={12} cy={8} r={4} stroke={c} strokeWidth={sw} />
      {s('M4 21c0-4 4-6 8-6s8 2 8 6', c, sw)}
    </>
  )),
  trend: make((c, sw) => (
    <>
      {s('M3 17l6-6 4 4 8-9', c, sw)}
      {s('M16 6h5v5', c, sw)}
    </>
  )),
  users: make((c, sw) => (
    <>
      <Circle cx={9} cy={8} r={3.4} stroke={c} strokeWidth={sw} />
      {s('M2.5 20c0-3.3 3-5 6.5-5s6.5 1.7 6.5 5', c, sw)}
      {s('M17 5.2a3.4 3.4 0 010 6.4M22 20c0-2.6-1.6-4.2-4-4.8', c, sw)}
    </>
  )),
  calendarCheck: make((c, sw) => (
    <>
      <Rect x={3} y={5} width={18} height={16} rx={2} stroke={c} strokeWidth={sw} />
      {s('M3 9h18M8 3v4M16 3v4M9 15l2 2 4-4', c, sw)}
    </>
  )),
  zap: make(p('M13 2L4 14h7l-1 8 9-12h-7z')),
  shield: make(p('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z')),
  layers: make((c, sw) => (
    <>
      {s('M12 2L2 7l10 5 10-5-10-5z', c, sw)}
      {s('M2 17l10 5 10-5M2 12l10 5 10-5', c, sw)}
    </>
  )),
  calendar: make((c, sw) => (
    <>
      <Rect x={3} y={5} width={18} height={16} rx={2} stroke={c} strokeWidth={sw} />
      {s('M3 9h18M8 3v4M16 3v4', c, sw)}
    </>
  )),
  play: make(p('M7 4l13 8-13 8V4z')),
  edit: make((c, sw) => (
    <>
      {s('M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6', c, sw)}
      {s('M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z', c, sw)}
    </>
  )),
  chart: make((c, sw) => (
    <>
      {s('M4 3v18h18', c, sw)}
      {s('M8 16v-4M13 16V8M18 16v-6', c, sw)}
    </>
  )),
  folder: make(p('M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z')),
  trendDown: make((c, sw) => (
    <>
      {s('M3 7l6 6 4-4 8 9', c, sw)}
      {s('M16 18h5v-5', c, sw)}
    </>
  )),
  briefcase: make((c, sw) => (
    <>
      <Rect x={3} y={7} width={18} height={13} rx={2} stroke={c} strokeWidth={sw} />
      {s('M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M3 13h18', c, sw)}
    </>
  )),
  clipboard: make((c, sw) => (
    <>
      <Rect x={5} y={4} width={14} height={17} rx={2} stroke={c} strokeWidth={sw} />
      {s('M9 4a1 1 0 011-1h4a1 1 0 011 1v2H9z', c, sw)}
      {s('M9 12h6M9 16h6', c, sw)}
    </>
  )),
};

export type IconName = keyof typeof Icon;
