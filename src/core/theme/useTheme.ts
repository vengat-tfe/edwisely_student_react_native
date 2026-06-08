import { useContext } from 'react';

import { ThemeContext } from './ThemeProvider';
import type { Theme } from './types';

/** The only way components read design tokens. Never hardcode colors/spacing. */
export const useTheme = (): Theme => useContext(ThemeContext);
