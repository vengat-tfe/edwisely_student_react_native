// Multi-file picker for the grievance form's "Supporting files". expo-document-picker
// works the same on iOS + Android.
import * as DocumentPicker from 'expo-document-picker';

import { showToast } from '@core/utils';

export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  /** Bytes — with the name, identifies a duplicate (the picker's cache URI is new every pick). */
  size?: number;
}

// Mirrors the backend's limits (student_grievance_data.py: MAX_FILES, MAX_UPLOAD_BYTES and
// ALLOWED_SUBMISSION_MIME_TYPES) so a bad file fails here with a friendly message instead of
// the whole submit being rejected with a 422.
export const MAX_FILES = 5;
export const MAX_FILE_MB = 10;
const MAX_FILE_SIZE_BYTES = MAX_FILE_MB * 1024 * 1024;
const formatMb = (bytes: number): string => (bytes / (1024 * 1024)).toFixed(1);

// ONE source of truth for the accepted formats: the native picker filter, the post-pick
// validation, the MIME type we upload with, AND the helper text under "Supporting files"
// all derive from this list, so the guidance can't drift from what's actually enforced.
// (Backend checks the multipart Content-Type against its allowlist, so it must be exact.)
const FORMATS: { ext: string[]; mime: string }[] = [
  { ext: ['png'], mime: 'image/png' },
  { ext: ['jpg', 'jpeg'], mime: 'image/jpeg' },
  { ext: ['gif'], mime: 'image/gif' },
  { ext: ['webp'], mime: 'image/webp' },
  { ext: ['heic'], mime: 'image/heic' },
  { ext: ['heif'], mime: 'image/heif' },
  { ext: ['pdf'], mime: 'application/pdf' },
  { ext: ['doc'], mime: 'application/msword' },
  {
    ext: ['docx'],
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  { ext: ['ppt'], mime: 'application/vnd.ms-powerpoint' },
  {
    ext: ['pptx'],
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  },
  { ext: ['xls'], mime: 'application/vnd.ms-excel' },
  { ext: ['xlsx'], mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
];

const ALLOWED_TYPES = FORMATS.map((f) => f.mime);

/** Shown under "Supporting files" — the exact formats the picker accepts. */
export const FORMATS_LABEL = 'JPG, PNG, GIF, WebP, HEIC, PDF, Word, Excel or PowerPoint';

const extOf = (name: string): string => (name.split('.').pop() ?? '').toLowerCase();

/** The upload MIME type for a picked file, or null when the format isn't accepted. Judged by
 *  extension first (pickers often report a vague / wrong MIME), else by a known MIME. */
const resolveMime = (name: string, mime: string | null | undefined): string | null => {
  const byExt = FORMATS.find((f) => f.ext.includes(extOf(name)));
  if (byExt) return byExt.mime;
  const byMime = FORMATS.find((f) => f.mime === mime);
  return byMime ? byMime.mime : null;
};

const sameFile = (a: PickedFile, b: PickedFile): boolean =>
  a.name.toLowerCase() === b.name.toLowerCase() && a.size === b.size;

/** Opens the native picker (multi-select); calls onPicked with the accepted assets.
 *  `attached` (the files already on the form) counts toward the MAX_FILES cap and is used to
 *  skip duplicates. */
export const pickGrievanceFiles = (
  attached: PickedFile[],
  onPicked: (files: PickedFile[]) => void,
): void => {
  const alreadyAttached = attached.length;
  if (alreadyAttached >= MAX_FILES) {
    showToast(`You can attach up to ${MAX_FILES} files.`);
    return;
  }
  void DocumentPicker.getDocumentAsync({
    type: ALLOWED_TYPES,
    copyToCacheDirectory: true,
    multiple: true,
  }).then((res) => {
    if (res.canceled || !res.assets?.length) return;
    const accepted: PickedFile[] = [];
    res.assets.forEach((a) => {
      if (a.size != null && a.size > MAX_FILE_SIZE_BYTES) {
        showToast(`${a.name} is ${formatMb(a.size)}MB — the limit is ${MAX_FILE_MB}MB.`);
        return;
      }
      const mimeType = resolveMime(a.name, a.mimeType);
      if (!mimeType) {
        showToast(`${a.name} isn’t supported. Attach ${FORMATS_LABEL}.`);
        return;
      }
      const file: PickedFile = { uri: a.uri, name: a.name, mimeType, size: a.size ?? undefined };
      if ([...attached, ...accepted].some((x) => sameFile(x, file))) {
        showToast(`${a.name} is already attached.`);
        return;
      }
      accepted.push(file);
    });
    const room = MAX_FILES - alreadyAttached;
    if (accepted.length > room) {
      showToast(`Only ${MAX_FILES} files can be attached — extra files were skipped.`);
    }
    if (accepted.length) onPicked(accepted.slice(0, room));
  });
};
