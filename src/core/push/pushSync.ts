// FCM push-device registration (addPushDevice handoff). The dashboard calls `ensurePushDeviceSynced`
// on focus; the API is hit ONLY when there's something new to send — first sync for the user, a
// rotated FCM token, or a different user. The result is persisted so repeat visits are no-ops, and
// the record is cleared on logout so the next login re-registers.
//
// device_type is auto-detected (never hard-coded). The api client injects the Bearer auth token and
// sets the multipart boundary for a FormData body.
import { Platform } from 'react-native';

import { api } from '@core/api';
import { firebase } from '@core/firebase';
import { md5Hex } from '@core/security';
import { storage, tokenStorage } from '@core/storage';
import { isOnline, logger } from '@core/utils';

const SYNC_KEY = 'push.sync';
const INSTALL_ID_KEY = 'device.installId';

/** A stable per-install id, generated once and persisted. Survives logout/login and auth-token
 *  rotation (unlike MD5(authToken)); only an app reinstall resets it. Its MD5 is the device_id, so
 *  the backend sees one stable device per install. NOT cleared on logout. */
const getInstallId = (): string => {
  let id = storage.getString(INSTALL_ID_KEY);
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random()
      .toString(36)
      .slice(2)}`;
    storage.setString(INSTALL_ID_KEY, id);
  }
  return id;
};

interface PushSyncRecord {
  userId: number;
  fcmToken: string;
  syncedAt: number;
}

interface AddPushDeviceResponse {
  status?: string;
  message?: string;
}

// POST /user/v2/addPushDevice — multipart form. Session-expired (in-body status 400/401) is turned
// into an error by the api client's response interceptor and caught by the caller (no persist).
const addPushDevice = async (
  deviceId: string,
  fcmToken: string,
  deviceType: string,
): Promise<boolean> => {
  const fd = new FormData();
  fd.append('device_id', deviceId);
  fd.append('fcm_token', fcmToken);
  fd.append('device_type', deviceType);
  const res = await api.post<AddPushDeviceResponse>('/user/v2/addPushDevice', fd);
  return (res?.message ?? '').toLowerCase() === 'success';
};

/**
 * Register this device + FCM token for the logged-in user, but only when something changed.
 * Safe to call on every dashboard focus. Never throws (background sync must not block the UI).
 */
export const ensurePushDeviceSynced = async (userId: number): Promise<void> => {
  try {
    if (!userId) return; // not logged in
    const authToken = (await tokenStorage.getTokens())?.accessToken;
    if (!authToken) return;
    const fcmToken = await firebase.messaging.getToken();
    if (!fcmToken) return; // token not ready (or Firebase not in this binary) → retry next focus

    // Already synced this exact user + token → nothing to do.
    const last = storage.getObject<PushSyncRecord>(SYNC_KEY);
    if (last && last.userId === userId && last.fcmToken === fcmToken) return;

    // Background sync — skip silently when offline (don't trigger the action-call "No internet"
    // alert); the next dashboard focus retries.
    if (!isOnline()) return;

    // device_id = MD5(stable install id) — device-stable (survives token rotation / re-login),
    // which is what the backend needs. (IMEI isn't available in RN/Expo, so we don't use the
    // Android app's MD5(IMEI + token) formula, which would also churn with the token.)
    const deviceId = md5Hex(getInstallId());
    const deviceType = Platform.OS === 'ios' ? 'IOS' : 'ANDROID';

    if (await addPushDevice(deviceId, fcmToken, deviceType)) {
      storage.setObject<PushSyncRecord>(SYNC_KEY, { userId, fcmToken, syncedAt: Date.now() });
    }
    // On failure: leave the record untouched → retry on the next dashboard focus.
  } catch (e) {
    logger.error(e, { scope: 'ensurePushDeviceSynced' });
  }
};

/** Clear the sync record on logout so the next login re-registers even if the token is unchanged. */
export const clearPushSync = (): void => storage.remove(SYNC_KEY);
