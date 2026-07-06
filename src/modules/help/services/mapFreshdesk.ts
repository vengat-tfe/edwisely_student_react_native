// Freshdesk → app-model mappers: status/priority codes, relative timestamps,
// category-from-tags, the message thread (description first, private notes
// skipped, HTML-vs-text detected), and helpers for outgoing bodies.
import type {
  HelpTicket,
  TicketCategory,
  TicketMessage,
  TicketPriority,
  TicketStatus,
} from '../types';
import type { FdTicket } from './freshdesk';

/** Default priority per category (used when the user doesn't override). */
export const DEFAULT_PRIORITY: Record<TicketCategory, TicketPriority> = {
  Academics: 2,
  Technical: 3,
  Discussions: 2,
  Other: 1,
};

export const mapStatus = (code: number): TicketStatus =>
  code === 4 || code === 5 ? 'resolved' : code === 6 ? 'waiting' : code === 3 ? 'pending' : 'open';

export const mapPriority = (code: number): TicketPriority =>
  code >= 1 && code <= 4 ? (code as TicketPriority) : 2;

export const categoryFromTags = (tags?: string[]): string =>
  tags?.find((t) => t !== 'student-portal' && t !== 'chat') ?? 'General';

/** ISO 8601 → "just now" / "5m ago" / "2h ago" / "3d ago" / "2mo ago" / "1y ago". */
export const relativeTime = (iso: string): string => {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const sec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}d ago`;
  const mon = Math.floor(day / 30);
  if (mon < 12) return `${mon}mo ago`;
  return `${Math.floor(mon / 12)}y ago`;
};

const stripHtml = (html: string): string =>
  html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Wrap a plain reply as the `<div>…<br>…</div>` HTML Freshdesk expects. */
export const htmlBodyFrom = (plain: string): string =>
  `<div>${escapeHtml(plain).replace(/\n/g, '<br>')}</div>`;

/** List-row mapping (no conversation thread). */
export const mapTicketListItem = (fd: FdTicket): HelpTicket => ({
  id: `TK-${fd.id}`,
  numericId: fd.id,
  subject: fd.subject,
  status: mapStatus(fd.status),
  priority: mapPriority(fd.priority),
  requesterId: fd.requester_id,
  updated: relativeTime(fd.updated_at),
  cat: categoryFromTags(fd.tags),
  messages: [],
});

/** The display thread: original issue (description) then non-private replies.
 * Bodies are rendered as plain text (a WebView collapses inside a chat bubble),
 * so HTML is stripped here — prefer the API's plain-text field, else strip tags. */
export const buildThread = (fd: FdTicket): TicketMessage[] => {
  const messages: TicketMessage[] = [];

  const descText = fd.description_text?.trim() || stripHtml(fd.description ?? '');
  if (descText) {
    messages.push({
      who: 'You',
      when: relativeTime(fd.created_at),
      body: descText,
      staff: false,
    });
  }

  const convs = [...(fd.conversations ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  for (const conv of convs) {
    if (conv.private === true) continue; // internal agent note — never shown
    const staff = conv.incoming === false;
    const body = conv.body_text?.trim() || stripHtml(conv.body ?? '');
    if (!body) continue;
    messages.push({
      who: staff ? 'Support' : 'You',
      when: relativeTime(conv.created_at),
      body,
      staff,
    });
  }
  return messages;
};

/** Detail mapping (list row + full thread). */
export const mapTicketDetail = (fd: FdTicket): HelpTicket => ({
  ...mapTicketListItem(fd),
  messages: buildThread(fd),
});
