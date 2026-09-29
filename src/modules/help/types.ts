// Help Center domain types + navigation param list.
//
// FAQs and feature-guide docs are still local sample content (see data/help.ts).
// Tickets + chat are now REAL: the ticket model mirrors Freshdesk (see
// services/freshdesk.ts + services/mapFreshdesk.ts), so `HelpTicket` carries a
// `numericId` (Freshdesk ticket id, used for every API call) alongside the
// human-friendly display `id`.
import type { GuideKey } from './guides/registry';
import type { IconName } from './Icons';

/** A single frequently-asked question + its answer (prototype HELP_FAQS). */
export interface HelpFaq {
  q: string;
  a: string;
}

/** A feature-guide row, grouped on Home by `cat` (prototype HELP_DOCS). */
export interface HelpDoc {
  title: string;
  desc: string;
  /** Icon key resolved against `Icons.tsx`. */
  icon: IconName;
  cat: string;
  /** Guide to open on tap (guides/registry). Omitted → "SOON" (no content yet). */
  guide?: GuideKey;
}

/** Ticket status. Freshdesk status codes → 4 to 5 = resolved, 6 = waiting,
 *  3 = pending, else open (see services/mapFreshdesk.ts → mapStatus). */
export type TicketStatus = 'open' | 'pending' | 'waiting' | 'resolved';

/** Freshdesk priority codes: 1=Low, 2=Medium, 3=High, 4=Urgent. */
export type TicketPriority = 1 | 2 | 3 | 4;

/** Raise-a-ticket form category (becomes a Freshdesk tag alongside "student-portal"). */
export type TicketCategory = 'Academics' | 'Technical' | 'Discussions' | 'Other';

/** One message in a support-ticket thread (prototype ticket.messages[]). */
export interface TicketMessage {
  who: string;
  when: string;
  body: string;
  /** true → render body as sanitized HTML (WebView); false → plain text. */
  isHtml?: boolean;
  /** true = support agent (left, teal); absent/false = the student (right, plum). */
  staff?: boolean;
}

/** A support ticket + its message thread (Freshdesk-backed). */
export interface HelpTicket {
  /** Display id, e.g. "TK-1042". */
  id: string;
  /** Freshdesk numeric id (used for all API calls). */
  numericId: number;
  subject: string;
  status: TicketStatus;
  priority?: TicketPriority;
  /** Freshdesk contact id of the requester (used when replying). */
  requesterId?: number;
  updated: string;
  cat: string;
  /** Conversation thread — populated on the detail fetch, empty in the list. */
  messages: TicketMessage[];
}

/** What the raise-a-ticket modal collects. */
export interface RaiseTicketDraft {
  subject: string;
  category: TicketCategory;
  description: string;
  priority: TicketPriority;
}

// ── Navigation ──────────────────────────────────────────────────────
export type HelpStackParamList = {
  HelpHome: undefined;
  /** `raisedId` shows the "ticket raised" banner after submitting from Home. */
  TicketList: { raisedId?: string } | undefined;
  /** Detail is keyed by the Freshdesk numeric id (+ subject for the header). */
  TicketDetail: { numericId: number; subject: string };
  /** One feature guide's content, keyed by the guide registry. */
  /** `guide` is absent for a row that only has a walkthrough video (no written guide). */
  HelpGuide: { guide?: GuideKey; title: string; desc?: string };
};
