// Reading a data file off the phone, and handing one back.
//
// ⚠️ PLATFORM: the prototype used a hidden `<input type="file">` and a browser `FileReader`;
// neither exists in RN. Both directions go through the app's cross-platform native paths:
// `expo-document-picker` to choose a file and `expo-file-system` to read it as UTF-8 text.
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';

import { logger } from '@core/utils';

import { MAX_FILE_BYTES, UPLOAD_MIME } from '../constants';
import { fmtBytes } from '../utils';

export interface PickedFile {
  name: string;
  content: string;
}

export type PickOutcome =
  | { ok: true; file: PickedFile }
  | { ok: false; cancelled: true }
  | { ok: false; cancelled: false; error: string };

/** Only characters the engines accept in a file name (prototype's own sanitiser). */
const safeName = (name: string): string => name.replace(/[^\w.-]/g, '_');

/**
 * Pick a text file and read it. Enforces the design's 1 MB ceiling and reports WHY a file was
 * rejected, in the design's own wording, rather than failing silently.
 */
export const pickTextFile = async (): Promise<PickOutcome> => {
  try {
    const res = await DocumentPicker.getDocumentAsync({
      type: [...UPLOAD_MIME],
      copyToCacheDirectory: true,
      multiple: false,
    });
    const asset = res.assets?.[0];
    if (res.canceled || !asset) return { ok: false, cancelled: true };

    const size = asset.size ?? 0;
    if (size > MAX_FILE_BYTES) {
      return {
        ok: false,
        cancelled: false,
        error: `${asset.name} is ${fmtBytes(size)}. Files up to 1 MB can be added.`,
      };
    }

    const content = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    // A file that slipped past the size check (some providers report size 0) is caught here.
    if (content.length > MAX_FILE_BYTES) {
      return {
        ok: false,
        cancelled: false,
        error: `${asset.name} is ${fmtBytes(content.length)}. Files up to 1 MB can be added.`,
      };
    }
    return { ok: true, file: { name: safeName(asset.name), content } };
  } catch (err) {
    logger.error(err, { at: '[playground] file picker' });
    return {
      ok: false,
      cancelled: false,
      error: 'Couldn’t read that file. Please try another one.',
    };
  }
};
