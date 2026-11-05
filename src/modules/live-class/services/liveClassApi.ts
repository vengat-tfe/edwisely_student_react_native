// API surface for Live Class (student) — handoff §6. Student backend prefix `/studentLiveClass`.
// The backend always answers HTTP 200 and puts the real status in the body; the core client
// turns a non-200 body into an ApiError whose `details` is the user-facing `message`.
// POST bodies are FORM fields (not JSON).
import { ApiError, api } from '@core/api';

import type { LiveClass, LiveClassDetail, LiveClassScope } from '../types';
import { recordServerDate } from '../utils';

interface Envelope<T> {
  status?: number;
  message?: string;
  data?: T;
}

const BASE = '/studentLiveClass';

const form = (fields: Record<string, string | number>): string =>
  new URLSearchParams(
    Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, String(v)])),
  ).toString();

const FORM_HEADERS = { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } };

/** The backend's own user-facing message for a failed call, or `fallback`. */
export const serverMessage = (error: unknown, fallback: string): string =>
  error instanceof ApiError && typeof error.details === 'string' && error.details.trim()
    ? error.details
    : fallback;

/** A 422 = a business-rule rejection (closed check-in, cancelled class, …) — the class state on
 *  screen is stale, so callers refresh after showing the message. */
export const isValidationError = (error: unknown): boolean =>
  error instanceof ApiError && (error.status === 422 || error.kind === 'validation');

/** Request config for a GET that also measures the phone→server clock offset (QA #29) from the
 *  response `Date` header. A custom transformResponse REPLACES axios' default JSON parse, so it
 *  parses the body itself. */
const withServerClock = (params: Record<string, string | number>) => {
  const t0 = Date.now();
  return {
    params,
    transformResponse: [
      (data: unknown, headers?: Record<string, unknown>): unknown => {
        recordServerDate(headers?.date ?? headers?.Date, t0, Date.now());
        if (typeof data !== 'string') return data;
        try {
          return JSON.parse(data) as unknown;
        } catch {
          return data;
        }
      },
    ],
  };
};

/** De-duplicate by `id` (§1 / §6.1 — the backend can return a class twice). First wins. */
const dedupe = <T extends { id: number }>(rows: T[]): T[] => {
  const seen = new Set<number>();
  return rows.filter((r) => {
    if (r == null || typeof r.id !== 'number' || seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
};

export const liveClassApi = {
  /** `upcoming` = not ended/cancelled (incl. live), soonest first · `past` = ended or cancelled. */
  list: async (scope: LiveClassScope): Promise<LiveClass[]> => {
    const res = await api.get<Envelope<LiveClass[]>>(
      `${BASE}/getMyLiveClasses`,
      withServerClock({ scope }),
    );
    return dedupe(Array.isArray(res.data) ? res.data : []);
  },

  /** Class detail. "Live class not found." comes back as status 200 with NO data → null. */
  detail: async (liveClassId: number): Promise<LiveClassDetail | null> => {
    const res = await api.get<Envelope<LiveClassDetail>>(
      `${BASE}/getLiveClassDetail`,
      withServerClock({ live_class_id: liveClassId }),
    );
    return res.data ?? null;
  },

  /** Call on EVERY Join tap (logs the click + marks the activity attempted); never cache the link. */
  join: async (liveClassId: number): Promise<string> => {
    const res = await api.post<Envelope<{ join_url?: string }>>(
      `${BASE}/joinLiveClass`,
      form({ live_class_id: liveClassId }),
      FORM_HEADERS,
    );
    const url = res.data?.join_url?.trim();
    if (!url) {
      throw new ApiError({
        kind: 'validation',
        status: 422,
        messageKey: 'errors.validation',
        details: 'The meeting link is not available yet. Please try again shortly.',
      });
    }
    return url;
  },

  /** "I'm here". Both "Marked present" and "Already marked present" are success. */
  respondCheckin: async (checkinId: number): Promise<string> => {
    const res = await api.post<Envelope<unknown>>(
      `${BASE}/respondCheckin`,
      form({ checkin_id: checkinId }),
      FORM_HEADERS,
    );
    return res.message || 'Marked present';
  },
};
