// Logout teardown registry.
//
// WHY THIS EXISTS: some modules hold session state OUTSIDE Redux/TanStack/MMKV — today
// the course-registration native layer, which mirrors the student's name, roll number
// and cohort ids into iOS UserDefaults so the ported Swift can read them unchanged.
// That has to be wiped on logout, and `useLogout` lives in @modules/auth.
//
// A direct `@modules/auth` -> `@modules/course-registration` import would be a REQUIRE
// CYCLE: course-registration already imports @modules/auth for the profile selector.
// Metro tolerates cycles, but they resolve to `undefined` at import time in ways that
// are painful to debug. Core can't import modules at all (layer rule), so the
// dependency is inverted here: modules REGISTER a teardown, and auth just runs them.
//
// This is for cleanup that the standard logout path can't already reach. Anything
// living in Redux, the query cache, MMKV or secure storage is ALREADY handled by
// useLogout — do not register those here.
import { logger } from '@core/utils';

type TeardownFn = () => void | Promise<void>;

const teardowns = new Map<string, TeardownFn>();

/**
 * Registers cleanup to run on logout. Call at module scope from a module's barrel or
 * service so it registers exactly once, on first import.
 *
 * Keyed so a hot reload (or a re-import) REPLACES the previous registration rather than
 * stacking duplicates.
 */
export const registerSessionTeardown = (key: string, fn: TeardownFn): void => {
  teardowns.set(key, fn);
};

/**
 * Runs every registered teardown. Called from the logout path.
 *
 * Failures are logged and swallowed, never rethrown: logout must complete even if one
 * module's cleanup throws, or the user is left stuck "logged in" — the same reason
 * useLogout runs its local cleanup regardless of whether the API call succeeded.
 */
export const runSessionTeardown = async (): Promise<void> => {
  await Promise.all(
    [...teardowns.entries()].map(async ([key, fn]) => {
      try {
        await fn();
      } catch (error) {
        logger.error(error, { scope: 'sessionTeardown', key });
      }
    }),
  );
};
