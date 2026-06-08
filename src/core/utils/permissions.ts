/**
 * Thin typed wrapper over react-native-permissions so modules never import it
 * directly. Add concrete permission constants per feature as needed.
 */
import { check, openSettings, request, RESULTS, type Permission } from 'react-native-permissions';

import { logger } from './logger';

export type PermissionOutcome = 'granted' | 'denied' | 'blocked' | 'unavailable';

const toOutcome = (status: string): PermissionOutcome => {
  switch (status) {
    case RESULTS.GRANTED:
    case RESULTS.LIMITED:
      return 'granted';
    case RESULTS.BLOCKED:
      return 'blocked';
    case RESULTS.UNAVAILABLE:
      return 'unavailable';
    default:
      return 'denied';
  }
};

/** Checks, and requests if not yet granted. Returns a normalized outcome. */
export const ensurePermission = async (permission: Permission): Promise<PermissionOutcome> => {
  try {
    const current = toOutcome(await check(permission));
    if (current === 'granted' || current === 'unavailable' || current === 'blocked') {
      return current;
    }
    return toOutcome(await request(permission));
  } catch (error) {
    logger.error(error, { scope: 'ensurePermission', permission });
    return 'denied';
  }
};

export const openAppSettings = (): Promise<void> => openSettings();
