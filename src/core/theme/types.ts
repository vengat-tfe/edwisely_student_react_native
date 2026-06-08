// Theme token contract. Brands supply colors (light + dark) at runtime via
// flavorConfig; spacing/typography/radii have core defaults a brand may override.

export interface ColorTokens {
  primary: string;
  onPrimary: string;
  secondary: string;
  onSecondary: string;
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  error: string;
  success: string;
  warning: string;
  info: string;
}

export interface SpacingScale {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  xxl: number;
}

export interface Radii {
  sm: number;
  md: number;
  lg: number;
  pill: number;
}

export interface Typography {
  fontFamily: string;
  fontFamilyBold: string;
  /** Serif/display family for headings (the editorial look in the designs). */
  fontFamilySerif: string;
  sizes: { xs: number; sm: number; md: number; lg: number; xl: number; xxl: number };
  weights: { regular: '400'; medium: '500'; semibold: '600'; bold: '700' };
  lineHeights: { tight: number; normal: number; relaxed: number };
}

export type ThemeMode = 'light' | 'dark';

/** Fully-resolved theme handed to components via useTheme(). */
export interface Theme {
  mode: ThemeMode;
  colors: ColorTokens;
  spacing: SpacingScale;
  radii: Radii;
  typography: Typography;
}

/**
 * What a brand may provide — ALL optional. Colors default to the shared baseColors
 * in tokens.ts; a brand overrides only the tokens that differ for it. Non-color
 * scales also fall back to core defaults.
 */
export interface BrandThemeTokens {
  colors?: { light?: Partial<ColorTokens>; dark?: Partial<ColorTokens> };
  spacing?: Partial<SpacingScale>;
  radii?: Partial<Radii>;
  typography?: Partial<Typography>;
}
