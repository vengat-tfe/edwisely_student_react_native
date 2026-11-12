// Playground icons — react-native-svg with the prototype's exact path data.
//
// The prototype's `Icon` factory draws at 24×24, `fill="none"`, stroke = currentColor,
// strokeWidth 1.6, round caps and joins; these reproduce that exactly. (The LANGUAGE marks are
// emoji in the design — see constants.ts — everything drawn is here.)
/* eslint-disable react/display-name -- icon factory returns small stateless SVG components */
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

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

/** One stroked path. */
const s = (d: string, c: string, sw: number): JSX.Element => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);
const p = (d: string) => (c: string, sw: number) => s(d, c, sw);

const rect = (
  x: number,
  y: number,
  w: number,
  h: number,
  rx: number,
  c: string,
  sw: number,
): JSX.Element => (
  <Rect x={x} y={y} width={w} height={h} rx={rx} stroke={c} strokeWidth={sw} fill="none" />
);

const circle = (cx: number, cy: number, r: number, c: string, sw: number): JSX.Element => (
  <Circle cx={cx} cy={cy} r={r} stroke={c} strokeWidth={sw} fill="none" />
);

export const Icon = {
  // ── navigation / chrome ──
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronRight: make(p('M9 6l6 6-6 6')),
  chevronDown: make(p('M6 9l6 6 6-6')),
  x: make(p('M6 6l12 12M18 6L6 18')),
  check: make(p('M5 12l4 4 10-10')),
  plus: make(p('M12 5v14M5 12h14')),
  search: make((c, sw) => (
    <>
      {circle(11, 11, 7, c, sw)}
      {s('M21 21l-5-5', c, sw)}
    </>
  )),
  info: make((c, sw) => (
    <>
      {circle(12, 12, 9, c, sw)}
      {s('M12 11v5M12 8h.01', c, sw)}
    </>
  )),

  // ── the playground's own set (prototype adds these lazily) ──
  terminal: make((c, sw) => (
    <>
      {rect(3, 4, 18, 16, 2, c, sw)}
      {s('M7 9l3 3-3 3M13 15h4', c, sw)}
    </>
  )),
  notebook: make((c, sw) => (
    <>
      {rect(5, 3, 14, 18, 2, c, sw)}
      {s('M9 3v18M12 8h4M12 12h4', c, sw)}
    </>
  )),
  upload: make((c, sw) => (
    <>
      {s('M12 15V4M7 9l5-5 5 5', c, sw)}
      {s('M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4', c, sw)}
    </>
  )),
  file: make((c, sw) => (
    <>
      {s('M6 3h8l4 4v14H6z', c, sw)}
      {s('M14 3v4h4', c, sw)}
    </>
  )),
  save: make((c, sw) => (
    <>
      {s('M5 3h11l3 3v15H5z', c, sw)}
      {s('M8 3v5h7V3M8 21v-7h8v7', c, sw)}
    </>
  )),
  history: make((c, sw) => (
    <>
      {s('M3.5 12a8.5 8.5 0 102.6-6.1L3.5 8.5', c, sw)}
      {s('M3.5 3.5v5h5M12 7.5V12l3 2', c, sw)}
    </>
  )),
  alert: make((c, sw) => (
    <>
      {s('M12 3.5l9 16H3z', c, sw)}
      {s('M12 10v4M12 17h.01', c, sw)}
    </>
  )),
  playAll: make((c, sw) => (
    <>
      {s('M4 5l7 7-7 7z', c, sw)}
      {s('M12 5l7 7-7 7z', c, sw)}
    </>
  )),
  trash: make(p('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13')),
  database: make((c, sw) => (
    <>
      <Ellipse cx={12} cy={5.5} rx={7} ry={2.5} stroke={c} strokeWidth={sw} fill="none" />
      {s(
        'M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5',
        c,
        sw,
      )}
    </>
  )),
  arrowUpSm: make(p('M12 18V6M7 11l5-5 5 5')),
  stop: make((c, sw) => rect(6, 6, 12, 12, 2, c, sw)),
  medal: make((c, sw) => (
    <>
      {circle(12, 14, 6, c, sw)}
      {s('M8.5 9.5L6 3h4l2 4 2-4h4l-2.5 6.5', c, sw)}
    </>
  )),

  // ── shared glyphs ──
  play: make(p('M7 4l13 8-13 8V4z')),
  refresh: make((c, sw) => (
    <>
      {s('M4 4v6h6', c, sw)}
      {s('M20 20v-6h-6', c, sw)}
      {s('M5 14a8 8 0 0014 5M19 10A8 8 0 005 5', c, sw)}
    </>
  )),
  code: make(p('M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14')),
  edit: make((c, sw) => (
    <>
      {s('M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6', c, sw)}
      {s('M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z', c, sw)}
    </>
  )),
  bulb: make((c, sw) => (
    <>
      {s('M9 21h6M10 18h4', c, sw)}
      {s('M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z', c, sw)}
    </>
  )),
  clock: make((c, sw) => (
    <>
      {circle(12, 12, 9, c, sw)}
      {s('M12 7v5l3 2', c, sw)}
    </>
  )),
  grid: make((c, sw) => (
    <>
      {rect(3, 3, 7, 7, 1.5, c, sw)}
      {rect(14, 3, 7, 7, 1.5, c, sw)}
      {rect(3, 14, 7, 7, 1.5, c, sw)}
      {rect(14, 14, 7, 7, 1.5, c, sw)}
    </>
  )),
  layers: make((c, sw) => (
    <>
      {s('M12 2L2 7l10 5 10-5-10-5z', c, sw)}
      {s('M2 17l10 5 10-5M2 12l10 5 10-5', c, sw)}
    </>
  )),
  target: make((c, sw) => (
    <>
      {circle(12, 12, 9, c, sw)}
      {circle(12, 12, 5, c, sw)}
      <Circle cx={12} cy={12} r={1.4} fill={c} />
    </>
  )),
} as const;

export type IconName = keyof typeof Icon;
export type IconComponent = (typeof Icon)[IconName];
