import type { DatadogSeam } from './types';

// No-op Datadog seam — the hard-disable fallback (also what runs if the live impl is swapped out).
// Every method is a safe no-op so telemetry can never affect app behaviour.
export const datadogNoop: DatadogSeam = {
  init: () => {
    /* no-op */
  },
  isEnabled: () => false,
  views: {
    onScreenChange: () => {
      /* no-op */
    },
    onAppStateChange: () => {
      /* no-op */
    },
  },
  rum: {
    setUser: () => {
      /* no-op */
    },
    addAttribute: () => {
      /* no-op */
    },
    addError: () => {
      /* no-op */
    },
    addAction: () => {
      /* no-op */
    },
  },
  logs: {
    debug: () => {
      /* no-op */
    },
    info: () => {
      /* no-op */
    },
    warn: () => {
      /* no-op */
    },
    error: () => {
      /* no-op */
    },
  },
};
