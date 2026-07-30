// Real native file pickers for project submissions — works on iOS + Android.
// Presents a chooser (camera / gallery / files); resolves a ProjFile. No upload
// API — the picked file's local uri is just held in state. Enforces the step's
// allowed formats + size cap so an invalid file is rejected before it's attached.
import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import type { ProjFile } from './types';

export interface AttachLimits {
  /** Allowed extensions (no dot), e.g. ['pdf','md']. Empty = any. */
  formats?: string[];
  /** Max size in MB. 0/undefined = no cap. */
  maxMB?: number;
}

const IMG_FORMATS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif'];

/** Decimal units (1 MB = 1,000,000 B) — the same convention iOS Files, Android's file
 *  manager and the backend use. Dividing by 1024² instead showed a 5.08 MB pick as
 *  "4.81 MB", which read as the app corrupting the upload (#024). */
const MB = 1e6;
const toSize = (bytes?: number | null): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1000)} KB`;
  // ONE decimal, matching what iOS Files / Android's file manager print — 1,150,000 B is
  // "1.2 MB" there, and showing "1.15 MB" read as a mismatch even though it's the same
  // number.
  return `${(bytes / MB).toFixed(1)} MB`;
};

const extOf = (name?: string | null): string => ((name ?? '').split('.').pop() || '').toLowerCase();

/** Returns an error message if the picked file violates the step limits, else null. */
const violation = (
  name: string,
  bytes: number | null | undefined,
  limits?: AttachLimits,
): string | null => {
  const formats = (limits?.formats ?? []).map((f) => f.toLowerCase()).filter(Boolean);
  if (formats.length > 0 && !formats.includes(extOf(name))) {
    return `This step accepts ${formats.map((f) => '.' + f).join(', ')} only.`;
  }
  const maxMB = limits?.maxMB ?? 0;
  // Same decimal MB as the display above, so the number in the error matches the number
  // shown on the file.
  if (maxMB > 0 && bytes && bytes > maxMB * MB) {
    return `File is too large — the limit for this step is ${maxMB} MB.`;
  }
  return null;
};

const finalize = (
  name: string,
  uri: string,
  bytes: number | null | undefined,
  limits?: AttachLimits,
): ProjFile | null => {
  const err = violation(name, bytes, limits);
  if (err) {
    Alert.alert("Can't attach this file", err);
    return null;
  }
  return { name, uri, size: toSize(bytes) };
};

const takePhoto = async (limits?: AttachLimits): Promise<ProjFile | null> => {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Camera permission needed', 'Enable camera access to capture your submission.');
    return null;
  }
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return finalize(a.fileName ?? `photo_${a.assetId ?? 'capture'}.jpg`, a.uri, a.fileSize, limits);
};

const pickImage = async (limits?: AttachLimits): Promise<ProjFile | null> => {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Photos permission needed', 'Enable photo access to attach an image.');
    return null;
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return finalize(a.fileName ?? `image_${a.assetId ?? 'pick'}.jpg`, a.uri, a.fileSize, limits);
};

const pickDocument = async (limits?: AttachLimits): Promise<ProjFile | null> => {
  const res = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return finalize(a.name, a.uri, a.size, limits);
};

/** Presents the attach chooser; calls onPicked on a successful, valid pick. Camera/
 *  gallery options are only offered when the step allows an image format. */
export const promptAttach = (onPicked: (file: ProjFile) => void, limits?: AttachLimits): void => {
  const run = (fn: () => Promise<ProjFile | null>): void => {
    void fn().then((f) => f && onPicked(f));
  };
  const formats = (limits?.formats ?? []).map((f) => f.toLowerCase());
  const allowsImage = formats.length === 0 || formats.some((f) => IMG_FORMATS.includes(f));

  const buttons: { text: string; onPress?: () => void; style?: 'cancel' }[] = [];
  if (allowsImage) {
    buttons.push({ text: 'Take a photo', onPress: () => run(() => takePhoto(limits)) });
    buttons.push({ text: 'Choose from gallery', onPress: () => run(() => pickImage(limits)) });
  }
  buttons.push({ text: 'Browse files', onPress: () => run(() => pickDocument(limits)) });
  buttons.push({ text: 'Cancel', style: 'cancel' });

  Alert.alert('Attach a file', 'Choose how to add your submission.', buttons);
};
