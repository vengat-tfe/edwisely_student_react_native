// Icon set — react-native-svg, transcribing the prototype's exact `<svg>` paths
// (the `I` map + `ic()` helper). 24×24 viewBox, stroke = currentColor, round caps/
// joins, default stroke-width 1.7 (per `svg.ic`). NEVER emoji stand-ins.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { C } from '../theme';

type Shape =
  | { t: 'path'; d: string; fill?: boolean }
  | { t: 'circle'; cx: number; cy: number; r: number; fill?: boolean }
  | { t: 'rect'; x: number; y: number; w: number; h: number; rx?: number };

export type IconName =
  | 'back'
  | 'chevR'
  | 'chevL'
  | 'check'
  | 'x'
  | 'play'
  | 'clock'
  | 'video'
  | 'mic'
  | 'camera'
  | 'shield'
  | 'refresh'
  | 'arrowR'
  | 'arrowUp'
  | 'sparkles'
  | 'chat'
  | 'upRight'
  | 'list'
  | 'info'
  | 'target'
  | 'user'
  | 'bell'
  | 'zap'
  | 'expand'
  | 'minimize'
  | 'redo'
  | 'docs';

const ICONS: Record<IconName, Shape[]> = {
  back: [{ t: 'path', d: 'M15 6l-6 6 6 6' }],
  chevR: [{ t: 'path', d: 'M9 6l6 6-6 6' }],
  chevL: [{ t: 'path', d: 'M15 6l-6 6 6 6' }],
  check: [{ t: 'path', d: 'M5 12l4 4 10-10' }],
  x: [{ t: 'path', d: 'M6 6l12 12M18 6L6 18' }],
  play: [{ t: 'path', d: 'M8 5l12 7-12 7V5z' }],
  clock: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'path', d: 'M12 7v5l3 2' },
  ],
  video: [
    { t: 'rect', x: 3, y: 6, w: 13, h: 12, rx: 2 },
    { t: 'path', d: 'M16 10l5-3v10l-5-3z' },
  ],
  mic: [
    { t: 'rect', x: 9, y: 3, w: 6, h: 11, rx: 3 },
    { t: 'path', d: 'M5 11a7 7 0 0014 0M12 18v3' },
  ],
  camera: [
    { t: 'circle', cx: 12, cy: 13, r: 4 },
    { t: 'path', d: 'M4 7h3l2-3h6l2 3h3v12H4z' },
  ],
  shield: [{ t: 'path', d: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z' }],
  refresh: [
    { t: 'path', d: 'M4 4v6h6' },
    { t: 'path', d: 'M20 20v-6h-6' },
    { t: 'path', d: 'M5 14a8 8 0 0014 5M19 10A8 8 0 005 5' },
  ],
  arrowR: [{ t: 'path', d: 'M5 12h14M13 6l6 6-6 6' }],
  arrowUp: [{ t: 'path', d: 'M12 19V5M6 11l6-6 6 6' }],
  sparkles: [
    { t: 'path', d: 'M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z' },
    { t: 'path', d: 'M19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8z' },
  ],
  chat: [{ t: 'path', d: 'M4 5h16v11H9l-4 4V5z' }],
  upRight: [{ t: 'path', d: 'M7 17L17 7M9 7h8v8' }],
  list: [{ t: 'path', d: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' }],
  info: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'path', d: 'M12 11v5M12 8h.01' },
  ],
  target: [
    { t: 'circle', cx: 12, cy: 12, r: 9 },
    { t: 'circle', cx: 12, cy: 12, r: 5 },
    { t: 'circle', cx: 12, cy: 12, r: 1.4, fill: true },
  ],
  user: [
    { t: 'circle', cx: 12, cy: 8, r: 4 },
    { t: 'path', d: 'M4 21c0-4 4-6 8-6s8 2 8 6' },
  ],
  bell: [
    { t: 'path', d: 'M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z' },
    { t: 'path', d: 'M10 20a2 2 0 004 0' },
  ],
  zap: [{ t: 'path', d: 'M13 2L4 14h7l-1 8 9-12h-7z' }],
  expand: [{ t: 'path', d: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' }],
  minimize: [{ t: 'path', d: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' }],
  redo: [
    { t: 'path', d: 'M21 7v6h-6' },
    { t: 'path', d: 'M3 17a9 9 0 0115-6.7L21 13' },
  ],
  // `docs` — the prototype references ic('docs') but never defines the path (renders
  // empty there); a document glyph is the clear intent for "Instructions for this question".
  docs: [
    { t: 'path', d: 'M7 3h7l4 4v14H7z' },
    { t: 'path', d: 'M14 3v4h4M10 12h5M10 16h5' },
  ],
};

interface IconProps {
  name: IconName;
  /** Rendered px (width = height). Prototype's `s`. */
  size?: number;
  /** Stroke (and fill for solid shapes). Prototype's `c`. */
  color?: string;
  /** Stroke width. Prototype's `sw` (default 1.7). */
  sw?: number;
}

export const Icon = ({ name, size = 16, color = C.ink, sw = 1.7 }: IconProps): JSX.Element => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    {ICONS[name].map((s, i) => {
      if (s.t === 'circle') {
        return (
          <Circle
            key={i}
            cx={s.cx}
            cy={s.cy}
            r={s.r}
            fill={s.fill ? color : 'none'}
            stroke={s.fill ? 'none' : color}
            strokeWidth={sw}
          />
        );
      }
      if (s.t === 'rect') {
        return (
          <Rect
            key={i}
            x={s.x}
            y={s.y}
            width={s.w}
            height={s.h}
            rx={s.rx}
            fill="none"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      }
      return (
        <Path
          key={i}
          d={s.d}
          fill={s.fill ? color : 'none'}
          stroke={s.fill ? 'none' : color}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    })}
  </Svg>
);
