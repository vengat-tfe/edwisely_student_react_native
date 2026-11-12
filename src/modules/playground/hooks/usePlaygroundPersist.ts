// Writes the playground slice to MMKV whenever it settles.
//
// Mounted ONCE by the module's navigator, so it covers every screen without each one
// remembering to save. The write is debounced because the editor dispatches on every keystroke;
// a 600 ms idle gap turns a burst of typing into a single write. The slice is also flushed on
// unmount so leaving the module mid-edit still persists.
import { useEffect, useRef } from 'react';

import { useAppSelector } from '@store/hooks';

import { savePersisted } from '../store/persist';
import { selectPlaygroundState } from '../store/slice';

const DEBOUNCE_MS = 600;

export const usePlaygroundPersist = (): void => {
  const state = useAppSelector(selectPlaygroundState);
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    const timer = setTimeout(() => savePersisted(latest.current), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  // Flush on unmount — the debounce may not have fired yet.
  useEffect(
    () => () => {
      savePersisted(latest.current);
    },
    [],
  );
};
