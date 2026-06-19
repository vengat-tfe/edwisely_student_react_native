// Assessments icons — react-native-svg with exact prototype path data.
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
  zap: make('M13 2L4 14h7l-1 8 9-12h-7z'),
  arrowRight: make('M5 12h14M13 6l6 6-6 6'),
  chevronLeft: make('M15 6l-6 6 6 6'),
  chevronRight: make('M9 6l6 6-6 6'),
  chevronDown: make('M6 9l6 6 6-6'),
  bulb: make(
    'M9 18h6M10 21h4',
    'M12 3a6 6 0 00-4 10c.8.8 1 1.4 1 3h6c0-1.6.2-2.2 1-3a6 6 0 00-4-10z',
  ),
  play: make('M7 4l13 8-13 8V4z'),
  check: make('M5 12l4 4 10-10'),
  x: make('M6 6l12 12M18 6L6 18'),
  flag: make('M5 22V3l8 2 6-1v11l-6 1-6-1v7'),
  shield: make('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'),
  bell: make('M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z', 'M10 21h4'),
  docs: make('M5 3h11l4 4v14H5z', 'M15 3v5h5', 'M9 13h7M9 17h7M9 9h3'),
  target: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={12} cy={12} r={5} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={12} cy={12} r={1.4} fill={color} />
    </Svg>
  ),
  clock: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M12 7v5l3 2', color, strokeWidth)}
    </Svg>
  ),
  info: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M12 11v5M12 8h.01', color, strokeWidth)}
    </Svg>
  ),
  grid: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Rect x={3} y={3} width={7} height={7} rx={1.5} stroke={color} strokeWidth={strokeWidth} />
      <Rect x={14} y={3} width={7} height={7} rx={1.5} stroke={color} strokeWidth={strokeWidth} />
      <Rect x={3} y={14} width={7} height={7} rx={1.5} stroke={color} strokeWidth={strokeWidth} />
      <Rect x={14} y={14} width={7} height={7} rx={1.5} stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  ),
};

export type IconName = keyof typeof Icon;
