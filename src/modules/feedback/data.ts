// Pure helpers for the Feedback module — labels, formatters and the status/payload rules,
// ported 1:1 from the student web app (src/features/Feedbacks/data.ts, utils/*,
// feedbacksActions.ts) so both clients classify and submit identically.
import { ApiError } from '@core/api';

import { Icon, type IconCmp } from './Icons';
import {
  emptyAnswer,
  type AnswerDraft,
  type AnswerDraftStore,
  type CampaignType,
  type CardStatus,
  type FeedbackAnswer,
  type FeedbackAnswerPayload,
  type FeedbackFormData,
  type FeedbackListItem,
  type FeedbackQuestion,
  type QuestionType,
  type SemesterHubData,
  type SubjectToAnswer,
} from './types';

/** The client's own paging decision — the API returns sections, never a threshold. */
export const FB_PAGE_THRESHOLD = 10;
export const FB_PAGE_SIZE = 20;

export const FB_TYPE_LABELS: Record<QuestionType, string> = {
  scale: 'Rating',
  rating: 'Star rating',
  single: 'Choose one',
  multi: 'Select all that apply',
  likert: 'Agree scale',
  yesno: 'Yes / No',
  short: 'Short answer',
  text: 'Your comments',
};

export const FB_SCALE_LO = 'Poor';
export const FB_SCALE_HI = 'Excellent';
export const FB_DEFAULT_MIN_SCALE = 0;
export const FB_DEFAULT_MAX_SCALE = 10;
export const FB_LIKERT_LABELS = [
  'Strongly disagree',
  'Disagree',
  'Neutral',
  'Agree',
  'Strongly agree',
];
export const SHORT_MAX = 300;
export const COMMENT_MAX = 200;

/** `term` is a bare enum — no season string exists in the schema. */
export const FB_TERM_LABELS: Record<string, string> = {
  mid_sem: 'Mid-semester',
  end_sem: 'End-semester',
};
export const termLabel = (term: string | null): string | null =>
  term ? (FB_TERM_LABELS[term] ?? term) : null;

const TYPE_ICON: Record<CampaignType, IconCmp> = {
  subject: Icon.award,
  general: Icon.penLine,
  unit: Icon.chat,
  amenities: Icon.book,
};

/** No icon column exists — a client-only cosmetic choice off type + title. */
export const iconForCampaign = (type: CampaignType, title: string): IconCmp => {
  const t = title.toLowerCase();
  if (t.includes('lecture') || t.includes('guest')) return Icon.mic;
  if (t.includes('library') || t.includes('lab')) return Icon.book;
  if (t.includes('mess') || t.includes('hostel') || t.includes('food')) return Icon.chat;
  return TYPE_ICON[type] ?? Icon.chat;
};

// ── dates — plain IST strings "2026-06-20 23:59:00", never a timezone / `T` ──
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parseIst = (raw: string | null): Date | null => {
  if (!raw) return null;
  const d = new Date(raw.replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d;
};
const IST_OFFSET_MS = 330 * 60 * 1000;
/** The absolute instant of an IST wall-clock string — unlike `new Date(raw)`, independent
 *  of the device's own time zone (the deadline must fire at 3:50 IST, wherever the phone is). */
export const istInstantMs = (ist: string | null | undefined): number | null => {
  const m = ist?.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => Number(x ?? 0));
  return Date.UTC(y ?? 0, (mo ?? 1) - 1, d ?? 1, h ?? 0, mi ?? 0, s ?? 0) - IST_OFFSET_MS;
};

/** "20 Jun, 11:59 pm" — built by hand (Hermes' Intl support varies by platform). */
const dayTime = (d: Date): string => {
  const h = d.getHours();
  const hh = h % 12 || 12;
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${hh}:${mm} ${h < 12 ? 'am' : 'pm'}`;
};
const label = (prefix: string, raw: string | null): string | null => {
  const d = parseIst(raw);
  return d ? `${prefix}${dayTime(d)}` : null;
};
export const formatDue = (doe: string | null): string | null => label('Due ', doe);
export const formatOpens = (start: string | null): string | null => label('Opens ', start);
/** closed_at is only set on an explicit faculty close; otherwise doe IS the close. */
export const formatClosed = (closedAt: string | null, doe: string | null): string | null =>
  label('Closed ', closedAt ?? doe);

// ── status buckets ──
export type ListFilter = 'all' | Exclude<CardStatus, 'done'>;
export const LIST_FILTERS: ListFilter[] = [
  'all',
  'pending',
  'reopened',
  'upcoming',
  'submitted',
  'missed',
  'closed',
];
export const FILTER_LABELS: Record<ListFilter, string> = {
  all: 'All',
  pending: 'Pending',
  reopened: 'Reopened',
  upcoming: 'Upcoming',
  submitted: 'Submitted',
  missed: 'Missed',
  closed: 'Closed',
};
export const FILTER_EMPTY_MESSAGES: Record<Exclude<ListFilter, 'all'>, string> = {
  pending: "You're all caught up - nothing pending right now.",
  reopened: 'No feedback has been reopened for you.',
  upcoming: 'Nothing scheduled to open soon.',
  submitted: "You haven't submitted any feedback yet.",
  missed: "You haven't missed any feedback.",
  closed: 'No closed feedback yet.',
};

/** Single source of truth for a list card's tab AND chip. 'reopened' first and exclusive;
 *  'closed' = submitted PLUS the campaign having since closed (matches the backend's
 *  status_counts CASE order). */
export const effectiveStatus = (item: FeedbackListItem): Exclude<ListFilter, 'all'> => {
  if (item.is_reopened) return 'reopened';
  if (item.response_status === 'submitted' && item.status === 'closed') return 'closed';
  return item.response_status;
};

export type SubjectStatus = 'pending' | 'done' | 'missed' | 'closed' | 'reopened';
const SUBJECT_RANK: Record<SubjectStatus, number> = {
  pending: 0,
  reopened: 0,
  done: 1,
  missed: 2,
  closed: 3,
};
export const subjectStatus = (s: SubjectToAnswer, hub: SemesterHubData): SubjectStatus => {
  if (s.is_reopened) return 'reopened';
  const isDone = s.response_status === 'submitted';
  if (isDone && hub.status === 'closed') return 'closed';
  if (isDone) return 'done';
  if (s.response_status === 'missed') return 'missed';
  return 'pending';
};
/** Actionable first — shared by the hub list and "Next subject". */
export const sortedSubjects = (hub: SemesterHubData): SubjectToAnswer[] =>
  [...(hub.subjects ?? [])].sort(
    (a, b) => SUBJECT_RANK[subjectStatus(a, hub)] - SUBJECT_RANK[subjectStatus(b, hub)],
  );

// ── answers ──
export const allQuestions = (form: FeedbackFormData): FeedbackQuestion[] =>
  (form.sections ?? []).flatMap((s) => s.questions ?? []);

/** The per-question `answer` IS the response on record. */
export const seedDrafts = (form: FeedbackFormData): AnswerDraftStore => {
  const out: AnswerDraftStore = {};
  for (const q of allQuestions(form)) {
    out[q.feedback_question_id] = q.answer
      ? {
          value: q.answer.value != null ? Number(q.answer.value) : null,
          option_ids: [...(q.answer.option_ids ?? [])].map(String),
          text: q.answer.text ?? null,
        }
      : emptyAnswer();
  }
  return out;
};

export const hasAnswer = (d: AnswerDraft | undefined): boolean => {
  if (!d) return false;
  if ((d.option_ids?.length ?? 0) > 0) return true;
  if (d.value != null) return true;
  return !!(d.text && d.text.trim() !== '');
};

export const countAnswered = (qs: FeedbackQuestion[], drafts: AnswerDraftStore): number =>
  qs.filter((q) => hasAnswer(drafts[q.feedback_question_id])).length;

/** option_ids compared as sets — their stored order carries no meaning. */
const sameAnswer = (draft: AnswerDraft | undefined, original: FeedbackAnswer): boolean => {
  const d = draft ?? emptyAnswer();
  if (d.value !== (original?.value != null ? Number(original.value) : null)) return false;
  if ((d.text ?? null) !== (original?.text ?? null)) return false;
  const a = (original?.option_ids ?? []).map(String);
  const b = d.option_ids ?? [];
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
};
export const hasUnsavedChanges = (qs: FeedbackQuestion[], drafts: AnswerDraftStore): boolean =>
  qs.some((q) => !sameAnswer(drafts[q.feedback_question_id], q.answer));

/** Exactly one of option_ids / value / text per the kind's payload column; unanswered
 *  questions are omitted entirely, never sent as an empty placeholder. */
export const buildAnswerPayload = (
  form: FeedbackFormData,
  drafts: AnswerDraftStore,
): FeedbackAnswerPayload[] => {
  const out: FeedbackAnswerPayload[] = [];
  for (const q of allQuestions(form)) {
    const d = drafts[q.feedback_question_id];
    if (!d) continue;
    const id = q.feedback_question_id;
    if (q.type === 'single' || q.type === 'multi') {
      if ((d.option_ids ?? []).length)
        out.push({ feedback_question_id: id, option_ids: d.option_ids });
    } else if (q.type === 'text' || q.type === 'short') {
      if (d.text != null && d.text.trim() !== '')
        out.push({ feedback_question_id: id, text: d.text.trim() });
    } else if (d.value != null) {
      out.push({ feedback_question_id: id, value: d.value });
    }
  }
  return out;
};

/** The backend's own refusal text (not started / closed / not assigned) when it sent one. */
export const unavailableMessage = (err: unknown): string =>
  err instanceof ApiError && typeof err.details === 'string' && err.details
    ? err.details
    : 'This feedback is not available right now.';

/** The backend's own refusal text for a 4xx on a write (removed from the audience, closed,
 *  not assigned, …), or null when the failure isn't a refusal (network, 5xx, offline). */
export const refusalMessage = (err: unknown): string | null =>
  err instanceof ApiError &&
  err.kind !== 'offline' &&
  typeof err.status === 'number' &&
  err.status >= 400 &&
  err.status < 500 &&
  typeof err.details === 'string' &&
  err.details
    ? err.details
    : null;

/** A response already on record opens on Review first (edit is a deliberate step). */
export const initialView = (form: FeedbackFormData): 'form' | 'review' =>
  form.submitted_at != null || !form.is_editable ? 'review' : 'form';

/** Only a never-submitted, editable response is draft-saved to the server — editing a
 *  submitted one stays local until its Submit, so Cancel keeps what was submitted. */
export const serverSavable = (form: FeedbackFormData | undefined): boolean =>
  !!form && !!form.is_editable && form.submitted_at == null;

/** The server's missing list isn't in form order — find the earliest section holding one. */
export const firstSectionIndexOf = (form: FeedbackFormData, ids: string[]): number => {
  const set = new Set(ids);
  return (form.sections ?? []).findIndex((s) =>
    (s.questions ?? []).some((q) => set.has(q.feedback_question_id)),
  );
};
