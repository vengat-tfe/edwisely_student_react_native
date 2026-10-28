// Live Survey icons — react-native-svg with exact prototype path data (1:1 with
// the prototype's Icon map).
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
  check: make('M5 12l4 4 10-10'),
  arrowRight: make('M5 12h14M13 6l6 6-6 6'),
  expand: make('M9 3H3v6', 'M15 21h6v-6', 'M3 3l7 7', 'M21 21l-7-7'),
  shield: make('M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'),
  chat: make('M4 5h16v11H9l-4 4V5z', 'M8 9.5h8M8 12.5h5'),
  docs: make('M5 3h11l4 4v14H5z', 'M15 3v5h5', 'M9 13h7M9 17h7M9 9h3'),
  clock: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M12 7v5l3 2', color, strokeWidth)}
    </Svg>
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
};

export type IconName = keyof typeof Icon;
