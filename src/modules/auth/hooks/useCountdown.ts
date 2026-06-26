import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const secondsLeft = (deadline: number | null): number =>
  deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0;

/**
 * Counts down to an absolute `deadline` (epoch ms) and returns the whole seconds
 * left. It DERIVES the value from the real clock on every tick instead of
 * decrementing a counter, so the timer stays correct across app backgrounding /
 * device lock (JS timers are frozen while the app is suspended): it recomputes each
 * second AND the moment the app returns to the foreground. Pass `null` to stop (→ 0).
 */
export const useCountdown = (deadline: number | null): number => {
  // The value is derived from the clock DURING render (so a freshly-set deadline
  // reads correctly on the very next render — no 1-frame "expired" flash). State is
  // only a heartbeat that forces a re-render each second / on resume.
  const [, tick] = useState(0);

  useEffect(() => {
    if (secondsLeft(deadline) <= 0) return; // no deadline or already elapsed
    const beat = (): void => {
      tick((t) => t + 1);
    };
    const id = setInterval(() => {
      beat();
      if (secondsLeft(deadline) <= 0) clearInterval(id);
    }, 1000);
    // Re-sync immediately on resume — the interval doesn't fire while suspended.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') beat();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [deadline]);

  return secondsLeft(deadline);
};
