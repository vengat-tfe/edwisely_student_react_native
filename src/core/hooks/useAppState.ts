import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/** Current foreground/background state. Useful for refetch-on-resume patterns. */
export const useAppState = (): AppStateStatus => {
  const [state, setState] = useState<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    const sub = AppState.addEventListener('change', setState);
    return () => sub.remove();
  }, []);

  return state;
};
