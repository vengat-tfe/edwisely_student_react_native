// Real native file pickers for project submissions — works on iOS + Android.
// Presents a chooser (camera / gallery / files); resolves ProjFiles. No upload
// API — the picked files' local uris are just held in state. Enforces the step's
// allowed formats + size cap (and how many more files still fit) so an invalid file
// is rejected before it's attached. Gallery and Files allow picking SEVERAL files in
// one go (#21) — previously every file needed its own trip through the picker.
import { Alert, AppState, Linking, Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import { showAlert, showConfirm } from '@core/utils';

import type { ProjFile } from './types';

export interface AttachLimits {
  /** Allowed extensions (no dot), e.g. ['pdf','md']. Empty = any. */
  formats?: string[];
  /** Max size in MB. 0/undefined = no cap. */
  maxMB?: number;
  /** How many more files may be attached (the free slots). Defaults to 1. */
  maxCount?: number;
}

const IMG_FORMATS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif'];

/** The BACKEND's size format — binary units (1 KB = 1024 B, 1 MB = 1024² B), up to two
 *  decimals, trailing zeros dropped: "8.73 KB", "252.03 KB", "2.13 MB" (what get_project_details
 *  returns for every attachment). A just-picked file used to be shown in decimal, rounded
 *  units ("2 KB", "2.2 MB"), so the SAME file's size visibly changed the moment it was
 *  uploaded and came back from the API (ISS_99). One format end to end now — the card, the
 *  upload progress line and the per-file limit check all use it. (Supersedes #024's decimal
 *  choice, which matched the OS file manager but never matched the backend.) */
const KB = 1024;
const MB = 1024 * 1024;
const upTo2 = (n: number): string => String(Math.round(n * 100) / 100);
export const toSize = (bytes?: number | null): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < KB) return `${bytes} B`;
  if (bytes < MB) return `${upTo2(bytes / KB)} KB`;
  return `${upTo2(bytes / MB)} MB`;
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
  // Same binary MB as the display above (and the backend), so the number in the error
  // matches the number shown on the file.
  if (maxMB > 0 && bytes && bytes > maxMB * MB) {
    return `File is too large — the limit for this step is ${maxMB} MB.`;
  }
  return null;
};

interface Picked {
  name: string;
  uri: string;
  bytes?: number | null;
}

const slotsOf = (limits?: AttachLimits): number => Math.max(1, limits?.maxCount ?? 1);

/** Validate a picked batch: keep the valid files (up to the free slots) and explain
 *  everything that was skipped in ONE dialog rather than a popup per file. */
const accept = (items: Picked[], limits?: AttachLimits): ProjFile[] => {
  const max = slotsOf(limits);
  const ok: ProjFile[] = [];
  const skipped: { name: string; why: string }[] = [];
  items.forEach((it) => {
    const err = violation(it.name, it.bytes, limits);
    if (err) skipped.push({ name: it.name, why: err });
    else if (ok.length >= max)
      skipped.push({
        name: it.name,
        why: `only ${max} more file${max === 1 ? '' : 's'} can be attached to this step.`,
      });
    else ok.push({ name: it.name, uri: it.uri, size: toSize(it.bytes) });
  });
  if (skipped.length === 1 && items.length === 1) {
    showAlert(skipped[0]!.why, undefined, "Can't attach this file");
  } else if (skipped.length > 0) {
    showAlert(
      skipped.map((s) => `• ${s.name} — ${s.why}`).join('\n'),
      undefined,
      ok.length > 0 ? 'Some files weren’t attached' : "Can't attach these files",
    );
  }
  return ok;
};

interface PermResult {
  granted: boolean;
  canAskAgain: boolean;
}

/**
 * Ask for camera / photo-library access; when it's denied, don't dead-end (ISS_124 — the
 * student was left on a dimmed screen with no way forward). Explain it in the shared dialog:
 *   • still askable → "Allow access" asks again;
 *   • blocked ("Don't allow" / "Don't ask again") → "Open Settings"; when the student comes
 *     back to the app the permission is re-checked and, if now granted, we carry straight
 *     on to the camera / gallery.
 * "Back" (or a denial that sticks) returns them to the attach chooser to try again or pick
 * another way. Resolves true only once access is granted.
 * ⚠️ PLATFORM: on iOS, changing a privacy permission in Settings restarts the app, so the
 * automatic "carry on" after Settings is Android-only — on iOS the student reopens the app
 * and taps Take a photo again (the permission is then already granted).
 */
const ensureAccess = (
  kind: 'camera' | 'photos',
  request: () => Promise<PermResult>,
  check: () => Promise<PermResult>,
  reopenChooser: () => void,
): Promise<boolean> =>
  request().then((first) => {
    if (first.granted) return true;
    return new Promise<boolean>((resolve) => {
      const giveUp = (): void => {
        resolve(false);
        reopenChooser();
      };
      const explain = (res: PermResult): void => {
        const thing = kind === 'camera' ? 'camera' : 'photos';
        showConfirm({
          title: kind === 'camera' ? 'Camera access needed' : 'Photos access needed',
          message: res.canAskAgain
            ? `Allow ${thing} access to ${kind === 'camera' ? 'take a photo of' : 'attach an image to'} your submission.`
            : `${kind === 'camera' ? 'Camera' : 'Photos'} access is turned off for this app. Open Settings, enable ${thing}${Platform.OS === 'ios' ? '' : ' permission'}, then come back to continue.`,
          confirmText: res.canAskAgain ? 'Allow access' : 'Open Settings',
          cancelText: 'Back',
          onCancel: giveUp,
          onConfirm: () => {
            if (res.canAskAgain) {
              void request()
                .then((again) => (again.granted ? resolve(true) : explain(again)))
                .catch(giveUp);
              return;
            }
            // Re-check when the student returns from Settings.
            const sub = AppState.addEventListener('change', (state) => {
              if (state !== 'active') return;
              sub.remove();
              void check()
                .then((now) => (now.granted ? resolve(true) : giveUp()))
                .catch(giveUp);
            });
            Linking.openSettings().catch(() => {
              sub.remove();
              giveUp();
            });
          },
        });
      };
      explain(first);
    });
  });

const takePhoto = async (reopenChooser: () => void): Promise<Picked[]> => {
  const ok = await ensureAccess(
    'camera',
    ImagePicker.requestCameraPermissionsAsync,
    ImagePicker.getCameraPermissionsAsync,
    reopenChooser,
  );
  if (!ok) return [];
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
  const a = res.assets?.[0];
  if (res.canceled || !a) return [];
  return [
    { name: a.fileName ?? `photo_${a.assetId ?? Date.now()}.jpg`, uri: a.uri, bytes: a.fileSize },
  ];
};

const pickImages = async (
  limits: AttachLimits | undefined,
  reopenChooser: () => void,
): Promise<Picked[]> => {
  const ok = await ensureAccess(
    'photos',
    () => ImagePicker.requestMediaLibraryPermissionsAsync(),
    () => ImagePicker.getMediaLibraryPermissionsAsync(),
    reopenChooser,
  );
  if (!ok) return [];
  const max = slotsOf(limits);
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.7,
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
  });
  if (res.canceled) return [];
  return (res.assets ?? []).map((a, i) => ({
    name: a.fileName ?? `image_${a.assetId ?? Date.now()}_${i + 1}.jpg`,
    uri: a.uri,
    bytes: a.fileSize,
  }));
};

const pickDocuments = async (limits?: AttachLimits): Promise<Picked[]> => {
  const res = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: slotsOf(limits) > 1,
  });
  if (res.canceled) return [];
  return (res.assets ?? []).map((a) => ({ name: a.name, uri: a.uri, bytes: a.size }));
};

/** Largest image (after compression) the Written Response will embed. The image travels
 *  INSIDE the response HTML as a base64 data URI (there's no editor-image upload endpoint),
 *  so a full-resolution photo would bloat the submission; past this the student is told to
 *  attach it as a file instead. */
const EDITOR_IMG_MAX_BYTES = 2 * MB;

/**
 * ISS_26: image for the Written Response editor's Image tool. Camera or gallery → a
 * JPEG-compressed data URI the shared editor inlines into the HTML (so it renders the same
 * on web, mobile and the faculty view without any extra request). Resolves null when the
 * student cancels, permission is refused, or the image is too large.
 */
export const pickEditorImage = (): Promise<string | null> =>
  new Promise<string | null>((resolve) => {
    let settled = false;
    const done = (v: string | null): void => {
      if (settled) return;
      settled = true;
      resolve(v);
    };
    const launch = async (source: 'camera' | 'gallery'): Promise<void> => {
      const ok = await ensureAccess(
        source === 'camera' ? 'camera' : 'photos',
        source === 'camera'
          ? ImagePicker.requestCameraPermissionsAsync
          : () => ImagePicker.requestMediaLibraryPermissionsAsync(),
        source === 'camera'
          ? ImagePicker.getCameraPermissionsAsync
          : () => ImagePicker.getMediaLibraryPermissionsAsync(),
        () => undefined,
      );
      if (!ok) return done(null);
      const opts: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        quality: 0.5,
        base64: true,
        exif: false,
      };
      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(opts)
          : await ImagePicker.launchImageLibraryAsync(opts);
      const a = res.assets?.[0];
      if (res.canceled || !a?.base64) return done(null);
      // base64 is 4/3 of the bytes it encodes.
      const bytes = Math.floor((a.base64.length * 3) / 4);
      if (bytes > EDITOR_IMG_MAX_BYTES) {
        showAlert(
          `This image is ${toSize(bytes)} — too large to place in the response (max ${toSize(EDITOR_IMG_MAX_BYTES)}). Attach it as a file instead.`,
          undefined,
          'Image too large',
        );
        return done(null);
      }
      done(`data:${a.mimeType || 'image/jpeg'};base64,${a.base64}`);
    };
    const run = (source: 'camera' | 'gallery'): void => {
      launch(source).catch(() => done(null));
    };
    // Same native multi-button chooser as "Attach files" (the shared dialog has 1–2 buttons).
    Alert.alert(
      'Insert image',
      'Add an image to your written response.',
      [
        { text: 'Take a photo', onPress: () => run('camera') },
        { text: 'Choose from gallery', onPress: () => run('gallery') },
        { text: 'Cancel', style: 'cancel', onPress: () => done(null) },
      ],
      // Android: tapping outside dismisses the alert without a button press.
      { cancelable: true, onDismiss: () => done(null) },
    );
  });

/** Presents the attach chooser; calls onPicked with every valid file from the pick.
 *  Camera/gallery options are only offered when the step allows an image format. */
export const promptAttach = (
  onPicked: (files: ProjFile[]) => void,
  limits?: AttachLimits,
): void => {
  const run = (fn: () => Promise<Picked[]>): void => {
    void fn()
      .then((items) => {
        const ok = accept(items, limits);
        if (ok.length > 0) onPicked(ok);
      })
      .catch(() => undefined);
  };
  const formats = (limits?.formats ?? []).map((f) => f.toLowerCase());
  const allowsImage = formats.length === 0 || formats.some((f) => IMG_FORMATS.includes(f));
  const many = slotsOf(limits) > 1;
  // Back from a permission prompt → show this chooser again ("return back to take the photo").
  const reopen = (): void => promptAttach(onPicked, limits);

  const buttons: { text: string; onPress?: () => void; style?: 'cancel' }[] = [];
  if (allowsImage) {
    buttons.push({ text: 'Take a photo', onPress: () => run(() => takePhoto(reopen)) });
    buttons.push({
      text: many ? 'Choose from gallery (multiple)' : 'Choose from gallery',
      onPress: () => run(() => pickImages(limits, reopen)),
    });
  }
  buttons.push({
    text: many ? 'Browse files (multiple)' : 'Browse files',
    onPress: () => run(() => pickDocuments(limits)),
  });
  buttons.push({ text: 'Cancel', style: 'cancel' });

  // A multi-button chooser needs the native Alert (the shared dialog only has 1–2
  // buttons). All validation / permission messages go through the shared showAlert.
  Alert.alert('Attach files', 'Choose how to add your submission.', buttons);
};
