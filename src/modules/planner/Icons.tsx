// Planner icons — react-native-svg with exact prototype path data.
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
  chevronDown: make('M6 9l6 6 6-6'),
  check: make('M5 12l4 4 10-10'),
  plus: make('M12 5v14M5 12h14'),
  x: make('M6 6l12 12M18 6L6 18'),
  edit: make(
    'M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6',
    'M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z',
  ),
  flag: make('M5 22V3l8 2 6-1v11l-6 1-6-1v7'),
  clock: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M12 7v5l3 2', color, strokeWidth)}
    </Svg>
  ),
  // Calendar (prototype: rect + grid line + two tabs) — used for the Date control.
  calendar: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Rect x={3} y={5} width={18} height={16} rx={2} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M3 9h18M8 3v4M16 3v4', color, strokeWidth)}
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
