// Dashboard icons — react-native-svg with exact prototype path data.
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
  (d: string) =>
  ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Path
        d={d}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );

const stroke = (d: string, c: string, sw: number): JSX.Element => (
  <Path d={d} stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
);

export const Icon = {
  target: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={12} cy={12} r={5} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={12} cy={12} r={1.4} fill={color} />
    </Svg>
  ),
  flame: make('M12 3s5 4 5 9a5 5 0 01-10 0c0-2 1-3 1-3s0 2 2 2c0-3 2-5 2-8z'),
  zap: make('M13 2L4 14h7l-1 8 9-12h-7z'),
  code: make('M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14'),
  logOut: make('M16 17l5-5-5-5M21 12H9M9 4H6a2 2 0 00-2 2v12a2 2 0 002 2h3'),
  chevronRight: make('M9 6l6 6-6 6'),
  arrowRight: make('M5 12h14M13 6l6 6-6 6'),
  layers: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {stroke('M12 2L2 7l10 5 10-5-10-5z', color, strokeWidth)}
      {stroke('M2 17l10 5 10-5M2 12l10 5 10-5', color, strokeWidth)}
    </Svg>
  ),
  sparkles: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {stroke('M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z', color, strokeWidth)}
      {stroke('M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z', color, strokeWidth)}
    </Svg>
  ),
  users: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={9} cy={8} r={3.4} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M2.5 20c0-3.3 3-5 6.5-5s6.5 1.7 6.5 5', color, strokeWidth)}
      {stroke('M17 5.2a3.4 3.4 0 010 6.4M22 20c0-2.6-1.6-4.2-4-4.8', color, strokeWidth)}
    </Svg>
  ),
  docs: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {stroke('M5 3h11l4 4v14H5z', color, strokeWidth)}
      {stroke('M15 3v5h5', color, strokeWidth)}
      {stroke('M9 13h7M9 17h7M9 9h3', color, strokeWidth)}
    </Svg>
  ),
  user: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={8} r={4} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M4 21c0-4 4-6 8-6s8 2 8 6', color, strokeWidth)}
    </Svg>
  ),
  trend: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {stroke('M3 17l6-6 4 4 8-9', color, strokeWidth)}
      {stroke('M16 6h5v5', color, strokeWidth)}
    </Svg>
  ),
  list: make('M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01'),
  bell: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {stroke('M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z', color, strokeWidth)}
      {stroke('M10 21h4', color, strokeWidth)}
    </Svg>
  ),
  calendar: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Rect x={3} y={5} width={18} height={16} rx={2} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M3 9h18M8 3v4M16 3v4', color, strokeWidth)}
    </Svg>
  ),
  book: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {stroke('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', color, strokeWidth)}
      {stroke('M20 4h-5v17h5z', color, strokeWidth)}
    </Svg>
  ),
  chat: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {stroke('M4 5h16v11H9l-4 4V5z', color, strokeWidth)}
      {stroke('M8 9.5h8M8 12.5h5', color, strokeWidth)}
    </Svg>
  ),
};
