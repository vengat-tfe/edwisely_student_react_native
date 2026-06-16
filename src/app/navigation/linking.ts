/**
 * Deep-link config STUB. Prefixes come from the brand's native scheme. Module
 * route names map to nested navigators; each module owns its inner screen paths
 * in its routes.tsx. Domains/universal-links are intentionally out of scope now.
 */
import Constants from 'expo-constants';
import type { LinkingOptions } from '@react-navigation/native';

import type { RootStackParamList } from './types';

const rawScheme = Constants.expoConfig?.scheme;
const scheme = (Array.isArray(rawScheme) ? rawScheme[0] : rawScheme) ?? 'app';

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [`${scheme}://`],
  config: {
    screens: {
      auth: 'auth',
      sample: 'sample',
      profile: 'profile',
      course: 'course',
      gocode: 'gocode',
      assignment: 'assignment',
    },
  },
};
