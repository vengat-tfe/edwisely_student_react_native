// BUILD-TIME native values for Edwisely Student.
// The DATA lives in native.json (Node-safe — app.config.ts requires the JSON at
// build time, where a .ts require can't be transpiled). This file exists only to
// TYPE-CHECK that JSON against NativeBrandConfig. TODO: confirm bundle ids.
import type { NativeBrandConfig } from '../../src/core/config/native';

import nativeJson from './native.json';

export const nativeConfig: NativeBrandConfig = nativeJson;
export default nativeConfig;
