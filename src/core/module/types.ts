import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import type { ComponentType } from 'react';
import type { Reducer } from '@reduxjs/toolkit';

/**
 * Known module ids. Each new module adds its id here (one line, core-reviewed).
 * `(string & {})` keeps autocomplete for known ids while staying open so a new
 * flavor referencing a not-yet-registered module still typechecks.
 */
export type ModuleId =
  | 'auth'
  | 'dashboard'
  | 'casestudy'
  | 'subjective'
  | 'challenges'
  | 'projects'
  | 'personality'
  | 'profile'
  | 'gocode'
  | 'catchup'
  | 'outcomes'
  | 'practice-tests'
  | 'attendance'
  | 'course-registration'
  | 'planner'
  | 'timetable'
  | 'around'
  | 'assessments'
  | 'live-survey'
  | 'sample'
  | (string & {});

/** A module's contribution to navigation: a self-contained navigator (its routes.tsx). */
export interface ModuleNavEntry {
  /** Route name used in the RootNavigator and for deep links. */
  name: string;
  /** Renders the module's own native-stack navigator. */
  navigator: ComponentType;
  /** Requires an authenticated session to enter. */
  protected?: boolean;
  /** Options applied to this module's root Stack.Screen in the RootNavigator — e.g.
   *  `{ gestureEnabled: false }` so a proctored flow entered directly (activity wall → exam)
   *  can't be swiped away at the ROOT level (the inner nested stack has nothing to pop back to,
   *  so the iOS edge swipe pops the root route otherwise). */
  options?: NativeStackNavigationOptions;
}

/** A module's contribution to the global store (optional). */
export interface ModuleSliceEntry {
  /** Top-level state key. MUST be unique across modules. */
  name: string;
  reducer: Reducer;
}

/** The public contract every module's index.ts must satisfy. */
export interface ModuleDefinition {
  id: ModuleId;
  navEntry: ModuleNavEntry;
  slice?: ModuleSliceEntry;
}
