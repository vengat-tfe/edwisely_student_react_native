// SVG icon library matching the prototype's icon path data exactly.
// Uses react-native-svg (already a project dependency via core Skeleton component).
import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

const PATHS: Record<string, string> = {
  back: 'M15 6l-6 6 6 6',
  chevR: 'M9 6l6 6-6 6',
  chevL: 'M15 6l-6 6 6 6',
  chevD: 'M6 9l6 6 6-6',
  check: 'M5 12l4 4 10-10',
  x: 'M6 6l12 12M18 6L6 18',
  play: 'M8 5l12 7-12 7V5z',
  code: 'M9 8l-5 4 5 4M15 8l5 4-5 4',
  doc: 'M6 3h8l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  refresh: 'M4 4v6h6M20 20v-6h-6M5 14a8 8 0 0014 5M19 10A8 8 0 005 5',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  flag: 'M5 21V4h11l-1.5 4L16 12H5',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10c.8.8 1 1.4 1 3h6c0-1.6.2-2.2 1-3a6 6 0 00-4-10z',
  terminal: 'M5 5h14v14H5zM8 9l3 3-3 3M13 15h3',
  arrowR: 'M5 12h14M13 6l6 6-6 6',
  trophy: 'M7 4h10v4a5 5 0 01-10 0zM5 4H3v2a3 3 0 003 3M19 4h2v2a3 3 0 01-3 3M9 17h6v3H9z',
};

interface IconProps {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export const Icon = ({
  name,
  size = 16,
  color = '#161614',
  strokeWidth = 1.7,
}: IconProps): JSX.Element => {
  const sw = strokeWidth;

  if (name === 'clock') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Circle
          cx={12}
          cy={12}
          r={9}
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M12 7v5l3 2"
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  if (name === 'target') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Circle
          cx={12}
          cy={12}
          r={9}
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle
          cx={12}
          cy={12}
          r={5}
          fill="none"
          stroke={color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx={12} cy={12} r={1.4} fill={color} stroke="none" />
      </Svg>
    );
  }

  const d = PATHS[name] ?? '';
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};
