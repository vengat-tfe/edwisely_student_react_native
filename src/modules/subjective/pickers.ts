// Real native attachment pickers for the subjective test: camera capture,
// photo library, and document files. Presents a chooser and resolves a PickedFile.
import { Alert, Linking } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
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
    name: a.fileName ?? `photo_${a.assetId ?? 'capture'}.jpg`,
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
    name: a.fileName ?? `image_${a.assetId ?? 'pick'}.jpg`,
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
