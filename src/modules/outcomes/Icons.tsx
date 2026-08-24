// Logs & outcomes icons — react-native-svg with exact prototype path data.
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
const s = (d: string, c: string, sw: number): JSX.Element => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);

export const Icon = {
  x: make(p('M6 6l12 12M18 6L6 18')),
  chevronLeft: make(p('M15 6l-6 6 6 6')),
  chevronRight: make(p('M9 6l6 6-6 6')),
  check: make(p('M5 13l4 4L19 7')),
  arrowUp: make(p('M12 19V5M6 11l6-6 6 6')),
  arrowDown: make(p('M12 5v14M6 13l6 6 6-6')),
  minus: make(p('M5 12h14')),
  arrowRight: make(p('M5 12h14M13 6l6 6-6 6')),
  /** Lightning bolt — web's leading glyph on "Open suggested actions". */
  zap: make(p('M13 2L4 14h7l-1 8 9-12h-7z')),
  flag: make(p('M5 22V3l8 2 6-1v11l-6 1-6-1v7')),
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
  clock: make((c, sw) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} strokeWidth={sw} />
      {s('M12 7v5l3 2', c, sw)}
    </>
  )),
  // Open book — the web "Start practice" action.
  book: make((c, sw) => (
    <>
      {s('M12 6.5C10.5 5.3 8.5 5 6 5H3v13h3c2.5 0 4.5.3 6 1.5', c, sw)}
      {s('M12 6.5C13.5 5.3 15.5 5 18 5h3v13h-3c-2.5 0-4.5.3-6 1.5', c, sw)}
      {s('M12 6.5V20', c, sw)}
    </>
  )),
  // Pencil — the web "Notes" action.
  pencil: make((c, sw) => (
    <>
      {s('M4 20h4L18.5 9.5a2.12 2.12 0 00-3-3L5 17v3z', c, sw)}
      {s('M13.5 6.5l3 3', c, sw)}
    </>
  )),
};

export type IconName = keyof typeof Icon;
