/* eslint-disable react/display-name -- icon factory returns small stateless SVG components */
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

// Icons transcribed 1:1 from the prototype's `I` path map (stroke-width 1.7, round caps).
export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}

const make =
  (render: (c: string, sw: number) => JSX.Element) =>
  ({ size = 16, color = '#000', strokeWidth = 1.7, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {render(color, strokeWidth)}
    </Svg>
  );

const s = (d: string, c: string, sw: number): JSX.Element => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);
const p = (d: string) => (c: string, sw: number) => s(d, c, sw);

export const Icon = {
  back: make(p('M15 6l-6 6 6 6')),
  chevR: make(p('M9 6l6 6-6 6')),
  chevL: make(p('M15 6l-6 6 6 6')),
  chevD: make(p('M6 9l6 6 6-6')),
  check: make(p('M5 12l4 4 10-10')),
  x: make(p('M6 6l12 12M18 6L6 18')),
  clock: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M12 7v5l3 2', c, sw)}
    </>
  )),
  docs: make((c, sw) => (
    <>
      {s('M5 3h11l4 4v14H5z', c, sw)}
      {s('M15 3v5h5', c, sw)}
      {s('M9 13h7M9 17h7M9 9h3', c, sw)}
    </>
  )),
  target: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={5} stroke={c} strokeWidth={sw} />
      <Circle cx={12} cy={12} r={1.4} fill={c} />
    </>
  )),
  edit: make((c, sw) => (
    <>
      {s('M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6', c, sw)}
      {s('M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z', c, sw)}
    </>
  )),
  upload: make((c, sw) => (
    <>
      {s('M12 16V4M7 9l5-5 5 5', c, sw)}
      {s('M5 20h14', c, sw)}
    </>
  )),
  camera: make((c, sw) => (
    <>
      {s('M4 7h3l2-2h6l2 2h3v13H4z', c, sw)}
      <Circle cx={12} cy={13} r={4} stroke={c} strokeWidth={sw} />
    </>
  )),
  file: make((c, sw) => (
    <>
      {s('M6 3h8l4 4v14H6z', c, sw)}
      {s('M14 3v5h5', c, sw)}
    </>
  )),
  ext: make((c, sw) => (
    <>
      {s('M14 4h6v6', c, sw)}
      {s('M10 14L20 4', c, sw)}
      {s('M18 13v6a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h6', c, sw)}
    </>
  )),
  chat: make(p('M4 5h16v11H9l-4 4V5z')),
  arrowR: make(p('M5 12h14M13 6l6 6-6 6')),
  upRight: make((c, sw) => (
    <>
      {s('M7 17L17 7', c, sw)}
      {s('M9 7h8v8', c, sw)}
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
  info: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M12 11v5M12 8h.01', c, sw)}
    </>
  )),
  refresh: make((c, sw) => (
    <>
      {s('M4 4v6h6', c, sw)}
      {s('M20 20v-6h-6', c, sw)}
      {s('M5 14a8 8 0 0014 5M19 10A8 8 0 005 5', c, sw)}
    </>
  )),
  award: make((c, sw) => (
    <>
      <Circle cx={12} cy={9} r={6} stroke={c} strokeWidth={sw} />
      {s('M9 14l-1.5 7L12 18l4.5 3L15 14', c, sw)}
    </>
  )),
  lock: make((c, sw) => (
    <>
      <Rect x={5} y={11} width={14} height={9} rx={2} stroke={c} strokeWidth={sw} />
      {s('M8 11V8a4 4 0 018 0v3', c, sw)}
    </>
  )),
  save: make((c, sw) => (
    <>
      {s('M5 3h11l3 3v15H5z', c, sw)}
      {s('M8 3v5h7M8 14h8v7H8z', c, sw)}
    </>
  )),
  zap: make(p('M13 2L4 14h7l-1 8 9-12h-7z')),
};
