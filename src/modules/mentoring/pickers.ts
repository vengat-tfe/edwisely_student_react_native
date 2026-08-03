// Single-file picker for task submissions — works on iOS + Android via
// expo-document-picker. Restricted to image / PDF / Word docs; returns the full
// asset (uri + name + mimeType) so it can be uploaded as multipart, matching the
// pattern already used for attendance regularization proof attachments.
import * as DocumentPicker from 'expo-document-picker';

import { showToast } from '@core/utils';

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

// Matches StudentmentoringBE's real upload cap for /tasks/{id}/attachments — a
// file over this limit would otherwise upload right up to the point the
// backend rejects the whole request, with no friendly message.
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const formatMb = (bytes: number): string => (bytes / (1024 * 1024)).toFixed(1);

/** Opens the native picker (single file); calls onPicked with the asset. */
export const pickTaskSubmission = (onPicked: (file: PickedFile) => void): void => {
  void DocumentPicker.getDocumentAsync({
    type: ALLOWED,
    copyToCacheDirectory: true,
    multiple: false,
  }).then((res) => {
    const a = res.assets?.[0];
    if (res.canceled || !a) return;
    if (a.size != null && a.size > MAX_FILE_SIZE_BYTES) {
      showToast(`This file is ${formatMb(a.size)}MB — the limit is 10MB.`);
      return;
    }
    onPicked({ uri: a.uri, name: a.name, mimeType: a.mimeType ?? 'application/octet-stream' });
  });
};
