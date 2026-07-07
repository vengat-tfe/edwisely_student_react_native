// Freshdesk REST client for the Help Center (direct-from-app, HTTP Basic auth).
// The single @core/api axios client can't be reused here — Freshdesk uses Basic
// auth + a different base URL + real HTTP status codes, none of which match the
// app's Bearer/in-body-status backend. So this is a self-contained fetch client.
import { env } from '@core/config/env';

// ── Raw Freshdesk shapes ────────────────────────────────────────────────────
export interface FdTicket {
  id: number;
  subject: string;
  status: number;
  priority: number;
  created_at: string;
  updated_at: string;
  description?: string;
  description_text?: string;
  tags?: string[];
  conversations?: FdConversation[];
  requester_id?: number;
}

export interface FdConversation {
  body: string;
  body_text?: string;
  incoming: boolean;
  private?: boolean;
  user_id: number;
  created_at: string;
}

export interface FdContact {
  id: number;
  email: string;
  name: string;
  unique_external_id?: string;
}

export interface CreateTicketBody {
  subject: string;
  description: string;
  email?: string;
  unique_external_id?: string;
  name?: string;
  priority: number;
  status: number;
  tags: string[];
}

export class FreshdeskError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'FreshdeskError';
    this.status = status;
  }
}

/** Both domain + key present → the Help Center can talk to Freshdesk. */
export const isHelpdeskConfigured = (): boolean =>
  Boolean(env.freshdesk.domain && env.freshdesk.apiKey);

const baseUrl = (): string => `https://${env.freshdesk.domain}/api/v2`;

// Hermes has no reliable btoa/Buffer, so encode the Basic header ourselves.
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const base64Ascii = (input: string): string => {
  let out = '';
  let i = 0;
  while (i < input.length) {
    const c1 = input.charCodeAt(i++);
    const c2 = i < input.length ? input.charCodeAt(i++) : NaN;
    const c3 = i < input.length ? input.charCodeAt(i++) : NaN;
    const e1 = c1 >> 2;
    const e2 = ((c1 & 3) << 4) | ((Number.isNaN(c2) ? 0 : c2) >> 4);
    const e3 = Number.isNaN(c2) ? 64 : ((c2 & 15) << 2) | ((Number.isNaN(c3) ? 0 : c3) >> 6);
    const e4 = Number.isNaN(c3) ? 64 : c3 & 63;
    out +=
      B64.charAt(e1) +
      B64.charAt(e2) +
      (e3 === 64 ? '=' : B64.charAt(e3)) +
      (e4 === 64 ? '=' : B64.charAt(e4));
  }
  return out;
};

const authHeader = (): string => `Basic ${base64Ascii(`${env.freshdesk.apiKey}:X`)}`;

const TIMEOUT_MS = 30000;

const fdFetch = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const method = init?.method ?? 'GET';
  if (!isHelpdeskConfigured()) {
    if (env.isDev) {
      // eslint-disable-next-line no-console
      console.warn(
        `[Freshdesk] NOT CONFIGURED (domain="${env.freshdesk.domain}", apiKey set: ${Boolean(
          env.freshdesk.apiKey,
        )}). Set freshdesk domain/apiKey in @core/config/environments.`,
      );
    }
    throw new FreshdeskError('Help Center is not configured.', 0);
  }
  const url = `${baseUrl()}${path}`;
  if (env.isDev) {
    // eslint-disable-next-line no-console
    console.log(`[Freshdesk] → ${method} ${url}`);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: authHeader(),
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    if (env.isDev) {
      // eslint-disable-next-line no-console
      console.log(`[Freshdesk] ← ${res.status} ${method} ${path}`);
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      if (env.isDev) {
        // eslint-disable-next-line no-console
        console.warn(`[Freshdesk] error ${res.status}: ${detail.slice(0, 400)}`);
      }
      throw new FreshdeskError(`Freshdesk request failed (${res.status})`, res.status);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  } catch (err) {
    if (env.isDev && !(err instanceof FreshdeskError)) {
      // eslint-disable-next-line no-console
      console.warn(`[Freshdesk] ✗ ${method} ${path}:`, String(err));
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

export interface ListTicketsParams {
  email?: string;
  requesterId?: number;
  page: number;
}

export const freshdesk = {
  /** Tickets for the current user, newest-updated first (30 per page). */
  listTickets: ({ email, requesterId, page }: ListTicketsParams): Promise<FdTicket[]> => {
    const params = new URLSearchParams({
      per_page: '30',
      order_by: 'updated_at',
      order_type: 'desc',
      page: String(page),
    });
    if (email) params.set('email', email);
    else if (requesterId != null) params.set('requester_id', String(requesterId));
    return fdFetch<FdTicket[]>(`/tickets?${params.toString()}`);
  },

  /** One ticket plus its reply history. */
  getTicket: (numericId: number): Promise<FdTicket> =>
    fdFetch<FdTicket>(`/tickets/${numericId}?include=conversations`),

  createTicket: (body: CreateTicketBody): Promise<FdTicket> =>
    fdFetch<FdTicket>('/tickets', { method: 'POST', body: JSON.stringify(body) }),

  /**
   * Adds a student reply via the notes endpoint (incoming, non-private).
   * No `user_id`: that field means "post as this Freshdesk agent" and only
   * accepts agent ids — our users are contacts, so it always fails. With
   * `incoming: true` Freshdesk attributes the note to the ticket requester.
   */
  replyToTicket: (numericId: number, htmlBody: string): Promise<boolean> =>
    fdFetch<unknown>(`/tickets/${numericId}/notes`, {
      method: 'POST',
      body: JSON.stringify({
        body: htmlBody,
        incoming: true,
        private: false,
      }),
    }).then(() => true),

  /** Closes a ticket (status 5). */
  closeTicket: (numericId: number): Promise<FdTicket> =>
    fdFetch<FdTicket>(`/tickets/${numericId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 5 }),
    }),

  /** Fallback identity: resolve a Freshdesk contact id from our user id. */
  getContactByExternalId: (userId: string | number): Promise<number | null> =>
    fdFetch<FdContact[]>(`/contacts?unique_external_id=${encodeURIComponent(String(userId))}`).then(
      (contacts) => contacts[0]?.id ?? null,
    ),
};
