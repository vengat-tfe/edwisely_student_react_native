// PPT Engine deck theme → the full slide render palette. The six palette tokens are
// expanded by the SAME algorithm the PPTX exporter, the faculty web app and the student
// web app use, so a deck looks identical on every surface — do not tweak the numbers.
import type { DeckFontRole, DeckPalette, DeckThemeApi } from '../types';

/** Used when getPPTDeck returns `theme: null` (theme row missing). */
export const DEFAULT_DECK_PALETTE: DeckPalette = {
  bg: '#FAFAF7',
  surface: '#F2EFE6',
  ink: '#1A1A18',
  subInk: '#5B5B55',
  accent: '#2D3B5F',
  muted: '#A8A89F',
};

type RGB = [number, number, number];

const toRgb = (hex: string): RGB => {
  const h = hex.replace('#', '').trim();
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h.slice(0, 6);
  const n = parseInt(full, 16);
  return Number.isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const toHex = ([r, g, b]: RGB): string =>
  `#${[r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** Per-channel linear RGB interpolation: t = 0 → a, t = 1 → b. */
export const mix = (a: string, b: string, t: number): string => {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
};

/** WCAG relative luminance, 0 (black) … 1 (white). */
export const lum = (hex: string): number => {
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = toRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

const WHITE = '#FFFFFF';
const BLACK = '#000000';

export interface DeckColors {
  bg: string;
  surface: string;
  ink: string;
  subInk: string;
  accent: string;
  muted: string;
  night: boolean;
  surfaceP: string;
  body: string;
  mutedSoft: string;
  line: string;
  accentInk: string;
  accentSoft: string;
  codeBg: string;
  codeFg: string;
  emphBg: string;
  emphInk: string;
  emphSoft: string;
  emphLine: string;
  emphPanel: string;
  emphAccent: string;
  /** web `lineSoft` */
  lineSoft: string;
  /** web `emph.panelAlt` */
  emphPanelAlt: string;
  /** colour of a code block's language label */
  codeLabel: string;
}

export const deriveColors = (p: DeckPalette): DeckColors => {
  const night = lum(p.bg) < 0.22;
  let emphBg: string;
  let accentCanvas = false;
  if (night) emphBg = mix(p.bg, BLACK, 0.25);
  else if (lum(p.accent) < 0.34) {
    emphBg = p.accent;
    accentCanvas = true;
  } else emphBg = mix(p.ink, BLACK, 0.12);
  const emphInk = lum(emphBg) < 0.36 ? (night ? p.ink : mix(p.bg, WHITE, 0.62)) : p.ink;
  return {
    ...p,
    night,
    surfaceP: night ? mix(p.surface, WHITE, 0.1) : mix(p.bg, WHITE, 0.72),
    body: mix(p.ink, p.subInk, 0.35),
    mutedSoft: night ? mix(p.muted, p.ink, 0.35) : p.muted,
    line: mix(p.bg, p.muted, 0.55),
    accentInk: lum(p.accent) < 0.45 || night ? p.accent : mix(p.accent, BLACK, 0.3),
    accentSoft: mix(p.bg, p.accent, night ? 0.2 : 0.13),
    codeBg: night ? mix(p.bg, BLACK, 0.34) : mix(p.ink, p.accent, 0.18),
    codeFg: night ? p.ink : mix(p.bg, WHITE, 0.62),
    emphBg,
    emphInk,
    emphSoft: mix(emphBg, emphInk, 0.66),
    emphLine: mix(emphBg, emphInk, 0.24),
    emphPanel: mix(emphBg, emphInk, 0.1),
    emphPanelAlt: mix(emphBg, emphInk, 0.17),
    lineSoft: mix(p.bg, p.muted, 0.3),
    codeLabel: night ? p.subInk : mix(mix(p.ink, p.accent, 0.18), p.bg, 0.55),
    emphAccent: accentCanvas
      ? mix(p.accent, WHITE, 0.7)
      : lum(p.accent) < 0.5
        ? mix(p.accent, emphInk, 0.55)
        : p.accent,
  };
};

/** The resolved theme a slide renders with. */
export interface DeckTheme {
  colors: DeckColors;
  titleFamily: DeckFontRole;
  bodyFamily: DeckFontRole;
  eyebrowUpper: boolean;
  numStyle: string;
}

const role = (v: unknown, fallback: DeckFontRole): DeckFontRole =>
  v === 'serif' || v === 'sans' || v === 'mono' ? v : fallback;

export const resolveDeckTheme = (t: DeckThemeApi | null | undefined): DeckTheme => ({
  colors: deriveColors({ ...DEFAULT_DECK_PALETTE, ...(t?.palette ?? {}) }),
  titleFamily: role(t?.title_family, 'serif'),
  bodyFamily: role(t?.body_family, 'sans'),
  eyebrowUpper: (t?.eyebrow_case ?? 'upper') !== 'small',
  numStyle: t?.num_style ?? 'pad2',
});

const ROMAN: [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];
const roman = (n: number): string => {
  let out = '';
  let x = n;
  for (const [v, s] of ROMAN) {
    while (x >= v) {
      out += s;
      x -= v;
    }
  }
  return out;
};

/** Slide number in the theme's style: pad2 "01 / 12" · plain "1 / 12" · slash "1/12" · roman "I / XII". */
export const slideNumber = (n: number, total: number, style: string): string => {
  if (style === 'plain') return `${n} / ${total}`;
  if (style === 'slash') return `${n}/${total}`;
  if (style === 'roman') return `${roman(n)} / ${roman(total)}`;
  return `${String(n).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
};

/** Eyebrow label per slide type; unknown types fall back to Concept. */
export const SLIDE_TYPE_LABEL: Record<string, string> = {
  cover: 'Cover',
  intro: 'Introduction',
  concept: 'Concept',
  diagram: 'Diagram',
  compare: 'Compare',
  example: 'Example',
  code: 'Code',
  exercise: 'Exercise',
  summary: 'Summary',
  qa: 'Q & A',
};
export const slideTypeLabel = (type: string): string => SLIDE_TYPE_LABEL[type] ?? 'Concept';
