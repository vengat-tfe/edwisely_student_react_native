import type {
  BrandThemeTokens,
  ColorTokens,
  Radii,
  SpacingScale,
  Theme,
  ThemeMode,
  Typography,
} from './types';

/**
 * SHARED color palette — the single source of truth for ALL brands. Written ONCE
 * here. Brands inherit these and override only the tokens that differ for them
 * (see each brand's flavor.config.ts). Default = the Edwisely palette.
 */
export const baseColors: { light: ColorTokens; dark: ColorTokens } = {
  light: {
    primary: '#7E4A8E', // plum (prototype primary)
    onPrimary: '#FFFFFF',
    secondary: '#1F7A55', // warm green accent (matches tile palette)
    onSecondary: '#FFFFFF',
    background: '#F6F3EC', // warm cream
    surface: '#FFFFFF', // cards
    surfaceMuted: '#EFEBE1',
    text: '#241E16', // warm near-black
    textMuted: '#8C8576', // warm gray
    border: '#E7E1D5',
    error: '#C2271F',
    success: '#1F7A55',
    warning: '#D9A036',
    info: '#7E4A8E',
  },
  dark: {
    primary: '#9A6AA8', // lighter plum for dark-mode contrast
    onPrimary: '#10131C',
    secondary: '#3DD68C',
    onSecondary: '#06241F',
    background: '#16130E', // warm dark
    surface: '#211C15',
    surfaceMuted: '#2C261D',
    text: '#F3EEE4',
    textMuted: '#B0A795',
    border: '#393227',
    success: '#3DD68C',
    error: '#F87171',
    warning: '#F5C242',
    info: '#9A6AA8',
  },
};

// Core defaults for non-color scales. A brand may partially override any of these.
export const defaultSpacing: SpacingScale = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };

export const defaultRadii: Radii = { sm: 6, md: 10, lg: 16, pill: 999 };

export const defaultTypography: Typography = {
  // App-wide fonts = the prototype families (embedded via expo-font; see
  // @core/theme/fonts + app.config.ts). Brands may override per flavor.
  fontFamily: 'Inter_400Regular',
  fontFamilyBold: 'Inter_700Bold',
  fontFamilySerif: 'InstrumentSerif_400Regular',
  sizes: { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32 },
  weights: { regular: '400', medium: '500', semibold: '600', bold: '700' },
  lineHeights: { tight: 1.2, normal: 1.4, relaxed: 1.6 },
};

/**
 * Resolve a full Theme for the given mode: SHARED baseColors first, then this
 * brand's overrides on top (brands usually override nothing, or just one token).
 */
export const buildTheme = (brand: BrandThemeTokens, mode: ThemeMode): Theme => ({
  mode,
  colors: { ...baseColors[mode], ...(brand.colors?.[mode] ?? {}) },
  spacing: { ...defaultSpacing, ...brand.spacing },
  radii: { ...defaultRadii, ...brand.radii },
  typography: { ...defaultTypography, ...brand.typography },
});
