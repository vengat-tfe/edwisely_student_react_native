// BUILD-TIME native values for the DEFAULT/template brand.
// DATA in native.json (Node-safe); this file only type-checks it.
// TODO: set real brand name, bundle id, and package per new brand.
import type { NativeBrandConfig } from '../../src/core/config/native';

import nativeJson from './native.json';

export const nativeConfig: NativeBrandConfig = nativeJson;
export default nativeConfig;
