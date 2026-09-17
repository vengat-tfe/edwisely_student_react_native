// Weekly Timetable icons — react-native-svg with exact prototype path data.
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
  (...ds: string[]) =>
  ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {ds.map((d, i) => (
        <Path
          key={i}
          d={d}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );

const stroke = (d: string, c: string, sw: number): JSX.Element => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);

export const Icon = {
  chevronLeft: make('M15 6l-6 6 6 6'),
  chevronRight: make('M9 6l6 6-6 6'),
  home: make('M4 11l8-7 8 7', 'M6 10v9a1 1 0 001 1h10a1 1 0 001-1v-9'),
  clock: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M12 7v5l3 2', color, strokeWidth)}
    </Svg>
  ),
  calendar: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Rect x={3} y={5} width={18} height={16} rx={2} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M3 9h18M8 3v4M16 3v4', color, strokeWidth)}
    </Svg>
  ),
  x: make('M6 6l12 12M18 6L6 18'),
  check: make('M5 12l4 4 10-10'),
  paperclip: make(
    'M21 11.5l-8.5 8.5a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.6 1.6 0 0 1-2.3-2.3l7.8-7.8',
  ),
  book: make('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', 'M20 4h-5v17h5z'),
  tag: make('M4 4h7l9 9-7 7-9-9V4z', 'M8.5 8.5h.01'),
  building: make('M4 21V4h11v17', 'M15 9h5v12', 'M8 8h3M8 12h3M8 16h3', 'M3 21h18'),
  doc: make('M6 2h8l4 4v16H6z', 'M14 2v4h4'),
  download: make('M12 3v11', 'M8 11l4 4 4-4', 'M5 20h14'),
  user: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={8} r={4} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M5 21a7 7 0 0 1 14 0', color, strokeWidth)}
    </Svg>
  ),
  users: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={9} cy={8} r={3.4} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M2.5 20a6.5 6.5 0 0 1 13 0', color, strokeWidth)}
      {stroke('M17 5.2a3.4 3.4 0 0 1 0 6.4M22 20a6.5 6.5 0 0 0-4-6', color, strokeWidth)}
    </Svg>
  ),
};

export type IconName = keyof typeof Icon;
