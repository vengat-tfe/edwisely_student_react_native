// Real native attachment pickers for the subjective test: camera capture,
// photo library, and document files. Presents a chooser and resolves a PickedFile.
import { Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

export interface PickedFile {
  name: string;
  uri: string;
  sizeMB: string;
}

const toMB = (bytes?: number | null): string =>
  bytes && bytes > 0 ? (bytes / (1024 * 1024)).toFixed(1) : '—';

const takePhoto = async (): Promise<PickedFile | null> => {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Camera permission needed', 'Enable camera access to photograph your answer.');
    return null;
  }
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
  const a = res.assets?.[0];
  if (res.canceled || !a) return null;
  return {
    name: a.fileName ?? `photo_${a.assetId ?? 'capture'}.jpg`,
    uri: a.uri,
    sizeMB: toMB(a.fileSize),
  };
};

const pickImage = async (): Promise<PickedFile | null> => {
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
    sizeMB: toMB(a.fileSize),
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
  return { name: a.name, uri: a.uri, sizeMB: toMB(a.size) };
};

/**
 * Presents the attach chooser (camera / gallery / files); calls onPicked on success.
 * `guard` wraps each picker so the app-background it causes isn't flagged by the
 * proctoring monitor (pass proctor.runTrusted; defaults to a no-op wrapper).
 */
export const promptAttach = (
  onPicked: (file: PickedFile) => void,
  guard: <V>(fn: () => Promise<V>) => Promise<V> = (fn) => fn(),
): void => {
  const run = (fn: () => Promise<PickedFile | null>): void => {
    void guard(fn).then((f) => f && onPicked(f));
  };
  Alert.alert('Add answer scan', 'Choose how to attach your handwritten answer.', [
    { text: 'Take a photo', onPress: () => run(takePhoto) },
    { text: 'Choose from gallery', onPress: () => run(pickImage) },
    { text: 'Browse files', onPress: () => run(pickDocument) },
    { text: 'Cancel', style: 'cancel' },
  ]);
};
