// Single-file picker for task submissions — works on iOS + Android via
// expo-document-picker. Restricted to image / PDF / Word docs; returns the full
// asset (uri + name + mimeType) so it can be uploaded as multipart, matching the
// pattern already used for attendance regularization proof attachments.
import * as DocumentPicker from 'expo-document-picker';

export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
}

const ALLOWED = [
  'image/*',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

/** Opens the native picker (single file); calls onPicked with the asset. */
export const pickTaskSubmission = (onPicked: (file: PickedFile) => void): void => {
  void DocumentPicker.getDocumentAsync({
    type: ALLOWED,
    copyToCacheDirectory: true,
    multiple: false,
  }).then((res) => {
    const a = res.assets?.[0];
    if (res.canceled || !a) return;
    onPicked({ uri: a.uri, name: a.name, mimeType: a.mimeType ?? 'application/octet-stream' });
  });
};
