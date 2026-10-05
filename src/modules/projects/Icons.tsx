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
  x: make(p('M6 6l12 12M18 6L6 18')),
  check: make(p('M5 12l4 4 10-10')),
  plus: make(p('M12 5v14M5 12h14')),
  arrowRight: make(p('M5 12h14M13 6l6 6-6 6')),
  arrowUp: make(p('M12 19V5M6 11l6-6 6 6')),
  arrowDown: make(p('M12 5v14M6 13l6 6 6-6')),
  flag: make(p('M5 22V3l8 2 6-1v11l-6 1-6-1v7')),
  alert: make(p('M12 3.5L2.5 20h19L12 3.5zM12 10v4.5M12 17.2v.1')),
  edit: make(
    p(
      'M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z',
    ),
  ),
  layers: make((c, sw) => (
    <>
      {s('M12 2L2 7l10 5 10-5-10-5z', c, sw)}
      {s('M2 17l10 5 10-5M2 12l10 5 10-5', c, sw)}
    </>
  )),
  docs: make((c, sw) => (
    <>
      {s('M5 3h11l4 4v14H5z', c, sw)}
      {s('M15 3v5h5', c, sw)}
      {s('M9 13h7M9 17h7M9 9h3', c, sw)}
    </>
  )),
  mail: make((c, sw) => (
    <>
      <Rect x={3} y={5} width={18} height={14} rx={2} stroke={c} strokeWidth={sw} />
      {s('M3 7l9 6 9-6', c, sw)}
    </>
  )),
  search: make((c, sw) => (
    <>
      <Circle cx={11} cy={11} r={7} stroke={c} strokeWidth={sw} />
      {s('M21 21l-5-5', c, sw)}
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
  user: make((c, sw) => (
    <>
      <Circle cx={12} cy={8} r={4} stroke={c} strokeWidth={sw} />
      {s('M4 21c0-4 4-6 8-6s8 2 8 6', c, sw)}
    </>
  )),
  // "Invite more" on the group card (web uses lucide user-plus).
  userPlus: make((c, sw) => (
    <>
      <Circle cx={9} cy={8} r={3.6} stroke={c} strokeWidth={sw} />
      {s('M2.5 20c0-3.4 2.9-5.5 6.5-5.5s6.5 2.1 6.5 5.5', c, sw)}
      {s('M19 8v6M16 11h6', c, sw)}
    </>
  )),
  users: make((c, sw) => (
    <>
      <Circle cx={9} cy={8} r={3.4} stroke={c} strokeWidth={sw} />
      {s('M2.5 20c0-3.3 3-5 6.5-5s6.5 1.7 6.5 5', c, sw)}
      {s('M17 5.2a3.4 3.4 0 010 6.4M22 20c0-2.6-1.6-4.2-4-4.8', c, sw)}
    </>
  )),
  eye: make((c, sw) => (
    <>
      {s('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z', c, sw)}
      <Circle cx={12} cy={12} r={3} stroke={c} strokeWidth={sw} />
    </>
  )),
  shield: make(p('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z')),
};
