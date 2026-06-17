// Around You icons — react-native-svg with exact prototype path data (1:1 with the
// prototype's Icon map).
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
  x: make('M6 6l12 12M18 6L6 18'),
  zap: make('M13 2L4 14h7l-1 8 9-12h-7z'),
  flame: make('M12 3s5 4 5 9a5 5 0 01-10 0c0-2 1-3 1-3s0 2 2 2c0-3 2-5 2-8z'),
  code: make('M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14'),
  book: make('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', 'M20 4h-5v17h5z'),
  trophy: make(
    'M8 4h8v4a4 4 0 01-8 0V4z',
    'M8 5H5v1a3 3 0 003 3M16 5h3v1a3 3 0 01-3 3',
    'M10 13h4M9 20h6M11 16h2v4h-2z',
  ),
  search: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={11} cy={11} r={7} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M21 21l-5-5', color, strokeWidth)}
    </Svg>
  ),
  users: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={9} cy={8} r={3.4} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M2.5 20c0-3.3 3-5 6.5-5s6.5 1.7 6.5 5', color, strokeWidth)}
      {stroke('M17 5.2a3.4 3.4 0 010 6.4M22 20c0-2.6-1.6-4.2-4-4.8', color, strokeWidth)}
    </Svg>
  ),
  target: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={12} cy={12} r={5} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={12} cy={12} r={1.4} fill={color} />
    </Svg>
  ),
};

export type IconName = keyof typeof Icon;
