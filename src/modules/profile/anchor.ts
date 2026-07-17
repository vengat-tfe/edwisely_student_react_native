// Scroll-to-error support: field components register their root node here (keyed by the
// same path the validator uses), so the screen can scroll to the FIRST invalid field when
// Save is tapped with errors.
import { createContext, useCallback, useContext } from 'react';
import type { View } from 'react-native';

export interface AnchorRegistry {
  set: (key: string, node: View | null) => void;
}

export const AnchorContext = createContext<AnchorRegistry | null>(null);

/** Returns a ref callback that registers the field's root node under `key` (no-op if the
 *  field passes no key or there's no provider). Stable per (key, registry). */
export const useAnchor = (key?: string): ((node: View | null) => void) => {
  const reg = useContext(AnchorContext);
  return useCallback(
    (node: View | null) => {
      if (key && reg) reg.set(key, node);
    },
    [key, reg],
  );
};
