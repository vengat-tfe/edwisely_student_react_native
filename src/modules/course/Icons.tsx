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
  home: make((c, sw) => (
    <>
      {s('M4 11l8-7 8 7', c, sw)}
      {s('M6 10v9a1 1 0 001 1h10a1 1 0 001-1v-9', c, sw)}
    </>
  )),
  search: make((c, sw) => (
    <>
      <Circle cx={11} cy={11} r={7} stroke={c} strokeWidth={sw} />
      {s('M21 21l-5-5', c, sw)}
    </>
  )),
  x: make(p('M6 6l12 12M18 6L6 18')),
  check: make(p('M5 12l4 4 10-10')),
  plus: make(p('M12 5v14M5 12h14')),
  bell: make((c, sw) => (
    <>
      {s('M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z', c, sw)}
      {s('M10 21h4', c, sw)}
    </>
  )),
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
  sparkles: make((c, sw) => (
    <>
      {s('M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z', c, sw)}
      {s('M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z', c, sw)}
    </>
  )),
  zap: make(p('M13 2L4 14h7l-1 8 9-12h-7z')),
  flame: make(p('M12 3s5 4 5 9a5 5 0 01-10 0c0-2 1-3 1-3s0 2 2 2c0-3 2-5 2-8z')),
  arrowRight: make(p('M5 12h14M13 6l6 6-6 6')),
  arrowUp: make(p('M12 19V5M6 11l6-6 6 6')),
  arrowDown: make(p('M12 5v14M6 13l6 6 6-6')),
  chevronRight: make(p('M9 6l6 6-6 6')),
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronDown: make(p('M6 9l6 6 6-6')),
  chevronUp: make(p('M6 15l6-6 6 6')),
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
  play: make(p('M7 4l13 8-13 8V4z')),
  // A play triangle in a rounded square — the web Study tab's simulation icon.
  playSquare: make((c, sw) => (
    <>
      <Rect x={3.5} y={3.5} width={17} height={17} rx={3} stroke={c} strokeWidth={sw} />
      {s('M10 8.5l5.5 3.5-5.5 3.5z', c, sw)}
    </>
  )),
  // Notebook with a pen — web "Notes" (speaker notes) button.
  notebookPen: make((c, sw) => (
    <>
      {s('M13.4 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2v-7.4', c, sw)}
      {s('M2 6h4M2 10h4M2 14h4M2 18h4', c, sw)}
      {s(
        'M21.378 5.626a1 1 0 10-3.004-3.004l-5.01 5.012a2 2 0 00-.506.854l-.837 2.87a.5.5 0 00.62.62l2.87-.837a2 2 0 00.854-.506z',
        c,
        sw,
      )}
    </>
  )),
  // Two arrows out to opposite corners — web "Fullscreen".
  maximize: make(p('M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7')),
  trend: make((c, sw) => (
    <>
      {s('M3 17l6-6 4 4 8-9', c, sw)}
      {s('M16 6h5v5', c, sw)}
    </>
  )),
  trophy: make((c, sw) => (
    <>
      {s('M8 4h8v4a4 4 0 01-8 0V4z', c, sw)}
      {s('M8 5H5v1a3 3 0 003 3M16 5h3v1a3 3 0 01-3 3', c, sw)}
      {s('M10 13h4M9 20h6M11 16h2v4h-2z', c, sw)}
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
      {s('M4 4v6h6', c, sw)}
      {s('M20 20v-6h-6', c, sw)}
      {s('M5 14a8 8 0 0014 5M19 10A8 8 0 005 5', c, sw)}
    </>
  )),
  docs: make((c, sw) => (
    <>
      {s('M5 3h11l4 4v14H5z', c, sw)}
      {s('M15 3v5h5', c, sw)}
      {s('M9 13h7M9 17h7M9 9h3', c, sw)}
    </>
  )),
  bulb: make((c, sw) => (
    <>
      {s('M9 21h6M10 18h4', c, sw)}
      {s('M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z', c, sw)}
    </>
  )),
  info: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M12 11v5M12 8h.01', c, sw)}
    </>
  )),
  book: make((c, sw) => (
    <>
      {s('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', c, sw)}
      {s('M20 4h-5v17h5z', c, sw)}
    </>
  )),
  edit: make((c, sw) => (
    <>
      {s('M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6', c, sw)}
      {s('M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z', c, sw)}
    </>
  )),
  layers: make((c, sw) => (
    <>
      {s('M12 2L2 7l10 5 10-5-10-5z', c, sw)}
      {s('M2 17l10 5 10-5M2 12l10 5 10-5', c, sw)}
    </>
  )),
  code: make(p('M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14')),
  flag: make(p('M5 22V3l8 2 6-1v11l-6 1-6-1v7')),
  video: make((c, sw) => (
    <>
      <Rect x={2} y={6} width={14} height={12} rx={2} stroke={c} strokeWidth={sw} />
      {s('M22 8l-6 4 6 4z', c, sw)}
    </>
  )),
  download: make((c, sw) => (
    <>
      {s('M12 3v12M7 10l5 5 5-5', c, sw)}
      {s('M4 21h16', c, sw)}
    </>
  )),
  expand: make(p('M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5')),
  grad: make((c, sw) => (
    <>
      {s('M22 9L12 5 2 9l10 4 10-4z', c, sw)}
      {s('M6 11v5c0 1 3 3 6 3s6-2 6-3v-5', c, sw)}
    </>
  )),
  // ── Self-learning (prototype SLI) ──
  lock: make((c, sw) => (
    <>
      <Rect x={5} y={11} width={14} height={10} rx={2} stroke={c} strokeWidth={sw} />
      {s('M8 11V8a4 4 0 018 0v3', c, sw)}
    </>
  )),
  alert: make((c, sw) => (
    <>
      {s('M12 3.5l9.5 17h-19z', c, sw)}
      {s('M12 10v4.5M12 17.5v.01', c, sw)}
    </>
  )),
  route: make((c, sw) => (
    <>
      <Circle cx={6} cy={19} r={2.5} stroke={c} strokeWidth={sw} />
      <Circle cx={18} cy={5} r={2.5} stroke={c} strokeWidth={sw} />
      {s('M8.5 19H16a3.5 3.5 0 000-7H8a3.5 3.5 0 010-7h7.5', c, sw)}
    </>
  )),
  forward: make(p('M5 5l7 7-7 7M13 5l7 7-7 7')),
  help: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M9.6 9.3a2.5 2.5 0 014.8.9c0 1.7-2.4 2.2-2.4 3.8M12 17.3v.01', c, sw)}
    </>
  )),
};
