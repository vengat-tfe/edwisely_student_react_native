/**
 * Common file download — the single cross-module implementation. Every module's
 * "download/export" flow routes through here so the behaviour is identical everywhere:
 *
 *   • Android → react-native-blob-util DownloadManager with `storeInDownloads`, which
 *     drops the file into the PUBLIC Downloads folder and posts a system notification —
 *     no permission prompt, no folder picker. (Note `dirs.DownloadDir` is the app-PRIVATE
 *     external dir in this lib version, so we must use `storeInDownloads`/
 *     `setDestinationInExternalPublicDir` for the public folder.)
 *
 *   • iOS → there is no public Downloads folder, so the worldwide-standard behaviour is
 *     a single share/"Save to Files" sheet. We download to the TEMP cache dir (NOT the
 *     app Documents dir) and then present the share sheet ONCE. Downloading to Documents
 *     persisted a second copy that the user then re-saved via "Save to Files" — i.e. the
 *     duplicate "saves twice" bug; the cache-dir copy is transient and invisible, so the
 *     user's "Save to Files" is the only real save.
 *
 * `react-native-blob-util` is `require`d lazily so a missing native binding never throws
 * at module-evaluation time (Bridgeless-safe). Throws on failure so callers can surface
 * their own toast/alert.
 */
import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';

/** Apple Uniform Type Identifiers — let the iOS share sheet / QuickLook preview the file. */
const UTI_BY_MIME: Record<string, string> = {
  'application/pdf': 'com.adobe.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    'org.openxmlformats.wordprocessingml.document',
  'application/msword': 'com.microsoft.word.doc',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
    'org.openxmlformats.spreadsheetml.sheet',
  'application/vnd.ms-excel': 'com.microsoft.excel.xls',
  'text/csv': 'public.comma-separated-values-text',
};

/** Fallback MIME by file extension when the caller doesn't pass one. */
const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

const extOf = (name: string): string => (name.split('.').pop() ?? '').toLowerCase();

const guessMime = (filename: string): string =>
  MIME_BY_EXT[extOf(filename)] ?? 'application/octet-stream';

export interface DownloadToDeviceOptions {
  /** Remote file URL to download. */
  url: string;
  /** Save-as file name, INCLUDING the extension (e.g. "report.pdf"). */
  filename: string;
  /** MIME type; inferred from the filename extension when omitted. */
  mimeType?: string;
  /** Extra request headers (e.g. `{ Authorization: 'Bearer …' }`) for authed URLs. */
  headers?: Record<string, string>;
}

/**
 * Download `url` and save it to the device — public Downloads on Android, share/"Save
 * to Files" sheet on iOS. Throws on failure.
 */
export const downloadToDevice = async ({
  url,
  filename,
  mimeType,
  headers,
}: DownloadToDeviceOptions): Promise<void> => {
  if (!url) throw new Error('downloadToDevice: missing url');
  const mime = mimeType ?? guessMime(filename);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ReactNativeBlobUtil = require('react-native-blob-util').default;

  if (Platform.OS === 'android') {
    // Public Downloads folder + system notification — no prompt. `title` is the
    // saved file name (with extension). DownloadManager forwards the headers.
    await ReactNativeBlobUtil.config({
      addAndroidDownloads: {
        useDownloadManager: true,
        notification: true,
        title: filename,
        storeInDownloads: true,
        mediaScannable: true,
        mime,
      },
    }).fetch('GET', url, headers);
    return;
  }

  // iOS: download to a UNIQUE temp path, then present the share sheet ONCE. A per-
  // download subfolder keeps the real filename (so the share sheet shows it) while
  // ensuring two files with the same name never overwrite/collide; the name is also
  // sanitized so a "/" in it can't corrupt the path (S18).
  const { dirs } = ReactNativeBlobUtil.fs;
  const safeName = filename.replace(/[/\\]+/g, '_') || 'download';
  const dir = `${dirs.CacheDir}/dl-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  await ReactNativeBlobUtil.fs.mkdir(dir).catch(() => undefined);
  const tmpPath = `${dir}/${safeName}`;
  const res = await ReactNativeBlobUtil.config({ fileCache: true, path: tmpPath }).fetch(
    'GET',
    url,
    headers,
  );
  // A non-2xx response on the cache path means we saved an error body, not the file —
  // surface it instead of "sharing" a bogus file.
  const status: number = res.info().status;
  if (status >= 400) throw new Error(`downloadToDevice: HTTP ${status}`);
  const savedPath = res.path();
  const uri = savedPath.startsWith('file://') ? savedPath : `file://${savedPath}`;
  if (await Sharing.isAvailableAsync()) {
    const uti = UTI_BY_MIME[mime];
    await Sharing.shareAsync(uri, uti ? { mimeType: mime, UTI: uti } : { mimeType: mime });
  }
};
