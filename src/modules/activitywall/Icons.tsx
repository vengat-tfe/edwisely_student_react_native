// Activity Wall icons — react-native-svg with exact prototype path data (1:1 with
// the prototype's Icon map). Stroke icons default to strokeWidth 1.6.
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
  chevronDown: make('M6 9l6 6 6-6'),
  check: make('M5 12l4 4 10-10'),
  plus: make('M12 5v14M5 12h14'),
  x: make('M6 6l12 12M18 6L6 18'),
  flag: make('M5 22V3l8 2 6-1v11l-6 1-6-1v7'),
  play: make('M7 4l13 8-13 8V4z'),
  zap: make('M13 2L4 14h7l-1 8 9-12h-7z'),
  code: make('M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14'),
  edit: make(
    'M11 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-6',
    'M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z',
  ),
  layers: make('M12 2L2 7l10 5 10-5-10-5z', 'M2 17l10 5 10-5M2 12l10 5 10-5'),
  chat: make('M4 5h16v11H9l-4 4V5z', 'M8 9.5h8M8 12.5h5'),
  book: make('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', 'M20 4h-5v17h5z'),
  bulb: make(
    'M9 21h6M10 18h4',
    'M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z',
  ),
  docs: make('M5 3h11l4 4v14H5z', 'M15 3v5h5', 'M9 13h7M9 17h7M9 9h3'),
  refresh: make('M4 4v6h6', 'M20 20v-6h-6', 'M5 14a8 8 0 0014 5M19 10A8 8 0 005 5'),
  search: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={11} cy={11} r={7} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M21 21l-5-5', color, strokeWidth)}
    </Svg>
  ),
  calendar: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Rect x={3} y={5} width={18} height={16} rx={2} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M3 9h18M8 3v4M16 3v4', color, strokeWidth)}
    </Svg>
  ),
  clock: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M12 7v5l3 2', color, strokeWidth)}
    </Svg>
  ),
  user: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={8} r={4} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M4 21c0-4 4-6 8-6s8 2 8 6', color, strokeWidth)}
    </Svg>
  ),
  target: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={12} cy={12} r={5} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={12} cy={12} r={1.4} fill={color} />
    </Svg>
  ),
  video: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Rect x={2} y={6} width={14} height={12} rx={2} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M22 8l-6 4 6 4z', color, strokeWidth)}
    </Svg>
  ),
  help: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M9.5 9a2.5 2.5 0 014 2c0 1.5-2 2-2 3.2', color, strokeWidth)}
      <Circle cx={12} cy={17} r={0.6} fill={color} />
    </Svg>
  ),
};

export type IconName = keyof typeof Icon;
