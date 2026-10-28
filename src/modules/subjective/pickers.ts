// Real native attachment pickers for the subjective test: camera capture,
// photo library, and document files. Presents a chooser and resolves a PickedFile.
import { Alert, Linking } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { logger, showToast } from '@core/utils';

export interface PickedFile {
  name: string;
  uri: string;
  /** Human-readable size with unit, e.g. "812 B" / "42 KB" / "1.4 MB" ("—" if unknown). */
  size: string;
  /** Raw byte count (for size-limit validation); undefined if the picker didn't report it. */
  sizeBytes?: number;
}

/** Format a byte count with the largest sensible unit (small files don't round to 0.0 MB). */
const formatSize = (bytes?: number | null): string => {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
};

/** Fallback name for a capture the picker returned WITHOUT a file name (common for camera shots).
 *  Must be UNIQUE: the backend now stores answers at `{roll}/{question_id}/{filename}`, so two
 *  photos with the same name on one question would overwrite each other on S3 — the old
 *  `photo_capture.jpg` fallback silently lost an earlier photo. Random (not a timestamp, which
 *  reads like the server suffix QA flagged) and no asset id (iOS ids contain "/", which would
 *  break the storage path). Real picker names are always kept as-is. */
const uniqueName = (prefix: string): string =>
  `${prefix}_${Math.random().toString(36).slice(2, 10)}.jpg`;

const takePhoto = async (): Promise<PickedFile | null> => {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  logger.info(
    `[subjective] camera perm granted=${perm.granted} canAskAgain=${perm.canAskAgain} status=${perm.status}`,
  );
  if (!perm.granted) {
    if (perm.canAskAgain) {
      Alert.alert('Camera permission needed', 'Allow camera access to photograph your answer.');
    } else {
      Alert.alert(
        'Camera permission needed',
        'Allow camera access to photograph your answer. Enable it in Settings to continue.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open settings', onPress: () => void Linking.openSettings() },
        ],
      );
    }
    return null;
  }
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
  logger.info(
    `[subjective] camera result canceled=${res.canceled} assets=${res.assets?.length ?? 0}`,
  );
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return {
    name: a.fileName ?? uniqueName('photo'),
    uri: a.uri,
    size: formatSize(a.fileSize),
    sizeBytes: a.fileSize,
  };
};

const pickImage = async (): Promise<PickedFile | null> => {
  // No permission request here: launchImageLibraryAsync uses the system photo
  // picker (Android) / built-in picker (iOS), which needs no runtime permission.
  // Requesting one can return "denied" and wrongly block the gallery.
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return {
    name: a.fileName ?? uniqueName('image'),
    uri: a.uri,
    size: formatSize(a.fileSize),
    sizeBytes: a.fileSize,
  };
};

const pickDocument = async (): Promise<PickedFile | null> => {
  const res = await DocumentPicker.getDocumentAsync({
    type: [
      'application/pdf',
      'image/*',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    copyToCacheDirectory: true,
    multiple: false,
  });
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return { name: a.name, uri: a.uri, size: formatSize(a.size), sizeBytes: a.size };
};

/**
 * Turn an ALREADY-UPLOADED answer file (its server URL) back into a local file so it can be sent
 * again in `answer_url` — exactly what web does: it downloads the uploaded files and re-uploads
 * them together with the new ones (NO existing_s3_urls), so every save carries the question's
 * complete file set and the backend's "replace with what this request carries" keeps everything.
 *
 * Cached per URL for the session (`cache`), so each file downloads once; a cached copy the OS has
 * since purged is re-downloaded. The multipart name is the file's ORIGINAL name (URL basename) —
 * the backend now stores by filename, so re-sending under the same name replaces it in place.
 * THROWS on failure, so the caller blocks the save instead of silently dropping the file.
 */
export const downloadUploadedFile = async (
  url: string,
  cache: Map<string, PickedFile>,
): Promise<PickedFile> => {
  const hit = cache.get(url);
  if (hit && (await FileSystem.getInfoAsync(hit.uri)).exists) return hit;

  const rawBase = (url.split('?')[0] ?? '').split('/').pop() ?? '';
  let name = rawBase;
  try {
    name = decodeURIComponent(rawBase);
  } catch {
    name = rawBase; // malformed %-encoding — keep the raw segment
  }
  if (!name) name = `answer_${Math.random().toString(36).slice(2, 10)}`;
  // Local cache path only — sanitised + randomised so two files can't clobber each other.
  const dest = `${FileSystem.cacheDirectory}sv-reupload-${Math.random()
    .toString(36)
    .slice(2, 8)}-${name.replace(/[^\w.-]+/g, '_')}`;
  const res = await FileSystem.downloadAsync(url, dest);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Couldn't fetch your uploaded file (HTTP ${res.status})`);
  }
  const info = await FileSystem.getInfoAsync(res.uri);
  const sizeBytes = info.exists ? info.size : undefined;
  const file: PickedFile = { name, uri: res.uri, size: formatSize(sizeBytes), sizeBytes };
  cache.set(url, file);
  return file;
};

export type AttachSource = 'camera' | 'gallery' | 'files';

/**
 * Launch a single picker source (camera / gallery / files); calls onPicked on
 * success. The CHOOSER UI lives in the screen (a cross-platform bottom sheet) —
 * we deliberately don't use a multi-button native Alert here, because Android
 * drops extra same-style buttons (only one of camera/gallery/files would show).
 * `guard` wraps the picker so the app-background it causes isn't flagged by the
 * proctoring monitor (pass proctor.runTrusted; defaults to a no-op wrapper).
 */
export const pickAttachment = (
  source: AttachSource,
  onPicked: (file: PickedFile) => void,
  guard: <V>(fn: () => Promise<V>) => Promise<V> = (fn) => fn(),
): void => {
  let fn: () => Promise<PickedFile | null>;
  switch (source) {
    case 'camera':
      fn = takePhoto; // → ImagePicker.launchCameraAsync
      break;
    case 'gallery':
      fn = pickImage; // → ImagePicker.launchImageLibraryAsync
      break;
    default:
      fn = pickDocument; // → DocumentPicker.getDocumentAsync
  }
  logger.info(`[subjective] opening ${source} picker`);
  void guard(fn)
    .then((f) => f && onPicked(f))
    .catch((err) => {
      // Surfaces the real native error (e.g. missing permission in the build) in the
      // dev log; a generic toast keeps the student unblocked.
      logger.error(`[subjective] ${source} picker failed`, err);
      showToast('Couldn’t open the camera or files. Please try again.');
    });
};
