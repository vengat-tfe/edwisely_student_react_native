import { createContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { env } from '@core/config/env';

import { buildTheme } from './tokens';
import type { Theme } from './types';

// Default context value = active brand in light mode (keeps useTheme non-null).
export const ThemeContext = createContext<Theme>(buildTheme(env.flavor.theme, 'light'));

interface ThemeProviderProps {
  children: ReactNode;
  /** Force a mode (testing/preview). Defaults to the OS color scheme. */
  forcedMode?: Theme['mode'];
}

export const ThemeProvider = ({ children, forcedMode }: ThemeProviderProps): JSX.Element => {
  const scheme = useColorScheme();
  const mode = forcedMode ?? (scheme === 'dark' ? 'dark' : 'light');
  // Theme is driven by the ACTIVE BRAND's runtime tokens (env.flavor.theme).
  const theme = useMemo(() => buildTheme(env.flavor.theme, mode), [mode]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
};
