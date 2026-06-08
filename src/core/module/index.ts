/**
 * Module contract. Core defines only the TYPES + a typed authoring helper.
 * The actual registry/composition (nav + store) lives in @app and @store
 * because core must never import modules (layer rule 1).
 */
export type { ModuleId, ModuleDefinition, ModuleNavEntry, ModuleSliceEntry } from './types';

import type { ModuleDefinition, ModuleId } from './types';

/** Authoring helper: each module's index.ts wraps its definition with this. */
export const defineModule = (definition: ModuleDefinition): ModuleDefinition => definition;

/**
 * Pure selector: filters/orders a master module list by the active flavor's
 * enabledModules. Lives in core (no module import) so both @app (navigation)
 * and @store (reducers) reuse the SAME resolution logic.
 */
export const resolveEnabledModules = (
  all: ModuleDefinition[],
  enabledIds: ModuleId[],
): ModuleDefinition[] =>
  enabledIds
    .map((id) => all.find((mod) => mod.id === id))
    .filter((mod): mod is ModuleDefinition => Boolean(mod));
