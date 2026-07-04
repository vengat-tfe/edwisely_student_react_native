// Help Center data model — dummy data only (NO API yet). Shapes are transcribed
// 1:1 from the prototype (section 15). Swap `data/help.ts` for a service later.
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
}

/** One message in a support-ticket thread (prototype ticket.messages[]). */
export interface TicketMessage {
  who: string;
  when: string;
  body: string;
  /** true = support agent (left, teal); absent/false = the student (right, plum). */
  staff?: boolean;
}

export type TicketStatus = 'open' | 'resolved';

/** A support ticket + its message thread (prototype HELP_TICKETS). */
export interface HelpTicket {
  id: string;
  subject: string;
  status: TicketStatus;
  updated: string;
  cat: string;
  messages: TicketMessage[];
}

// ── Navigation ──────────────────────────────────────────────────────
export type HelpStackParamList = {
  HelpHome: undefined;
  TicketList: undefined;
  TicketDetail: { ticketId: string };
  SupportChat: undefined;
};
