// The ONE realtime client for the app session (Centrifugo). Wraps the `centrifuge`
// SDK behind the RealtimeClient seam — modules never import `centrifuge` directly.
//
//   connect ── getToken → /realtime/connection-token ──► one WebSocket
//   subscribe(intent) ── /realtime/subscription-token → { channel, token } ──► channel
//   publication ── dedupe(event_id) → apply; on version/epoch gap → onGap (REST refetch)
//
// Subscriptions are ref-counted per channel, so two screens on the same channel share
// one Centrifugo subscription and it's torn down only when the last releases it.
//
// EVERY step logs to the Metro terminal with a `SOCKET:` prefix (dev only) so the whole
// flow — connect, tokens, auto-channels, subscribe, events, gaps — is greppable.
import {
  Centrifuge,
  type ConnectedContext,
  type ConnectingContext,
  type DisconnectedContext,
  type ErrorContext,
  type JoinContext,
  type LeaveContext,
  type PublicationContext,
  type ServerPublicationContext,
  type SubscribedContext,
  type Subscription,
  type SubscriptionErrorContext,
  SubscriptionState,
} from 'centrifuge';

import { ApiError } from '@core/api';
import { logger } from '@core/utils';

import { realtimeApi } from './api';
import type {
  RealtimeClient,
  RealtimeEnvelope,
  RealtimeState,
  SubIntent,
  SubscriptionHandlers,
  Unsubscribe,
} from './types';

// wss:// is mandatory (ATS / cleartext policies). Hard-coded per the handoff — the
// connection-token `ws_url` is empty today.
const WS_URL = 'wss://socketcomm.edwisely.com/connection/websocket';
const SEEN_CAP = 500; // bound the per-channel dedupe set for long sessions

/** Greppable socket log — `[info] SOCKET: …` in the Metro terminal (dev only). */
const slog = (msg: string, ...args: unknown[]): void => logger.info(`SOCKET: ${msg}`, ...args);
/** Don't dump full JWTs — show a short, identifiable prefix + length. */
const shorten = (t?: string): string => (t ? `${t.slice(0, 12)}…(${t.length})` : '∅');
/** Stringify a payload so it always prints in full (Metro collapses nested objects). */
const pj = (v: unknown): string => {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
};
/** 403 = not authorized · 422 = bad intent params — surface the kind/status clearly. */
const describeErr = (err: unknown): string =>
  err instanceof ApiError ? `${err.kind} (HTTP ${err.status ?? '?'})` : String(err);

/**
 * Narrow an SDK `any` payload to our envelope without leaking `any`. Keyed on `type` (what every
 * handler branches on), NOT `event_id`: some publications ship without one — the case-study
 * handoff's `schedule_updated` notify frame is `{ type, payload }` only — and requiring it used to
 * drop those silently (logged as an event, never dispatched). `event_id` stays the dedupe key when
 * present; see dispatch().
 */
const asEnvelope = (d: unknown): RealtimeEnvelope | null =>
  d && typeof d === 'object' && typeof (d as { type?: unknown }).type === 'string'
    ? (d as RealtimeEnvelope)
    : null;

interface ChannelEntry {
  channel: string;
  sub: Subscription;
  handlers: Set<SubscriptionHandlers>;
  seen: Set<string>;
  /** Presence: Centrifugo client id → user id, for everyone subscribed to this channel. */
  presence: Map<string, string>;
  lastVersion?: number;
  epoch?: string;
}

class RealtimeClientImpl implements RealtimeClient {
  private cf: Centrifuge | null = null;
  private state: RealtimeState = 'disconnected';
  private readonly channels = new Map<string, ChannelEntry>();
  private readonly notifyHandlers = new Set<(e: RealtimeEnvelope) => void>();

  getState(): RealtimeState {
    return this.state;
  }

  connect(): void {
    if (this.cf) {
      slog('connect() — client exists, ensuring socket up', { state: this.state });
      this.cf.connect();
      return;
    }
    slog('connect() — creating client', { url: WS_URL });
    const cf = new Centrifuge(WS_URL, {
      // Used for the initial connect AND token refresh — always re-fetch fresh.
      getToken: async () => {
        slog('requesting CONNECTION token …');
        const res = await realtimeApi.connectionToken();
        slog('connection token acquired', {
          env: res.env,
          college_id: res.college_id,
          auto_channels: res.auto_channels ?? [],
          token: shorten(res.token),
        });
        return res.token;
      },
    });
    cf.on('connecting', (ctx: ConnectingContext) =>
      slog('connecting …', { code: ctx.code, reason: ctx.reason }),
    );
    cf.on('connected', (ctx: ConnectedContext) => {
      this.state = 'connected';
      slog('✅ CONNECTED', { client: ctx.client, transport: ctx.transport });
    });
    cf.on('disconnected', (ctx: DisconnectedContext) => {
      this.state = 'disconnected';
      slog('❌ disconnected', { code: ctx.code, reason: ctx.reason });
    });
    cf.on('error', (ctx: ErrorContext) => slog('client error', ctx.error.message));
    // Server-side (auto-subscribed) channels — the personal notify: channel(s).
    cf.on('publication', (ctx: ServerPublicationContext) => {
      const e = asEnvelope(ctx.data);
      slog('🔔 NOTIFY event', {
        channel: ctx.channel,
        type: e?.type,
        event_id: e?.event_id,
        payload: pj(e?.payload ?? ctx.data),
      });
      this.dispatchNotify(e);
    });
    this.cf = cf;
    this.state = 'connecting';
    cf.connect();
  }

  disconnect(): void {
    if (!this.cf && this.channels.size === 0) return;
    slog('disconnect() — tearing down', { channels: this.channels.size });
    this.channels.forEach((e) => this.teardown(e));
    this.channels.clear();
    if (this.cf) {
      this.cf.disconnect();
      this.cf = null;
    }
    this.state = 'disconnected';
  }

  onNotify(handler: (e: RealtimeEnvelope) => void): Unsubscribe {
    this.notifyHandlers.add(handler);
    return () => {
      this.notifyHandlers.delete(handler);
    };
  }

  subscribe<P = unknown>(intent: SubIntent, handlers: SubscriptionHandlers<P>): Unsubscribe {
    this.connect(); // ensure the client exists
    const h = handlers as SubscriptionHandlers;
    let channel: string | null = null;
    let cancelled = false;

    void (async () => {
      slog('subscribe — requesting channel for intent', intent);
      let first;
      try {
        first = await realtimeApi.subscriptionToken(intent);
      } catch (err) {
        slog('subscribe FAILED (subscription-token)', { intent, error: describeErr(err) });
        handlers.onError?.(err);
        return;
      }
      if (cancelled || !this.cf) {
        slog('subscribe aborted (screen left before channel resolved)', intent);
        return;
      }
      channel = first.channel;
      slog('channel resolved from server', { channel, token: shorten(first.token) });
      let entry = this.channels.get(channel);
      if (!entry) {
        const sub = this.cf.newSubscription(channel, {
          token: first.token,
          // Refresh re-sends the SAME intent and returns only the token.
          getToken: async () => {
            slog('refreshing SUBSCRIPTION token', { channel });
            return (await realtimeApi.subscriptionToken(intent)).token;
          },
        });
        const created: ChannelEntry = {
          channel,
          sub,
          handlers: new Set(),
          seen: new Set(),
          presence: new Map(),
        };
        this.channels.set(channel, created);
        sub.on('subscribing', () => slog('subscribing …', { channel }));
        sub.on('publication', (ctx: PublicationContext) => {
          const e = asEnvelope(ctx.data);
          slog('📨 EVENT', {
            channel,
            type: e?.type,
            event_id: e?.event_id,
            version: e?.version,
            // payload, or the whole raw frame if it isn't enveloped the way we expect
            payload: pj(e?.payload ?? ctx.data),
          });
          this.dispatch(created, e);
        });
        sub.on('subscribed', (ctx: SubscribedContext) => {
          slog('✅ SUBSCRIBED', {
            channel,
            recovered: ctx.recovered,
            wasRecovering: ctx.wasRecovering,
          });
          // Let subscribers run a one-shot late-subscribe reconcile (a publication can land
          // before our subscribe completes, and a fresh subscription gets no history).
          created.handlers.forEach((hnd) => {
            try {
              hnd.onSubscribed?.();
            } catch (err) {
              slog('onSubscribed handler threw', err);
            }
          });
          // Reconnect that couldn't recover missed messages → reconcile from REST.
          if (ctx.wasRecovering && !ctx.recovered) this.gap(created);
          // Presence: take a fresh snapshot on EVERY (re)subscribe, so a join/leave missed while
          // disconnected can't leave the roster drifted.
          this.refreshPresence(created);
        });
        // Live presence changes (namespace runs join_leave + force_push_join_leave).
        sub.on('join', (ctx: JoinContext) => {
          created.presence.set(ctx.info.client, ctx.info.user);
          slog('👤 JOIN', { channel, user: ctx.info.user });
          this.emitPresence(created);
        });
        sub.on('leave', (ctx: LeaveContext) => {
          created.presence.delete(ctx.info.client);
          slog('👤 LEAVE', { channel, user: ctx.info.user });
          this.emitPresence(created);
        });
        sub.on('unsubscribed', () => slog('unsubscribed', { channel }));
        sub.on('error', (ctx: SubscriptionErrorContext) => {
          slog('sub error', { channel, error: ctx.error.message });
          created.handlers.forEach((x) => x.onError?.(ctx.error));
        });
        sub.subscribe();
        slog('subscribe() called', { channel });
        entry = created;
      } else {
        slog('reusing existing channel (ref++)', { channel, refs: entry.handlers.size + 1 });
      }
      if (cancelled) {
        this.release(channel, h);
        return;
      }
      entry.handlers.add(h);
      // A presence subscriber joining a channel that is ALREADY live (shared with another screen,
      // or its 'subscribed' fired before we were added) still needs a snapshot right away.
      if (h.onPresence && entry.sub.state === SubscriptionState.Subscribed) {
        this.refreshPresence(entry);
      }
    })();

    return () => {
      cancelled = true;
      if (channel) this.release(channel, h);
    };
  }

  private dispatchNotify(e: RealtimeEnvelope | null): void {
    if (!e) return;
    this.notifyHandlers.forEach((handler) => {
      try {
        handler(e);
      } catch (err) {
        slog('notify handler threw', err);
      }
    });
  }

  private dispatch(entry: ChannelEntry, e: RealtimeEnvelope | null): void {
    if (!e) return;
    // Dedupe on event_id when the frame carries one; a frame without it can't be deduped here
    // (consumers keep their own content de-dupe guards, per the handoffs).
    const eventId = typeof e.event_id === 'string' && e.event_id ? e.event_id : null;
    if (eventId && entry.seen.has(eventId)) {
      slog('duplicate event ignored', { channel: entry.channel, event_id: eventId });
      return;
    }
    if (eventId) entry.seen.add(eventId);
    if (entry.seen.size > SEEN_CAP) entry.seen.delete(entry.seen.values().next().value as string);

    // Ordered/critical streams only carry version/epoch. A skip-ahead or epoch change
    // means we missed messages → reconcile from REST (still deliver the event too).
    let gapped = false;
    if (e.epoch != null && entry.epoch != null && e.epoch !== entry.epoch) gapped = true;
    else if (e.version != null && entry.lastVersion != null && e.version > entry.lastVersion + 1)
      gapped = true;
    if (e.version != null) entry.lastVersion = e.version;
    if (e.epoch != null) entry.epoch = e.epoch;

    entry.handlers.forEach((hnd) => {
      try {
        hnd.onEvent(e);
      } catch (err) {
        slog('onEvent handler threw', err);
      }
    });
    if (gapped) {
      slog('⚠️ GAP detected → onGap (silent REST refetch)', {
        channel: entry.channel,
        version: e.version,
        epoch: e.epoch,
      });
      this.gap(entry);
    }
  }

  /** Hand every presence subscriber the current, de-duplicated user list. */
  private emitPresence(entry: ChannelEntry): void {
    const users = [...new Set(entry.presence.values())].filter((u) => u !== '');
    entry.handlers.forEach((hnd) => {
      try {
        hnd.onPresence?.(users);
      } catch (err) {
        slog('onPresence handler threw', err);
      }
    });
  }

  /** Replace the presence map with a server snapshot — only if someone on the channel wants it. */
  private refreshPresence(entry: ChannelEntry): void {
    if (![...entry.handlers].some((hnd) => hnd.onPresence)) return;
    entry.sub
      .presence()
      .then((res) => {
        entry.presence = new Map(
          Object.entries(res.clients).map(([clientId, info]) => [clientId, info.user]),
        );
        // Log the raw user ids (not just a count) — a consumer mapping them to its own ids (e.g.
        // case-study student ids) needs to see their exact format when the roster looks wrong.
        slog('👥 PRESENCE snapshot', {
          channel: entry.channel,
          connections: entry.presence.size,
          users: [...new Set(entry.presence.values())],
        });
        this.emitPresence(entry);
      })
      .catch((err: unknown) =>
        slog('presence snapshot failed (presence not enabled for this channel?)', {
          channel: entry.channel,
          error: err instanceof Error ? err.message : pj(err),
        }),
      );
  }

  private gap(entry: ChannelEntry): void {
    entry.handlers.forEach((hnd) => {
      try {
        hnd.onGap?.();
      } catch (err) {
        slog('onGap threw', err);
      }
    });
  }

  private release(channel: string, handlers: SubscriptionHandlers): void {
    const entry = this.channels.get(channel);
    if (!entry) return;
    entry.handlers.delete(handlers);
    slog('release channel (ref--)', { channel, refs: entry.handlers.size });
    if (entry.handlers.size === 0) {
      this.teardown(entry);
      this.channels.delete(channel);
    }
  }

  private teardown(entry: ChannelEntry): void {
    try {
      slog('teardown channel (unsubscribe)', { channel: entry.channel });
      entry.sub.unsubscribe();
      this.cf?.removeSubscription(entry.sub);
    } catch (err) {
      slog('teardown error', err);
    }
  }
}

export const realtime: RealtimeClient = new RealtimeClientImpl();
