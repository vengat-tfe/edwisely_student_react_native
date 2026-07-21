// Save a file to a REAL device location instead of opening it in a browser:
//   • Android → the user-granted Storage Access Framework folder (e.g. Downloads),
//     asked once per session and cached.
//   • iOS → the share sheet ("Save to Files") — iOS has no public Downloads folder,
//     so this is the platform-standard "save" path.
// Used by both the document preview and the résumé builder so downloads behave the
// same everywhere. (BG_046 / doc download)
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

// Cached for the session so Android only prompts for the folder once.
let androidSaveDir: string | null = null;

// Common extension → MIME map so the saved file keeps a sensible type/extension.
const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
};

export const mimeForName = (name: string): string => {
  const ext = ((name.split('?')[0] ?? '').split('.').pop() ?? '').toLowerCase();
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
};

/**
 * Result of a save attempt:
 *   'saved'   — written to a real device location (Android SAF) — outcome confirmed.
 *   'shared'  — handed to the iOS share sheet; the OS handles it and does NOT report
 *               whether the user actually saved/shared or cancelled, so callers must
 *               NOT claim "Saved to your device".
 *   false     — could not start (Android permission denied / error / no sharing).
 */
export type SaveResult = 'saved' | 'shared' | false;

// Save an already-local file (file:// uri) to a device location.
export const saveLocalFile = async (
  localUri: string,
  fileName: string,
  mimeType?: string,
): Promise<SaveResult> => {
  const mime = mimeType ?? mimeForName(fileName);
  if (Platform.OS === 'android') {
    try {
      const SAF = FileSystem.StorageAccessFramework;
      if (!androidSaveDir) {
        const perm = await SAF.requestDirectoryPermissionsAsync();
        if (!perm.granted) return false;
        androidSaveDir = perm.directoryUri;
      }
      const b64 = await FileSystem.readAsStringAsync(localUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const dot = fileName.lastIndexOf('.');
      const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
      const dest = await SAF.createFileAsync(androidSaveDir, stem, mime);
      await FileSystem.writeAsStringAsync(dest, b64, { encoding: FileSystem.EncodingType.Base64 });
      return 'saved';
    } catch {
      androidSaveDir = null; // a stale/revoked grant → re-ask next time
      return false;
    }
  }
  // iOS: share sheet → "Save to Files". The OS gives no success/cancel signal.
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(localUri, {
      mimeType: mime,
      UTI: mime === 'application/pdf' ? 'com.adobe.pdf' : undefined,
    });
    return 'shared';
  }
  return false;
};

// Download a remote URL to the cache, then save it to a device location.
export const downloadAndSaveFile = async (
  url: string,
  fileName: string,
  mimeType?: string,
): Promise<SaveResult> => {
  const safe = fileName.replace(/[^\w.-]+/g, '_') || 'download';
  const dl = await FileSystem.downloadAsync(url, FileSystem.cacheDirectory + safe);
  return saveLocalFile(dl.uri, fileName, mimeType);
};
