/**
 * Dynamic root reducer. The base `app` slice is always present; every enabled
 * module's slice (if it has one) is composed in automatically from the active
 * flavor's enabledModules. NOTHING is hardcoded per module here.
 *
 * CODEOWNERS-protected: this is part of the shared store spine.
 */
import { combineReducers, type Reducer } from '@reduxjs/toolkit';

import { env } from '@core/config/env';
import { resolveEnabledModules } from '@core/module';
import { ALL_MODULES } from '@modules';

import { appReducer } from './appSlice';

const moduleReducers: Record<string, Reducer> = {};
for (const mod of resolveEnabledModules(ALL_MODULES, env.flavor.enabledModules)) {
  if (mod.slice) {
    if (moduleReducers[mod.slice.name]) {
      throw new Error(`Duplicate slice name "${mod.slice.name}" across modules.`);
    }
    moduleReducers[mod.slice.name] = mod.slice.reducer;
  }
}

// `app` keeps a literal key so AppState stays fully typed; module slices are
// composed dynamically and selected via each module's own typed selector.
export const rootReducer = combineReducers({ app: appReducer, ...moduleReducers });
