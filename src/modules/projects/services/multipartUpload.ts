// Checkpoint submission via direct-to-S3 MULTIPART upload (MULTIPART_UPLOAD_FRONTEND_HANDOFF).
//
// The legacy /submit_checkpoint streamed every file's bytes THROUGH the backend and failed in
// production (ClientDisconnected on slow mobile networks / proxy body limits). Now:
//   1. initiate  — JSON metadata → backend starts one S3 multipart upload per NEW file and
//                  returns a presigned PUT URL per part (part_size = 10 MiB).
//   2. upload    — each part is PUT straight from the device to S3: native streaming upload,
//                  NO auth header, NO axios (it would add auth/baseURL and break the signature).
//                  The ETag of every part is collected with its part_number.
//   3. complete  — JSON { uploaded_files (+ETags), kept_attachments, abstract } → backend
//                  finalises the uploads and writes the submission row.
//   on failure after initiate → abort (best-effort) so orphaned S3 parts aren't billed.
//
// React Native specifics (the handoff's code is for the web app):
//   • Files restored from the previous submission (remote https URLs) are NOT re-uploaded —
//     they go back as `kept_attachments`. Only newly picked (local file://) files upload.
//   • Single-part files (≤ part_size, the common case) stream from disk with
//     FileSystem.createUploadTask — the bytes never enter JS memory, and it reports progress.
//   • Multi-part files: one part at a time is read (base64 slice) into a temp file and
//     uploaded, so only a single ~10 MiB chunk is ever held in memory.
//   ⚠️ PLATFORM: both paths use expo-file-system's native uploader (NSURLSession on iOS,
//     OkHttp on Android) — same behaviour on both.
import * as FileSystem from 'expo-file-system';

import { ApiError } from '@core/api';

import { guessMime, projectsApi } from './projectsApi';
import type {
  RawKeptAttachment,
  RawMultipartFile,
  RawMultipartUploadedFile,
  RawSubmitResult,
} from './rawTypes';
import type { ProjFile } from '../types';

const MAX_PART_ATTEMPTS = 3;
const RETRY_BASE_MS = 800;
const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const isRemote = (uri?: string): boolean => /^https?:\/\//i.test(uri ?? '');

/** Upload progress: bytes sent so far out of the total for all NEW files. */
export type UploadProgress = (sentBytes: number, totalBytes: number) => void;

/** No bytes have gone out for this long while a part is being sent → the connection is slow or
 *  has dropped. Only the network PUT is watched, not the local chunk copy between parts. */
const STALL_MS = 6000;

/** These endpoints return `status` as a STRING over HTTP 200 ("200" | "400" | "500"), which the
 *  shared client treats as success — so check it here and surface the backend's message
 *  (e.g. "'x.mp4' exceeds the 10 MB per-file limit for this checkpoint."). */
const ensureOk = <T>(
  env: { status?: unknown; message?: string; data?: T } | undefined,
  fallback: string,
): T => {
  if (String(env?.status ?? '') !== '200' || env?.data === undefined) {
    throw new ApiError({
      kind: 'validation',
      messageKey: 'errors.validation',
      details: env?.message?.trim() || fallback,
    });
  }
  return env.data;
};

const uploadFailed = (name: string): ApiError =>
  new ApiError({
    kind: 'network',
    messageKey: 'errors.network',
    details: `Couldn't upload “${name}”. Check your connection and try again.`,
  });

/** Case-insensitive response header lookup (iOS/Android differ in key casing). */
const headerOf = (
  headers: Record<string, string> | undefined,
  name: string,
): string | undefined => {
  const k = Object.keys(headers ?? {}).find((h) => h.toLowerCase() === name.toLowerCase());
  return k ? headers?.[k] : undefined;
};

/** PUT one file (or one temp chunk file) to its presigned S3 URL and return the part's ETag,
 *  verbatim (quotes included). Retried — re-PUTting the same part to the same URL is safe. */
const putPart = async (
  url: string,
  fileUri: string,
  onSent: (bytes: number) => void,
  onStallChange?: (stalled: boolean) => void,
): Promise<string> => {
  let lastErr: unknown;
  // onStallChange(true) once per stall; bytes flowing again → onStallChange(false). Kept across
  // retries, so a retry that gets going clears a stall raised by the attempt before it.
  let stalled = false;
  for (let attempt = 1; attempt <= MAX_PART_ATTEMPTS; attempt++) {
    let lastSentAt = Date.now();
    const watchdog = setInterval(() => {
      if (!stalled && Date.now() - lastSentAt >= STALL_MS) {
        stalled = true;
        onStallChange?.(true);
      }
    }, 1000);
    try {
      const task = FileSystem.createUploadTask(
        url,
        fileUri,
        {
          httpMethod: 'PUT',
          uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
          // No Authorization / Content-Type: the presigned URL's signature must stand as-is.
          headers: {},
        },
        (p) => {
          lastSentAt = Date.now();
          if (stalled) {
            stalled = false;
            onStallChange?.(false);
          }
          onSent(p.totalBytesSent);
        },
      );
      const res = await task.uploadAsync();
      if (!res) throw new Error('Upload cancelled');
      if (res.status < 200 || res.status >= 300) throw new Error(`S3 part failed: ${res.status}`);
      const etag = headerOf(res.headers, 'etag');
      // No ETag = bucket CORS/expose config issue (backend) — retrying won't help, but the
      // loop is cheap and keeps the error path uniform.
      if (!etag) throw new Error('S3 did not return an ETag');
      return etag;
    } catch (e) {
      lastErr = e;
      onSent(0);
      if (attempt < MAX_PART_ATTEMPTS) await delay(RETRY_BASE_MS * attempt);
    } finally {
      clearInterval(watchdog);
    }
  }
  throw lastErr;
};

/** Write bytes [offset, offset+length) of `fileUri` to a temp file and return its uri. */
const sliceToTempFile = async (
  fileUri: string,
  offset: number,
  length: number,
): Promise<string> => {
  const b64 = await FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.Base64,
    position: offset,
    length,
  });
  const tmp = `${FileSystem.cacheDirectory ?? ''}mpu_${Date.now()}_${offset}.part`;
  await FileSystem.writeAsStringAsync(tmp, b64, { encoding: FileSystem.EncodingType.Base64 });
  return tmp;
};

interface LocalFile {
  file: ProjFile;
  uri: string;
  bytes: number;
}

/** Upload every needed part of every initiated file; return complete()'s `uploaded_files`. */
const uploadParts = async (
  locals: LocalFile[],
  initiated: RawMultipartFile[],
  partSize: number,
  onProgress?: UploadProgress,
  onStallChange?: (stalled: boolean) => void,
): Promise<RawMultipartUploadedFile[]> => {
  const totalBytes = locals.reduce((n, f) => n + f.bytes, 0);
  let doneBytes = 0;
  const out: RawMultipartUploadedFile[] = [];

  for (const meta of initiated) {
    const local = locals[meta.index];
    if (!local) throw uploadFailed(meta.file_name);
    const size = meta.part_size > 0 ? meta.part_size : partSize;
    // initiate presigns enough parts for the checkpoint's MAX size — use only what this
    // file needs and ignore the rest.
    const needed = Math.max(1, Math.ceil(local.bytes / size));
    if (meta.parts.length < needed) throw uploadFailed(local.file.name);
    const parts: RawMultipartUploadedFile['parts'] = [];

    for (let p = 1; p <= needed; p++) {
      // Pair the URL with ITS part_number (not array position).
      const presigned = meta.parts.find((x) => x.part_number === p)?.url;
      if (!presigned) throw uploadFailed(local.file.name);
      const offset = (p - 1) * size;
      const length = Math.min(size, local.bytes - offset);
      // A single-part file streams straight from its own path — no copy, no JS memory.
      const src = needed === 1 ? local.uri : await sliceToTempFile(local.uri, offset, length);
      try {
        const etag = await putPart(
          presigned,
          src,
          (sent) => onProgress?.(doneBytes + Math.min(sent, length), totalBytes),
          onStallChange,
        );
        parts.push({ part_number: p, etag });
      } catch {
        throw uploadFailed(local.file.name);
      } finally {
        if (src !== local.uri)
          await FileSystem.deleteAsync(src, { idempotent: true }).catch(() => undefined);
      }
      doneBytes += length;
      onProgress?.(doneBytes, totalBytes);
    }

    out.push({
      key: meta.key,
      upload_id: meta.upload_id,
      file_name: meta.file_name,
      file_size: meta.file_size,
      parts,
    });
  }
  return out;
};

/**
 * Full checkpoint submission. `files` is the submission's attachment list as shown on the
 * Submit screen: remote entries (kept from the previous submission) are sent as
 * kept_attachments; local entries (just picked) are uploaded via multipart.
 * Throws an ApiError carrying a user-facing message on any business / network failure.
 */
export const submitCheckpointMultipart = async (args: {
  projectId: number | string;
  checkpointId: number | string;
  title: string | null;
  abstract: string;
  files: ProjFile[];
  onProgress?: UploadProgress;
  /** true when the upload stops moving for a while (slow or unstable connection), false once
   *  bytes are flowing again. */
  onStallChange?: (stalled: boolean) => void;
  /** Called once the bytes are up and the backend is finalising. */
  onFinishing?: () => void;
}): Promise<RawSubmitResult> => {
  const projectId = Number(args.projectId);
  const checkpointId = Number(args.checkpointId);

  const keptAttachments: RawKeptAttachment[] = args.files
    .filter((f) => isRemote(f.uri))
    .map((f) => ({ url: f.uri as string, file_name: f.name, file_size: f.size || null }));

  // Real byte sizes for the new files (the picker's display size is rounded text).
  const locals: LocalFile[] = [];
  for (const f of args.files.filter((x) => x.uri && !isRemote(x.uri))) {
    const info = await FileSystem.getInfoAsync(f.uri as string).catch(() => null);
    if (!info?.exists || !('size' in info) || !(info.size > 0)) {
      throw new ApiError({
        kind: 'validation',
        messageKey: 'errors.validation',
        details: `“${f.name}” can't be read from this device. Remove it and attach it again.`,
      });
    }
    locals.push({ file: f, uri: f.uri as string, bytes: info.size });
  }

  const complete = (uploaded: RawMultipartUploadedFile[]): Promise<RawSubmitResult> =>
    projectsApi
      .completeMultipart({
        academic_project_id: projectId,
        checkpoint_id: checkpointId,
        title: args.title,
        abstract: args.abstract,
        kept_attachments: keptAttachments,
        uploaded_files: uploaded,
      })
      .then((env) => ensureOk(env, 'Submission failed. Please try again.'));

  // Nothing new to upload (text only, and/or only kept files): initiate rejects an empty
  // files_meta, so go straight to complete with no uploaded_files.
  // NOTE: assumes complete accepts uploaded_files: [] — confirm with backend.
  if (locals.length === 0) {
    args.onFinishing?.();
    return complete([]);
  }

  // 1. initiate
  const init = ensureOk(
    await projectsApi.initiateMultipart({
      academic_project_id: projectId,
      checkpoint_id: checkpointId,
      files_meta: locals.map((l) => ({
        file_name: l.file.name,
        file_size: l.bytes,
        content_type: guessMime(l.file.name),
      })),
    }),
    'Could not start the upload. Please try again.',
  );

  try {
    // 2. bytes → S3, 3. complete
    const uploaded = await uploadParts(
      locals,
      init.files,
      init.part_size,
      args.onProgress,
      args.onStallChange,
    );
    args.onFinishing?.();
    return await complete(uploaded);
  } catch (e) {
    // Best-effort cleanup of every upload initiate opened; its own failure is irrelevant.
    await projectsApi
      .abortMultipart(init.files.map((f) => ({ key: f.key, upload_id: f.upload_id })))
      .catch(() => undefined);
    throw e;
  }
};
