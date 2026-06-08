// Public RUNTIME brand barrel. Imported via `@brand` (resolves to
// current-brand/index.ts after `npm run brand:switch`). Exports the runtime
// flavorConfig only — native.ts is BUILD-TIME and read directly by app.config.ts.
export { flavorConfig } from './flavor.config';
