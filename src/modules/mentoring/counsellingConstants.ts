// Static reference data for the Counselling / Wellbeing Cell flow — 1:1 with
// the prototype's CONCERN_TYPES / URGENCY_LEVELS / PHQ9_ITEMS / PHQ9_OPTIONS /
// SUPPORT_LINES. Kept local (CONVENTIONS.md "Constants / config") since this
// vocabulary is only used inside the mentoring module's Counselling tab.
import type { IconName } from './Icons';
import { ST } from './theme';
import type { ConcernType, Counsellor, CounsellingSession, UrgencyLevel } from './types';

/** Placeholder shown when a session/waitlist entry references a counsellor
 * that isn't in the current `counsellors` list (e.g. cache still settling). */
export const fallbackCounsellor = (id: string): Counsellor => ({
  id,
  name: 'Counsellor',
  avatar: '?',
  title: null,
  focusAreas: null,
  languages: null,
  location: null,
});

/** Shared name/focus/language search-match used by the directory and the
 * request-wizard's counsellor lookup. */
export const counsellorMatches = (c: Counsellor, query: string): boolean => {
  const t = query.trim().toLowerCase();
  if (!t) return true;
  return (
    c.name.toLowerCase().includes(t) ||
    (c.focusAreas ?? '').toLowerCase().includes(t) ||
    (c.languages ?? '').toLowerCase().includes(t)
  );
};

/** A session only counts as "with takeaways" once the counsellor has shared
 * the outcome AND that outcome actually lists a takeaway — `outcomeShared`
 * alone can be true for a wrap-up that only recorded discussion points. */
export const hasTakeaways = (s: CounsellingSession): boolean =>
  Boolean(s.outcomeShared && s.outcome && s.outcome.takeaways.length > 0);

export interface ConcernTypeDef {
  id: ConcernType;
  label: string;
  hint: string;
  icon: IconName;
}
export const CONCERN_TYPES: ConcernTypeDef[] = [
  { id: 'academic', label: 'Academic pressure', hint: 'Coursework, exams, focus', icon: 'book' },
  {
    id: 'stress',
    label: 'Stress or anxiety',
    hint: 'Overwhelmed, worried, restless',
    icon: 'heart',
  },
  { id: 'mood', label: 'Low mood', hint: 'Feeling down or unmotivated', icon: 'bulb' },
  { id: 'sleep', label: 'Sleep or health', hint: 'Sleep, appetite, energy', icon: 'clock' },
  {
    id: 'family',
    label: 'Family or personal',
    hint: 'Home, relationships, money',
    icon: 'users',
  },
  {
    id: 'peer',
    label: 'Peer or hostel',
    hint: 'Friendships, conflict, isolation',
    icon: 'chat',
  },
  {
    id: 'career',
    label: 'Career worries',
    hint: 'Placements, direction, self-doubt',
    icon: 'briefcase',
  },
  { id: 'other', label: 'Something else', hint: 'In your own words', icon: 'message' },
];
export const concernLabel = (id: ConcernType | string): string =>
  CONCERN_TYPES.find((c) => c.id === id)?.label ?? '';
export const concernMeta = (id: ConcernType | string): ConcernTypeDef =>
  CONCERN_TYPES.find((c) => c.id === id) ?? CONCERN_TYPES[CONCERN_TYPES.length - 1]!;

export interface UrgencyLevelDef {
  id: UrgencyLevel;
  label: string;
  sub: string;
  fg: string;
  bg: string;
}
export const URGENCY_LEVELS: UrgencyLevelDef[] = [
  { id: 'routine', label: 'Routine', sub: 'Next week is fine', fg: ST.success, bg: ST.successSoft },
  { id: 'soon', label: 'Soon', sub: 'This week please', fg: ST.warning, bg: ST.warningSoft },
  {
    id: 'priority',
    label: 'Priority',
    sub: 'I need to talk sooner',
    fg: ST.danger,
    bg: ST.dangerSoft,
  },
];
export const urgencyMeta = (id: UrgencyLevel | string): UrgencyLevelDef =>
  URGENCY_LEVELS.find((u) => u.id === id) ?? URGENCY_LEVELS[0]!;

export interface Phq9Item {
  id: string;
  text: string;
  sensitive?: boolean;
}
export const PHQ9_ITEMS: Phq9Item[] = [
  { id: 'q1', text: 'Little interest or pleasure in doing things' },
  { id: 'q2', text: 'Feeling down, depressed, or hopeless' },
  { id: 'q3', text: 'Trouble falling or staying asleep, or sleeping too much' },
  { id: 'q4', text: 'Feeling tired or having little energy' },
  { id: 'q5', text: 'Poor appetite or overeating' },
  {
    id: 'q6',
    text: 'Feeling bad about yourself, or that you have let yourself or your family down',
  },
  { id: 'q7', text: 'Trouble concentrating on things, such as reading or your coursework' },
  {
    id: 'q8',
    text: 'Moving or speaking so slowly that others could have noticed — or being fidgety and restless',
  },
  {
    id: 'q9',
    text: 'Thoughts that you would be better off dead, or of hurting yourself in some way',
    sensitive: true,
  },
];
export const PHQ9_OPTIONS: { v: number; label: string }[] = [
  { v: 0, label: 'Not at all' },
  { v: 1, label: 'Several days' },
  { v: 2, label: 'More than half the days' },
  { v: 3, label: 'Nearly every day' },
];

export interface SupportLine {
  name: string;
  detail: string;
  /** Dialable number — tapping the row opens the phone dialer pre-filled with
   * it. Omitted for lines with no direct number (e.g. "visit in person"). */
  phone?: string;
}
export const SUPPORT_LINES: SupportLine[] = [
  { name: 'Tele-MANAS', detail: 'National helpline · 14416 · 24×7, free', phone: '14416' },
  { name: 'Campus Wellbeing Cell', detail: 'Admin Block · 9 AM–6 PM, working days' },
];
