// Discussions icons — react-native-svg with the prototype's exact `Icon` path data
// (1:1 with `Student_Mobile_Discussions.html`). NEVER emoji-as-icons (CONVENTIONS).
// Stroke icons default to strokeWidth 1.6, viewBox 0 0 24 24, round caps/joins.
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
  chat: make('M4 5h16v11H9l-4 4V5z', 'M8 9.5h8M8 12.5h5'),
  archive: make('M4 8h16v11H4z', 'M3 4h18v4H3z', 'M10 12h4'),
  book: make('M4 4h7a4 4 0 014 4v13H8a4 4 0 01-4-4V4z', 'M20 4h-5v17h5z'),
  docs: make('M5 3h11l4 4v14H5z', 'M15 3v5h5', 'M9 13h7M9 17h7M9 9h3'),
  reply: make('M9 14L4 9l5-5', 'M4 9h11a5 5 0 0 1 5 5v3'),
  // Thumbtack / pin (Lucide "pin"): the needle + the pin body (outline).
  pin: make(
    'M12 17v5',
    'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z',
  ),
  // Filled pin for the active/pinned state — the body is filled with `color`, the needle
  // stays a stroke so it reads at small sizes.
  pinFilled: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Path
        d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"
        fill={color}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <Path d="M12 17v5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  ),
  arrowRight: make('M5 12h14M13 6l6 6-6 6'),
  arrowDown: make('M12 5v14M6 13l6 6 6-6'),
  sparkles: make(
    'M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z',
    'M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z',
  ),
  search: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={11} cy={11} r={7} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M21 21l-5-5', color, strokeWidth)}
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
  users: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={9} cy={8} r={3.4} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M2.5 20c0-3.3 3-5 6.5-5s6.5 1.7 6.5 5', color, strokeWidth)}
      {stroke('M17 5.2a3.4 3.4 0 010 6.4M22 20c0-2.6-1.6-4.2-4-4.8', color, strokeWidth)}
    </Svg>
  ),
  smile: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01', color, strokeWidth)}
    </Svg>
  ),
  copy: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Rect x={9} y={9} width={13} height={13} rx={2} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1', color, strokeWidth)}
    </Svg>
  ),
  paperclip: make(
    'M21 11.5l-8.5 8.5a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.6 1.6 0 0 1-2.3-2.3l7.8-7.8',
  ),
  pencil: make('M4 20h4L18.5 9.5l-4-4L4 16v4z', 'M13.5 6.5l4 4'),
  trash: make(
    'M4 7h16',
    'M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2',
    'M6 7l1 13h10l1-13',
    'M10 11v6M14 11v6',
  ),
  download: make('M12 3v12', 'M7 11l5 5 5-5', 'M5 21h14'),
  play: make('M8 5v14l11-7z'),
  send: make('M22 2L11 13', 'M22 2l-7 20-4-9-9-4 20-7z'),
  checkCheck: make('M2 12.5l4 4 7-7', 'M11 16.5l1.5 1.5 8-8'),
  image: ({ size = 16, color = '#000', strokeWidth = 1.6, style }: IconProps): JSX.Element => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      <Rect x={3} y={4} width={18} height={16} rx={2.5} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx={8.5} cy={9.5} r={1.6} stroke={color} strokeWidth={strokeWidth} />
      {stroke('M5 18l5-5 3.5 3.5L17 12l4 4', color, strokeWidth)}
    </Svg>
  ),
};

export type IconName = keyof typeof Icon;
