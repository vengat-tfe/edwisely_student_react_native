/* eslint-disable react/display-name -- icon factory returns small stateless SVG components */
// Line icons for the Feedback module (lucide geometry, stroke 1.6 like the prototype).
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}
export type IconCmp = (p: IconProps) => JSX.Element;

const make =
  (render: (c: string, sw: number) => JSX.Element) =>
  ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {render(color, strokeWidth)}
    </Svg>
  );

const path = (d: string, c: string, sw: number): JSX.Element => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);
const p = (d: string) => (c: string, sw: number) => path(d, c, sw);

export const Icon = {
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronRight: make(p('M9 6l6 6-6 6')),
  check: make(p('M5 12l4 4 10-10')),
  x: make(p('M6 6l12 12M18 6L6 18')),
  shield: make(p('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z')),
  search: make((c, sw) => (
    <>
      <Circle cx={11} cy={11} r={7} stroke={c} strokeWidth={sw} />
      {path('M21 21l-5-5', c, sw)}
    </>
  )),
  refresh: make(p('M4 4v6h6M20 20v-6h-6M5 14a8 8 0 0014 5M19 10A8 8 0 005 5')),
  rotateCcw: make(p('M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8M3 3v5h5')),
  alert: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {path('M12 8v4M12 16h.01', c, sw)}
    </>
  )),
  pencil: make(p('M17 3a2.85 2.85 0 114 4L7.5 20.5 2 22l1.5-5.5z')),
  award: make((c, sw) => (
    <>
      <Circle cx={12} cy={9} r={6} stroke={c} strokeWidth={sw} />
      {path('M9 14l-1.5 7L12 18l4.5 3L15 14', c, sw)}
    </>
  )),
  book: make(p('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4zM20 4h-5v17h5z')),
  mic: make(p('M12 2a3 3 0 00-3 3v7a3 3 0 006 0V5a3 3 0 00-3-3zM19 10v2a7 7 0 01-14 0v-2M12 19v3')),
  chat: make(p('M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z')),
  penLine: make(p('M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4z')),
};
