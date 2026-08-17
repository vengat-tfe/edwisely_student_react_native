// Real-time layer for the Case Study GROUP phase (group mode only).
//
// Connects to app_socket.py on the MAIN app host (not the case-study AWS gateway),
// subscribes to the group's two rooms, and forwards:
//   • `response` — AI reply (ai_involved: true) + credits for the group
//   • `message`  — a teammate's normal (non-AI) group message: { student_id, text, group_id }
//   • `status`   — a member's phase status changed (e.g. individual_completed)
// A catch-all (socket.onAny) additionally logs EVERY inbound event, so anything the
// backend emits is always visible on-device even if it has no dedicated handler.
//
// Individual/solo phases stay pure HTTP, so rooms are only subscribed on the group-phase
// screens (waiting + chat + finalizing). Payload shapes are still being confirmed on-device,
// so the hook stays "dumb" (logs + forwards raw payloads); interpretation lives in the screen.
//
// PRESENCE ("who is online in the group chat", green dots) — per the WebSocket-Presence spec:
//   • ONE socket per APP PROCESS (module singleton below), never one per screen. Screens only
//     subscribe/unsubscribe rooms; they never create or tear down the connection.
//   • The handshake carries the student's JWT (`auth: { token }`) — the server attributes
//     presence from it, so without the token nobody ever shows as online.
//   • Presence is derived purely from the connection lifecycle (server ref-counts the
//     `presence:group:{id}` room). There is NO heartbeat timer and NO "leave" API call, and we
//     deliberately do NOT disconnect on app background — the spec says "do nothing special".
import { useEffect, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';

import { env } from '@core/config/env';
import { tokenStorage } from '@core/storage';
import { logger } from '@core/utils';

// The socket lives on the MAIN app host (env.apiBaseUrl), the same REST root the rest of
// the app uses — so it follows the active environment (staging/production) automatically.
// Trailing slashes are stripped: the production base carries one, which would otherwise
// build `https://host//casestudy` and break the namespace.
const SOCKET_BASE = env.apiBaseUrl.replace(/\/+$/, '');
const SOCKET_PATH = '/app-socket/socket.io';
const NAMESPACE = '/casestudy';

// Credits block on a `response` event — every value is a STRING (confirmed on-device).
export interface GroupResponseCredits {
  group_credits_limit?: string;
  group_credits_used?: string;
  individual_credits_limit?: string;
  individual_credits_used?: string;
  total_credits?: string;
}

// `response` event (confirmed on-device). NOTE: AI replies carry `ai_involved: true` and
// NO `name`; credits arrive as the `credits` object above (NOT `remaining_credits`).
export interface GroupResponsePayload {
  group_id?: number;
  conversation_id?: string;
  response?: string | null;
  // A member (ai_involved: false) message may carry its content in `text` instead of `response`.
  text?: string;
  credits?: GroupResponseCredits;
  ai_involved?: boolean;
  // AI reply signalled the group dialogue is wrapping up → show the "Submit / Continue chat"
  // view (mirrors the individual is_conclusion signal). Backend must emit this on the group
  // `response` event for it to fire.
  is_conclusion?: boolean;
  // For a TEAMMATE message (ai_involved === false): student_id identifies the sender
  // (used to skip our own echo) and name is their display name (shown as "who"). The
  // backend does not emit these yet — see the team-message contract.
  student_id?: number;
  name?: string;
  id?: number | null;
  [key: string]: unknown;
}

// `message` event — a teammate's normal (non-AI) group message, broadcast to every
// member including the sender. The text lives in `text` (NOT `response`), there is no
// `ai_involved`/`credits`, and `student_id` identifies the sender (used to skip our own
// echo). `name`, if present, is the sender's display name.
export interface GroupMessagePayload {
  student_id?: number;
  text?: string;
  group_id?: number;
  name?: string;
  // Server message id when present — used to drop a replayed/duplicated message.
  id?: number | null;
  [key: string]: unknown;
}

// `status` event (confirmed on-device). NOTE: `name` is the student_id as a STRING
// (e.g. "21455"), not a display name.
export interface MemberStatusPayload {
  student_id?: number;
  name?: string;
  assignment_status?: string;
  group_id?: number;
  // A typed status broadcast. `assessment_closed` means the faculty closed the case study
  // while students are still in the group phase → the app runs the group evaluation/report.
  type?: string;
  assignment_id?: number;
  message?: string;
  // Faculty-close: true means in-progress students are NOT kicked (soft toast, keep going);
  // false/absent means kick → run the evaluation/report sequence.
  allow_in_progress?: boolean;
  [key: string]: unknown;
}

// `presence` event — the FULL list of student ids currently online in the group, rebroadcast
// by the server on every 0↔1 transition. The client replaces its local set with this.
export interface PresencePayload {
  student_ids?: number[];
  [key: string]: unknown;
}

interface Callbacks {
  onGroupResponse: (data: GroupResponsePayload) => void;
  onGroupMessage?: (data: GroupMessagePayload) => void;
  onMemberStatus?: (data: MemberStatusPayload) => void;
  // `event` is the raw socket event name that produced this payload — the screen uses it to
  // tell a JOIN from a LEAVE when the payload itself carries no explicit online flag.
  onPresence?: (data: PresencePayload, event?: string) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
}

// ── ONE socket per APP PROCESS (spec §4.1) ──────────────────────────────────────────────
// Screens attach listeners + subscribe rooms; they never create or destroy this connection.
// Keeping it alive across screens is what makes presence connection-driven: the server
// ref-counts the presence room, so leaving the chat (unsubscribe) is what turns the dot off,
// NOT tearing down the socket.
let shared: Socket | null = null;

// The socket now OUTLIVES the screen, so listeners must be bound exactly once per socket —
// binding them per mount stacks handlers on the singleton and every event fires N times
// (duplicate AI messages, duplicate credit writes). Instead we bind once and dispatch to
// whichever screen is currently mounted via these module slots, which the hook swaps.
let bound = false;
let activeCb: Callbacks | null = null;
let activeSubscribe: (() => void) | null = null;

// ── Presence routing ────────────────────────────────────────────────────────────────────
// Presence may not arrive on one fixed event name/shape — this backend uses standalone events
// (e.g. `credits`), so the "who joined" signal could be `presence`, `join`, `online`, etc.
// We forward to onPresence ANY event whose NAME looks like presence, OR whose PAYLOAD carries
// an online LIST or a per-student online FLAG. A `credits` payload
// ({student_id, group_id, group_remaining, group_limit}) matches neither, so it is never
// mistaken for presence.
const PRESENCE_EVENT_NAMES = new Set<string>([
  'presence',
  'presence_update',
  'group_presence',
  'online',
  'online_users',
  'online_students',
  'join',
  'joined',
  'leave',
  'left',
  'member_joined',
  'member_left',
  'user_joined',
  'user_left',
  'student_joined',
  'student_left',
]);
const PRESENCE_LIST_KEYS = [
  'student_ids',
  'students',
  'online',
  'online_students',
  'online_student_ids',
  'online_ids',
  'online_users',
  'members',
  'present_ids',
  'present',
];
const PRESENCE_FLAG_KEYS = ['online', 'present', 'joined', 'is_online', 'active', 'is_present'];
const looksLikePresence = (event: string, payload: unknown): boolean => {
  if (PRESENCE_EVENT_NAMES.has(event)) return true;
  const o = (Array.isArray(payload) ? payload[0] : payload) as unknown;
  if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
  const rec = o as Record<string, unknown>;
  const hasList = PRESENCE_LIST_KEYS.some((k) => Array.isArray(rec[k]));
  const hasFlag =
    'student_id' in rec && PRESENCE_FLAG_KEYS.some((k) => typeof rec[k] === 'boolean');
  return hasList || hasFlag;
};

const bindListeners = (s: Socket): void => {
  if (bound) return;
  bound = true;
  // SINGLE inbound pipe. onAny fires for EVERY server event (except the reserved lifecycle
  // ones), so we both LOG and DISPATCH here — an event can never be logged-but-dropped
  // because a named .on(name) handler failed to match.
  s.onAny((event: string, ...args: unknown[]) => {
    // LOUD, greppable dump of EVERY inbound socket event (name + full payload). This is the
    // single place every server event is logged, so anything the backend emits — even an
    // event with no dedicated handler (e.g. `credits`) — is always visible on-device. Filter
    // the Metro/device logs for `[cs-socket] ◀` to watch the whole stream.
    const payload = args.length <= 1 ? args[0] : args;
    logger.debug(`[cs-socket] ◀ "${event}"`, payload);
    const data = args[0];
    if (event === 'response') {
      activeCb?.onGroupResponse(data as GroupResponsePayload);
    } else if (event === 'message') {
      activeCb?.onGroupMessage?.(data as GroupMessagePayload);
    } else if (event === 'status') {
      activeCb?.onMemberStatus?.(data as MemberStatusPayload);
    } else if (looksLikePresence(event, data)) {
      // A presence-looking event (full online list OR a single join/leave) — hand it to the
      // screen with its event name so onPresence can resolve the exact shape.
      logger.debug('[cs-socket] ↳ routing event to presence', { event });
      activeCb?.onPresence?.(data as PresencePayload, event);
    }
  });
  s.on('connect', () => {
    logger.debug('[cs-socket] ✓ CONNECTED', { id: s.id });
    // Re-subscribing on EVERY connect (initial AND reconnect) is mandatory — the server
    // drops room membership when a socket drops.
    activeSubscribe?.();
    activeCb?.onConnect?.();
  });
  s.on('disconnect', (reason: string) => {
    logger.debug('[cs-socket] ✗ disconnect', { reason });
    activeCb?.onDisconnect?.();
  });
};

const ensureSocket = (token: string | null): Socket => {
  if (shared) {
    // Keep the handshake payload fresh so any RECONNECT authenticates with a current JWT.
    // An already-authenticated socket keeps its identity server-side, so we deliberately do
    // NOT force a reconnect here — that would churn presence on every token refresh.
    if (token) shared.auth = { token };
    if (!shared.connected) shared.connect();
    return shared;
  }
  const url = `${SOCKET_BASE}${NAMESPACE}`;
  logger.debug('[cs-socket] CONNECTING →', {
    url,
    path: SOCKET_PATH,
    namespace: NAMESPACE,
    authenticated: !!token,
  });
  shared = io(url, {
    path: SOCKET_PATH,
    // Spec: polling first, then upgrade. socket.io-client does XHR polling fine on RN, and
    // the polling handshake survives proxies/LBs that reject a bare websocket upgrade.
    transports: ['polling', 'websocket'],
    auth: token ? { token } : {}, // ← JWT: the server attributes presence from this
    // Belt-and-braces: Flask-SocketIO < 5 never delivers the handshake `auth` payload to the
    // connect handler, and the server falls back to `request.args.get("token")`. Sending the
    // token BOTH ways makes presence attribution work regardless of the deployed version —
    // without it an old server sees an unauthenticated socket and never marks anyone online.
    query: token ? { token } : undefined,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 250,
    timeout: 10000,
  });
  shared.on('connect_error', (err: Error) => {
    // The most useful failure log — wrong host/path/namespace, TLS, or a rejected JWT.
    logger.debug('[cs-socket] ✗ connect_error', { message: err.message, name: err.name });
  });
  shared.io.on('error', (err: Error) => {
    logger.debug('[cs-socket] ✗ io error', { message: err.message });
  });
  shared.io.on('reconnect_attempt', (n: number) => {
    logger.debug('[cs-socket] … reconnect_attempt', { attempt: n });
  });
  shared.io.on('reconnect_failed', () => {
    logger.debug('[cs-socket] ✗ reconnect_failed (gave up)');
  });
  bindListeners(shared);
  return shared;
};

/**
 * Subscribes the group's transcript rooms on the `/casestudy` namespace, and — when
 * `presenceActive` is true (i.e. the student is ON the group chat page) — the
 * `presence:group:{id}` room that drives the green dots.
 *
 * Pass `groupId = null` to subscribe nothing (individual/solo phases, ended case studies).
 * The connection itself is an app-wide singleton and is never torn down here; unmounting
 * only unsubscribes rooms. The app is deliberately NOT disconnected on background.
 */
export function useCaseStudySocket(
  groupId: number | null,
  callbacks: Callbacks,
  presenceActive = false,
): void {
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;
  // Read inside the connect handler without making it a dependency (re-subscribing on every
  // phase flip would tear the listeners down mid-chat).
  const presenceRef = useRef(presenceActive);
  presenceRef.current = presenceActive;

  useEffect(() => {
    // Diagnostic: log every time the gate is evaluated so it's obvious WHY nothing was
    // subscribed (the #1 reason for "no logs at all" is groupId === null).
    if (!groupId) {
      logger.debug('[cs-socket] SKIP — no groupId (not in group phase yet)', { groupId });
      return undefined;
    }

    //   • response:group — AI replies (and ai_involved:false member echoes)
    //   • message:group  — teammate normal (non-AI) messages
    //   • status:group   — member phase-status changes
    const rooms = [
      `response:group:${groupId}`,
      `message:group:${groupId}`,
      `status:group:${groupId}`,
    ];
    const presenceRoom = `presence:group:${groupId}`;
    let cancelled = false;
    let socket: Socket | null = null;

    // Re-subscribing on EVERY connect (initial AND reconnect) is mandatory — the server
    // drops room membership when a socket drops.
    const subscribeAll = (s: Socket): void => {
      logger.debug('[cs-socket] → subscribe', { rooms, presence: presenceRef.current });
      rooms.forEach((room) => s.emit('subscribe', { room }));
      if (presenceRef.current) s.emit('subscribe', { room: presenceRoom });
    };

    // Dispatch target for the ONE bound listener set. Always read through cbRef so the
    // handler never closes over a stale render's callbacks.
    const dispatch: Callbacks = {
      onGroupResponse: (d) => cbRef.current.onGroupResponse(d),
      onGroupMessage: (d) => cbRef.current.onGroupMessage?.(d),
      onMemberStatus: (d) => cbRef.current.onMemberStatus?.(d),
      onPresence: (d, ev) => cbRef.current.onPresence?.(d, ev),
      onConnect: () => cbRef.current.onConnect?.(),
      onDisconnect: () => cbRef.current.onDisconnect?.(),
    };

    void (async () => {
      // Same access token the REST client sends as `Authorization: Bearer <token>`.
      const tokens = await tokenStorage.getTokens();
      if (cancelled) return;
      const s = ensureSocket(tokens?.accessToken ?? null);
      socket = s;
      // Claim the singleton's listener slots for THIS screen (listeners themselves were
      // bound once, when the socket was created).
      activeCb = dispatch;
      activeSubscribe = () => subscribeAll(s);
      // Already connected (socket outlives screens) → 'connect' won't fire again, so
      // subscribe right away.
      if (s.connected) subscribeAll(s);
    })();

    return () => {
      cancelled = true;
      if (!socket) return;
      logger.debug('[cs-socket] cleanup — unsubscribing rooms', { groupId });
      rooms.forEach((room) => socket?.emit('unsubscribe', { room }));
      // Drops this student's presence ref-count → their dot turns off for everyone else.
      if (presenceRef.current) socket.emit('unsubscribe', { room: presenceRoom });
      // Release the slots ONLY if this screen still owns them — a remount can claim them
      // before the previous screen's cleanup runs, and clearing blindly would silence the
      // new screen (events would arrive and be dropped: the exact "logs but no UI update").
      if (activeCb === dispatch) {
        activeCb = null;
        activeSubscribe = null;
      }
    };
  }, [groupId]);

  // Presence toggles WITHOUT re-subscribing the transcript rooms: entering the group chat
  // joins `presence:group:{id}`, leaving it (while staying in the app) leaves it. A duplicate
  // join is harmless — the server de-dupes per socket (spec §5.4).
  useEffect(() => {
    if (!groupId || !shared) return undefined;
    const room = `presence:group:${groupId}`;
    const s = shared;
    if (presenceActive) {
      logger.debug('[cs-socket] → presence subscribe', { room });
      s.emit('subscribe', { room });
    } else {
      logger.debug('[cs-socket] → presence unsubscribe', { room });
      s.emit('unsubscribe', { room });
    }
    return undefined;
  }, [groupId, presenceActive]);
}
