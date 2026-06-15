// Single-file picker for the regularization proof attachment — works on iOS +
// Android via expo-document-picker. No upload API; we keep the picked file name.
import * as DocumentPicker from 'expo-document-picker';

/** Opens the native document picker (single file); calls onPicked with the name. */
export const pickProofDocument = (onPicked: (name: string) => void): void => {
  void DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  }).then((res) => {
    const a = res.assets?.[0];
    if (res.canceled || !a) return;
    onPicked(a.name);
  });
};
