// Case Study screens sit on a light surface, so they need dark status-bar content.
// With multiple screens in the stack, a naive focus→dark / blur→light toggle races:
// navigating A→B fires B's focus (dark) and A's blur (light) in an unspecified order,
// sometimes leaving the bar light. This ref-counts focused module screens and only
// reverts to the app default ('light') once they've ALL blurred — the revert is
// deferred so a sibling screen's focus increment is counted first.
import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { setStatusBarStyle } from 'expo-status-bar';

let activeScreens = 0;

export const useDarkStatusBar = (): void => {
  useFocusEffect(
    useCallback(() => {
      activeScreens += 1;
      setStatusBarStyle('dark');
      return () => {
        activeScreens -= 1;
        // Defer: if we're navigating to another Case Study screen, its focus has
        // already re-incremented the count by the time this runs → stay dark.
        setTimeout(() => {
          if (activeScreens === 0) setStatusBarStyle('light');
        }, 0);
      };
    }, []),
  );
};
