// Around You data model (fake — no API yet). Mirrors the prototype's PEERS shape.
import type { IconName } from './Icons';
import type { ToneKey } from './theme';

export interface Peer {
  id: string;
  /** display name, e.g. "Priya S." */
  who: string;
  /** avatar initials, e.g. "PS" */
  av: string;
  tone: ToneKey;
  /** verb fragment before the highlight, e.g. "earned the" */
  what: string;
  /** bold-coloured fragment, e.g. "Streak Star" */
  highlight: string;
  /** trailing fragment after the highlight (may be empty) */
  tail: string;
  /** activity badge icon */
  icon: IconName;
  /** relative timestamp, e.g. "20m ago" */
  when: string;
  /** hours-ago (used to gate the "Last 3 days" stories row, hrs<=72) */
  hrs: number;
  claps: number;
  detail: string;
  level: number;
  streak: number;
}

export type AroundStackParamList = {
  AroundHome: undefined;
};
