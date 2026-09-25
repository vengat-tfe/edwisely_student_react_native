// On-device mirror of in-progress answers (web utils/draftStorage.ts, sessionStorage →
// MMKV via @core/storage), so the app being killed or backgrounded-and-evicted doesn't
// cost edits the debounced server save hadn't flushed — or, for an edit of an
// already-submitted response, edits that are never server-saved before their Submit.
// `dirty` is true while the mirror holds edits the server hasn't acknowledged.
import { storage } from '@core/storage';

import type { AnswerDraftStore } from '../types';

export type StoredDraft = { drafts: AnswerDraftStore; dirty: boolean; updatedAt: number };

// Scoped by user — MMKV outlives a logout, so another student on the same device must
// never see (or restore) these.
const keyFor = (userId: number | string, feedbackId: string, csmId: number | null): string =>
  `fb-draft:${userId}:${feedbackId}:${csmId ?? ''}`;

export const writeDraftMirror = (
  userId: number | string,
  feedbackId: string,
  csmId: number | null,
  drafts: AnswerDraftStore,
  dirty: boolean,
): void => {
  try {
    storage.setObject<StoredDraft>(keyFor(userId, feedbackId, csmId), {
      drafts,
      dirty,
      updatedAt: Date.now(),
    });
  } catch {
    // Storage unavailable — the server-side draft save still runs.
  }
};

export const readDraftMirror = (
  userId: number | string,
  feedbackId: string,
  csmId: number | null,
): StoredDraft | null => {
  try {
    const parsed = storage.getObject<Partial<StoredDraft>>(keyFor(userId, feedbackId, csmId));
    if (!parsed || typeof parsed.drafts !== 'object' || parsed.drafts == null) return null;
    return {
      drafts: parsed.drafts,
      dirty: !!parsed.dirty,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
};

export const clearDraftMirror = (
  userId: number | string,
  feedbackId: string,
  csmId: number | null,
): void => {
  try {
    storage.remove(keyFor(userId, feedbackId, csmId));
  } catch {
    // ignore
  }
};
