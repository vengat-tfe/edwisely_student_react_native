// Real API — wired to StudentmentoringBE's `/studentMentoring/counselling/*`
// blueprint (api/views/student_counselling.py). Same host + `api` client as
// mentoringApi.ts. This is a separate, confidential subsystem (Wellbeing
// Cell) — its own service file so it never shares a query-key root or an
// invalidation path with the mentoring queries above.
import { api } from '@core/api';
import { logger } from '@core/utils/logger';

import type {
  ConcernType,
  Counsellor,
  CounselSlotDay,
  CounsellingInvite,
  CounsellingSession,
  CounsellingSessionStatus,
  JoinWaitlistInput,
  RequestCounsellingInput,
  RescheduleCounsellingInput,
  SubmitPhq9Input,
  UrgencyLevel,
  WaitlistEntry,
  WaitlistStatus,
} from '../types';

const SESSION_STATUSES: readonly CounsellingSessionStatus[] = [
  'requested',
  'reschedule',
  'confirmed',
  'completed',
  'cancelled',
  'no-show',
];
const WAITLIST_STATUSES: readonly WaitlistStatus[] = ['waiting', 'offered', 'booked', 'removed'];

/** Backend statuses drive every list filter in the counselling UI (active vs.
 * past sessions, waitlist offers) — an unrecognized value would silently make
 * a session/entry vanish from every section instead of erroring loudly, so
 * this at least surfaces it in the dev logs rather than failing silent. */
const asSessionStatus = (status: string): CounsellingSessionStatus => {
  if ((SESSION_STATUSES as string[]).includes(status)) {
    return status as CounsellingSessionStatus;
  }
  logger.warn(`[counselling] unrecognized session status "${status}"`);
  return status as CounsellingSessionStatus;
};
const asWaitlistStatus = (status: string): WaitlistStatus => {
  if ((WAITLIST_STATUSES as string[]).includes(status)) {
    return status as WaitlistStatus;
  }
  logger.warn(`[counselling] unrecognized waitlist status "${status}"`);
  return status as WaitlistStatus;
};

interface Envelope<T> {
  status: number;
  message?: string;
  data: T;
}

const initialsFromName = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

// ── DTOs (raw backend shapes — camelCase, already shaped by the backend) ──
interface CounsellorDTO {
  id: number;
  name: string;
  title: string | null;
  focusAreas: string | null;
  languages: string | null;
  location: string | null;
  openSlotsThisWeek?: number;
  nextOpen?: { day: string; time: string } | null;
  slotMinutes?: number | null;
}
interface SlotTimeDTO {
  time: string;
  time24: string;
  taken: boolean;
}
interface SlotDayDTO {
  id: string;
  day: string;
  slots: SlotTimeDTO[];
}
interface PhqDTO {
  score: number;
  item9: number;
  completedOn: string | null;
}
interface OutcomeDTO {
  points: string[];
  takeaways: string[];
}
interface SessionDTO {
  id: number;
  counsellorId: number;
  date: string | null;
  time: string;
  status: string;
  concern: string;
  urgency: string;
  note: string | null;
  isFirstVisit: boolean;
  phq: PhqDTO | null;
  progress: string | null;
  outcomeShared: boolean | null;
  outcome: OutcomeDTO | null;
  cancelReason: string | null;
}
interface WaitlistOfferDTO {
  date: string | null;
  time: string | null;
  expiresAt: string | null;
}
interface WaitlistDTO {
  id: number;
  counsellorId: number;
  concern: string;
  urgency: string;
  note: string | null;
  status: string;
  position: number | null;
  joinedOn: string | null;
  offer: WaitlistOfferDTO | null;
}
interface InviteDTO {
  id: number;
  from: string;
  note: string;
  when: string | null;
}
interface MeDTO {
  defaultCounsellorId: number | null;
}

// ── mappers ─────────────────────────────────────────────────────────
const mapCounsellor = (d: CounsellorDTO): Counsellor => ({
  id: String(d.id),
  // Counsellors are shown as "Dr. <name>" everywhere; mentors keep their plain name.
  name: /^dr\.?\s/i.test(d.name.trim()) ? d.name.trim() : `Dr. ${d.name.trim()}`,
  avatar: initialsFromName(d.name),
  title: d.title,
  focusAreas: d.focusAreas,
  languages: d.languages,
  location: d.location,
  openSlotsThisWeek: d.openSlotsThisWeek,
  nextOpen: d.nextOpen ?? null,
  // Backend falls back to 50 when the counsellor has no config row — mirror
  // that here too for older responses that predate the field.
  slotMinutes: d.slotMinutes ?? 50,
});

const mapSlotDay = (d: SlotDayDTO): CounselSlotDay => ({
  id: d.id,
  day: d.day,
  slots: d.slots.map((s) => ({ time: s.time, time24: s.time24, taken: s.taken })),
});

const mapSession = (d: SessionDTO): CounsellingSession => ({
  id: String(d.id),
  counsellorId: String(d.counsellorId),
  date: d.date ?? '',
  time: formatTime24(d.time),
  status: asSessionStatus(d.status),
  concern: d.concern as ConcernType,
  urgency: d.urgency as UrgencyLevel,
  note: d.note ?? undefined,
  isFirstVisit: d.isFirstVisit,
  phq: d.phq
    ? { score: d.phq.score, item9: d.phq.item9, completedOn: d.phq.completedOn ?? '' }
    : null,
  progress: d.progress as CounsellingSession['progress'],
  outcomeShared: d.outcomeShared,
  outcome: d.outcome,
  cancelReason: d.cancelReason ?? undefined,
});

const mapWaitlist = (d: WaitlistDTO): WaitlistEntry => ({
  id: String(d.id),
  counsellorId: String(d.counsellorId),
  concern: d.concern as ConcernType,
  urgency: d.urgency as UrgencyLevel,
  note: d.note ?? undefined,
  status: asWaitlistStatus(d.status),
  position: d.position,
  joinedOn: d.joinedOn ?? '',
  offer: d.offer
    ? {
        date: d.offer.date ?? '',
        time: d.offer.time ? formatTime24(d.offer.time) : '',
        expiresAt: d.offer.expiresAt ?? '',
      }
    : null,
});

const mapInvite = (d: InviteDTO): CounsellingInvite => ({
  id: String(d.id),
  from: d.from,
  note: d.note,
  when: d.when ?? '',
});

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** ISO 'YYYY-MM-DD' -> "Mon · 5 Aug" — mirrors the backend's own
 * _format_day_label so a session's stored date displays the same way the
 * slot grid's day labels already come formatted. */
export const formatCounsellingDate = (iso: string): string => {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${WEEKDAYS[d.getDay()]} · ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

/** 'HH:MM' (24-hour, the raw session_time/offer_time column) -> "2:00 PM" —
 * mirrors the backend's own _format_time_label. Unlike the slots endpoint
 * (which sends a `time`+`time24` pair), /sessions and /waitlist only ever
 * return the raw 24-hour column, so this formatting has to happen here. */
const formatTime24 = (time24: string): string => {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const period = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
};

const BASE = '/studentMentoring/counselling';

export const counsellingApi = {
  getMe: (): Promise<{ defaultCounsellorId: string | null }> =>
    api.get<Envelope<MeDTO>>(`${BASE}/me`).then((res) => ({
      defaultCounsellorId:
        res.data.defaultCounsellorId != null ? String(res.data.defaultCounsellorId) : null,
    })),

  listCounsellors: (): Promise<Counsellor[]> =>
    api
      .get<Envelope<CounsellorDTO[]>>(`${BASE}/counsellors`)
      .then((res) => (res.data ?? []).map(mapCounsellor)),

  getCounsellorSlots: (
    counsellorId: string,
    dateFrom?: string,
    dateTo?: string,
  ): Promise<CounselSlotDay[]> =>
    api
      .get<Envelope<SlotDayDTO[]>>(`${BASE}/counsellors/${Number(counsellorId)}/slots`, {
        params: { date_from: dateFrom, date_to: dateTo },
      })
      .then((res) => (res.data ?? []).map(mapSlotDay)),

  listSessions: (): Promise<CounsellingSession[]> =>
    api
      .get<Envelope<SessionDTO[]>>(`${BASE}/sessions`)
      .then((res) => (res.data ?? []).map(mapSession)),

  requestSession: async (input: RequestCounsellingInput): Promise<{ id: string }> => {
    const res = await api.post<Envelope<{ id: number }>>(`${BASE}/sessions`, {
      counsellor_id: Number(input.counsellorId),
      date: input.date,
      time: input.time24,
      concern: input.concern,
      urgency: input.urgency,
      note: input.note,
      phq_score: input.phq?.score,
      phq_item9: input.phq?.item9,
    });
    return { id: String(res.data.id) };
  },

  rescheduleSession: async (input: RescheduleCounsellingInput): Promise<void> => {
    await api.post(`${BASE}/sessions/${Number(input.id)}/reschedule`, {
      date: input.date,
      time: input.time24,
      note: input.note,
    });
  },

  acceptReschedule: async (id: string): Promise<void> => {
    await api.post(`${BASE}/sessions/${Number(id)}/accept-reschedule`);
  },

  cancelSession: async (id: string, reason?: string): Promise<void> => {
    await api.post(`${BASE}/sessions/${Number(id)}/cancel`, { reason });
  },

  submitPhq9: async (input: SubmitPhq9Input): Promise<{ flagged: boolean }> => {
    const res = await api.post<Envelope<{ id: number; flagged: boolean }>>(
      `${BASE}/sessions/${Number(input.id)}/phq`,
      { phq_score: input.score, phq_item9: input.item9, skipped: input.skipped },
    );
    return { flagged: res.data.flagged };
  },

  listWaitlist: (): Promise<WaitlistEntry[]> =>
    api
      .get<Envelope<WaitlistDTO[]>>(`${BASE}/waitlist`)
      .then((res) => (res.data ?? []).map(mapWaitlist)),

  joinWaitlist: async (input: JoinWaitlistInput): Promise<{ id: string }> => {
    const res = await api.post<Envelope<{ id: number }>>(`${BASE}/waitlist`, {
      counsellor_id: Number(input.counsellorId),
      concern: input.concern,
      urgency: input.urgency,
      note: input.note,
    });
    return { id: String(res.data.id) };
  },

  leaveWaitlist: async (id: string): Promise<void> => {
    await api.post(`${BASE}/waitlist/${Number(id)}/leave`);
  },

  acceptWaitlistOffer: async (id: string): Promise<{ sessionId: string }> => {
    const res = await api.post<Envelope<{ id: number }>>(
      `${BASE}/waitlist/${Number(id)}/accept-offer`,
    );
    return { sessionId: String(res.data.id) };
  },

  declineWaitlistOffer: async (id: string): Promise<void> => {
    await api.post(`${BASE}/waitlist/${Number(id)}/decline-offer`);
  },

  getInvite: (): Promise<CounsellingInvite | null> =>
    api
      .get<Envelope<InviteDTO | null>>(`${BASE}/invite`)
      .then((res) => (res.data ? mapInvite(res.data) : null)),

  dismissInvite: async (id: string): Promise<void> => {
    await api.post(`${BASE}/invite/${Number(id)}/dismiss`);
  },
};
