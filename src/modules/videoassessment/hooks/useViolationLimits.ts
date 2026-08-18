// Malpractice-limit counting, ported from the practice-tests module's proven
// useProctorEvents persistence pattern (MMKV write-through so a swipe-kill still counts on
// resume). Video Assessment enforces two of getTest.restrictive_config's three limits —
// tab_switch_limit and multi_face_limit. diff_face_limit is NOT counted here: it requires
// matching the live camera face against the student's ENROLLED face descriptor, which needs
// uploadFacialFeaturesV2 (not wired yet — see the registration gap).
import { useCallback, useRef } from 'react';

import { storage } from '@core/storage';

import type { Assessment } from '../types';

const key = (testId: number | 'demo', kind: 'tabSwitch' | 'multiFace'): string =>
  `videoassessment.violation.${kind}.${testId}`;

export const clearPersistedViolations = (testId: number | 'demo'): void => {
  storage.remove(key(testId, 'tabSwitch'));
  storage.remove(key(testId, 'multiFace'));
};

export interface ViolationLimitsApi {
  /** Count a tab-switch (app-background) event; fires onLimitReached if this hits the limit. */
  recordTabSwitch: () => void;
  /** Count a multi-face-detected event; fires onLimitReached if this hits the limit. */
  recordMultiFace: () => void;
}

export const useViolationLimits = (
  testId: number | undefined,
  restrictiveConfig: Assessment['restrictiveConfig'],
  onLimitReached: () => void,
): ViolationLimitsApi => {
  const cfg = restrictiveConfig;
  // Seed from the server's current_violations (survives a kill even on a fresh install —
  // resume reconciliation reads the backend's own count, same idea as the practice-tests
  // runner's boot-time reconciliation), then take whichever is higher against what's
  // persisted locally (a kill's write may be ahead of what the server has recorded).
  const tabRef = useRef<number | null>(null);
  const faceRef = useRef<number | null>(null);
  const onLimitReachedRef = useRef(onLimitReached);
  onLimitReachedRef.current = onLimitReached;
  const doneRef = useRef(false); // fire onLimitReached at most once

  // testId is 'demo' (a fixed, shared key) when there's no real test — used by the test-mode
  // gate's "Restriction" preview so limit enforcement is genuinely exercisable without a
  // backend test, not just cosmetically configured.
  const storageKey = testId ?? 'demo';

  const ensureSeeded = useCallback((): void => {
    if (tabRef.current != null) return;
    const persistedTab = storage.getNumber(key(storageKey, 'tabSwitch')) ?? 0;
    const persistedFace = storage.getNumber(key(storageKey, 'multiFace')) ?? 0;
    tabRef.current = Math.max(persistedTab, cfg?.currentViolations.tabSwitches ?? 0);
    faceRef.current = Math.max(persistedFace, cfg?.currentViolations.multiFace ?? 0);
  }, [storageKey, cfg]);

  const bump = useCallback(
    (
      kind: 'tabSwitch' | 'multiFace',
      ref: React.MutableRefObject<number | null>,
      limit?: number,
    ): void => {
      if (!cfg?.enabled || doneRef.current) return;
      ensureSeeded();
      ref.current = (ref.current ?? 0) + 1;
      storage.setNumber(key(storageKey, kind), ref.current);
      if (limit && limit > 0 && ref.current >= limit) {
        doneRef.current = true;
        onLimitReachedRef.current();
      }
    },
    [storageKey, cfg, ensureSeeded],
  );

  const recordTabSwitch = useCallback((): void => {
    ensureSeeded();
    bump('tabSwitch', tabRef, cfg?.tabSwitchLimit);
  }, [bump, ensureSeeded, cfg]);

  const recordMultiFace = useCallback((): void => {
    ensureSeeded();
    bump('multiFace', faceRef, cfg?.multiFaceLimit);
  }, [bump, ensureSeeded, cfg]);

  return { recordTabSwitch, recordMultiFace };
};
