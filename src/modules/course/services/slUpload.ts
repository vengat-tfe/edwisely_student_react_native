// Self-learning uploads (handoff §16.6) — subjective files, video takes, thumbnails:
//   1. POST /pl/upload/initiate → file_id + presigned part URLs (10 MiB parts, 20 at a time)
//   2. PUT each slice straight to S3 with expo-file-system's native uploader, with the file's
//      Content-Type and no auth header (the server lists the parts itself, so no ETags)
//   3. POST /pl/upload/partUrls for parts past the first batch
//   4. POST /pl/upload/complete → FileView (idempotent; selects a video take)
//   on failure → /pl/upload/abort so the slot isn't consumed.
// Offline: like the web, an upload WAITS for the connection to come back (onWaiting reports it)
// instead of failing; only real failures use up the 5 part retries. partUrls / complete are
// retried on network failures only.
// Single-part files stream from disk; larger ones are read one slice at a time into a temp file,
// so only ~10 MiB is ever held in memory (same approach as projects/services/multipartUpload.ts).
// ⚠️ PLATFORM: both — NSURLSession on iOS, OkHttp on Android via expo-file-system.
import * as FileSystem from 'expo-file-system';

import { isOfflineError } from '@core/api';
import { getNetworkSnapshot } from '@core/hooks';

import type { SLFileView, SLUploadInit } from '../selflearn/types';
import { selfLearnApi, slIsTransient, type SLAttemptRef } from './selfLearnApi';

const MAX_PART_ATTEMPTS = 5;
/** Give up waiting for a connection after this long (the take stays on the device meanwhile). */
const MAX_OFFLINE_WAIT_MS = 10 * 60_000;
const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const online = (): boolean => getNetworkSnapshot().isConnected;

/** Resolves once the device is online; reports the wait through onWaiting. */
const waitOnline = async (onWaiting?: (waiting: boolean) => void): Promise<void> => {
  if (online()) return;
  onWaiting?.(true);
  const until = Date.now() + MAX_OFFLINE_WAIT_MS;
  try {
    while (!online()) {
      if (Date.now() > until) throw new Error('You’re offline. Reconnect and try again.');
      await delay(1000);
    }
  } finally {
    onWaiting?.(false);
  }
};

/** Retry an API step (partUrls / complete) on network failures only, waiting for a connection. */
const withNetRetry = async <R>(
  fn: () => Promise<R>,
  onWaiting?: (w: boolean) => void,
): Promise<R> => {
  for (let attempt = 1; ; attempt++) {
    await waitOnline(onWaiting);
    try {
      return await fn();
    } catch (e) {
      const network = isOfflineError(e) || (slIsTransient(e) && !online());
      if (!network || attempt >= MAX_PART_ATTEMPTS) throw e;
      await delay(Math.min(16_000, 1000 * 2 ** (attempt - 1)));
    }
  }
};

const putPart = async (
  url: string,
  fileUri: string,
  mime: string,
  onWaiting?: (waiting: boolean) => void,
): Promise<void> => {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= MAX_PART_ATTEMPTS; ) {
    await waitOnline(onWaiting);
    try {
      const res = await FileSystem.uploadAsync(url, fileUri, {
        httpMethod: 'PUT',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: { 'Content-Type': mime },
      });
      if (res.status >= 200 && res.status < 300) return;
      throw new Error(`Upload part failed (${res.status})`);
    } catch (e) {
      lastErr = e;
      // Dropped connection → wait for it without using up a retry.
      if (!online()) continue;
      // 1 s, 2 s, 4 s, 8 s (max 16 s) — the web's backoff.
      if (attempt < MAX_PART_ATTEMPTS) await delay(Math.min(16_000, 1000 * 2 ** (attempt - 1)));
      attempt++;
    }
  }
  throw lastErr;
};

const sliceToTemp = async (uri: string, offset: number, length: number): Promise<string> => {
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
    position: offset,
    length,
  });
  const tmp = `${FileSystem.cacheDirectory ?? ''}slpart_${Date.now()}_${offset}.part`;
  await FileSystem.writeAsStringAsync(tmp, b64, { encoding: FileSystem.EncodingType.Base64 });
  return tmp;
};

export const fileSize = async (uri: string): Promise<number> => {
  const info = await FileSystem.getInfoAsync(uri);
  return info.exists && 'size' in info ? (info.size ?? 0) : 0;
};

export interface SLUploadInput {
  plQuestionId: number;
  kind: 'upload' | 'sheet' | 'video_take' | 'thumbnail';
  uri: string;
  name: string;
  mime: string;
  sizeBytes?: number;
  /** complete() extras */
  durationSec?: number;
  meta?: Record<string, unknown>;
  timeSpentSec?: number;
  /** initiate() meta (e.g. a thumbnail's take_file_id) */
  initMeta?: Record<string, unknown>;
  onProgress?: (sent: number, total: number) => void;
  /** true while the upload is paused waiting for a connection. */
  onWaiting?: (waiting: boolean) => void;
}

/** Upload one local file and return the server's FileView. Throws the server error (with its
 *  `code`: file_type / file_size / file_count / duplicate_file / plagiarism …) on failure. */
export const slUpload = async (ref: SLAttemptRef, f: SLUploadInput): Promise<SLFileView> => {
  const size = f.sizeBytes ?? (await fileSize(f.uri));
  await waitOnline(f.onWaiting);
  const init: SLUploadInit = await selfLearnApi.uploadInitiate(ref, {
    pl_question_id: f.plQuestionId,
    kind: f.kind,
    file_name: f.name,
    mime: f.mime,
    size_bytes: size,
    ...(f.initMeta ? { meta: f.initMeta } : {}),
  });
  try {
    const partSize = init.part_size || 10 * 1024 * 1024;
    const count = Math.max(1, Math.ceil(size / partSize));
    const urls = new Map(init.parts.map((p) => [p.part_number, p.url]));
    for (let n = 1; n <= count; n++) {
      if (!urls.has(n)) {
        const more = await withNetRetry(
          () => selfLearnApi.uploadPartUrls(init.file_id, n),
          f.onWaiting,
        );
        more.parts.forEach((p) => urls.set(p.part_number, p.url));
      }
      const url = urls.get(n);
      if (!url) throw new Error('No upload URL for a part');
      if (count === 1) await putPart(url, f.uri, f.mime, f.onWaiting);
      else {
        const offset = (n - 1) * partSize;
        const tmp = await sliceToTemp(f.uri, offset, Math.min(partSize, size - offset));
        try {
          await putPart(url, tmp, f.mime, f.onWaiting);
        } finally {
          void FileSystem.deleteAsync(tmp, { idempotent: true });
        }
      }
      f.onProgress?.(Math.min(size, n * partSize), size);
    }
    return await withNetRetry(
      () =>
        selfLearnApi.uploadComplete({
          file_id: init.file_id,
          ...(f.durationSec != null ? { duration_sec: f.durationSec } : {}),
          ...(f.meta ? { meta: f.meta } : {}),
          ...(f.timeSpentSec != null ? { time_spent_sec: f.timeSpentSec } : {}),
        }),
      f.onWaiting,
    );
  } catch (e) {
    void selfLearnApi.uploadAbort(init.file_id).catch(() => undefined);
    throw e;
  }
};
