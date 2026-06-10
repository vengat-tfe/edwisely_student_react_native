// Real native file pickers for project submissions — works on iOS + Android.
// Presents a chooser (camera / gallery / files); resolves a ProjFile. No upload
// API — the picked file's local uri is just held in state.
import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import type { ProjFile } from './types';

const toSize = (bytes?: number | null): string =>
  bytes && bytes > 0 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : '—';

const takePhoto = async (): Promise<ProjFile | null> => {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Camera permission needed', 'Enable camera access to capture your submission.');
    return null;
  }
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return {
    name: a.fileName ?? `photo_${a.assetId ?? 'capture'}.jpg`,
    uri: a.uri,
    size: toSize(a.fileSize),
  };
};

const pickImage = async (): Promise<ProjFile | null> => {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Photos permission needed', 'Enable photo access to attach an image.');
    return null;
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return {
    name: a.fileName ?? `image_${a.assetId ?? 'pick'}.jpg`,
    uri: a.uri,
    size: toSize(a.fileSize),
  };
};

const pickDocument = async (): Promise<ProjFile | null> => {
  const res = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return { name: a.name, uri: a.uri, size: toSize(a.size) };
};

/** Presents the attach chooser; calls onPicked on a successful pick. */
export const promptAttach = (onPicked: (file: ProjFile) => void): void => {
  const run = (fn: () => Promise<ProjFile | null>): void => {
    void fn().then((f) => f && onPicked(f));
  };
  Alert.alert('Attach a file', 'Choose how to add your submission.', [
    { text: 'Take a photo', onPress: () => run(takePhoto) },
    { text: 'Choose from gallery', onPress: () => run(pickImage) },
    { text: 'Browse files', onPress: () => run(pickDocument) },
    { text: 'Cancel', style: 'cancel' },
  ]);
};
