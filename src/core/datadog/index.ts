// The ONE Datadog import surface: `import { datadog } from '@core/datadog'`.
// Swap the live impl for the no-op here to hard-disable telemetry app-wide (no caller changes).
import { datadogDdog } from './datadog.ddog';
import type { DatadogSeam } from './types';

export const datadog: DatadogSeam = datadogDdog;

export * from './types';
