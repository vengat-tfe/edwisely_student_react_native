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
// Individual/solo phases stay pure HTTP, so this is only mounted on the group-phase
// screens (waiting + chat + finalizing). No auth token is sent on connect — the server
// keys the room by group_id. Payload shapes are still being confirmed on-device, so the
// hook stays "dumb" (logs + forwards raw payloads); interpretation lives in the screen.
import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { io, type Socket } from 'socket.io-client';

import { env } from '@core/config/env';
import { logger } from '@core/utils';

// The socket lives on the MAIN app host (env.apiBaseUrl), the same REST root the rest of
// the app uses — so it follows the active environment (staging/production) automatically.
const SOCKET_BASE = env.apiBaseUrl;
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

interface Callbacks {
  onGroupResponse: (data: GroupResponsePayload) => void;
  onGroupMessage?: (data: GroupMessagePayload) => void;
  onMemberStatus?: (data: MemberStatusPayload) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
}

/**
 * Subscribes to `response:group:{id}` + `status:group:{id}` on the `/casestudy`
 * namespace. Pass `groupId = null` to stay disconnected (individual/solo phases, ended
 * case studies). Disconnects on unmount, when groupId clears, and on app background;
 * reconnects and re-subscribes to BOTH rooms on foreground.
 */
export function useCaseStudySocket(groupId: number | null, callbacks: Callbacks): void {
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  useEffect(() => {
    // Diagnostic: log every time the gate is evaluated so it's obvious WHY the socket
    // did or didn't connect (the #1 reason for "no logs at all" is groupId === null,
    // which used to return silently).
    if (!groupId) {
      logger.debug('[cs-socket] SKIP — no groupId (not in group phase yet)', { groupId });
      return undefined;
    }

    // Subscribe to every group room we care about. Driven by an array (not a fixed pair)
    // so adding a room is one line and the CONNECTING/subscribe logs stay in sync:
    //   • response:group — AI replies (and ai_involved:false member echoes)
    //   • message:group  — teammate normal (non-AI) messages
    //   • status:group   — member phase-status changes
    const rooms = [
      `response:group:${groupId}`,
      `message:group:${groupId}`,
      `status:group:${groupId}`,
    ];
    const url = `${SOCKET_BASE}${NAMESPACE}`;

    logger.debug('[cs-socket] CONNECTING →', {
      url,
      path: SOCKET_PATH,
      namespace: NAMESPACE,
      rooms,
      groupId,
    });

    const socket: Socket = io(url, {
      path: SOCKET_PATH,
      transports: ['websocket'], // RN has no HTTP-polling fallback
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 500,
      timeout: 10000,
    });

    const subscribe = (): void => {
      logger.debug('[cs-socket] → subscribe', { rooms });
      rooms.forEach((room) => socket.emit('subscribe', { room }));
    };

    // SINGLE inbound pipe. onAny fires for EVERY server event (all except the reserved
    // lifecycle events — connect/disconnect/connect_error — handled separately below), so
    // we both LOG and DISPATCH here. Routing from onAny guarantees that anything which
    // shows up in the logs is also handled: an event can never be logged-but-dropped
    // because a named .on(name) handler failed to match. socket.io delivers the emit's
    // payload as the first arg; the others (if any) are kept in the log.
    socket.onAny((event: string, ...args: unknown[]) => {
      logger.debug('[cs-socket] ◀ event', { event, payload: args });
      const data = args[0];
      logger.debug('[cs-socket] ◀ print data', { data });
      if (event === 'response') {
        // AI reply (ai_involved: true) + credits.
        cbRef.current.onGroupResponse(data as GroupResponsePayload);
      } else if (event === 'message') {
        // A teammate's normal (non-AI) group message: { student_id, text, group_id }.
        cbRef.current.onGroupMessage?.(data as GroupMessagePayload);
      } else if (event === 'status') {
        // A member's phase status changed (e.g. individual_completed / group_submitted).
        cbRef.current.onMemberStatus?.(data as MemberStatusPayload);
      }
    });

    socket.on('connect', () => {
      logger.debug('[cs-socket] ✓ CONNECTED', { id: socket.id, groupId });
      subscribe();
      cbRef.current.onConnect?.();
    });
    socket.on('connect_error', (err: Error) => {
      // The most useful failure log — wrong host/path/namespace or TLS issues land here.
      logger.debug('[cs-socket] ✗ connect_error', { message: err.message, name: err.name });
    });
    socket.io.on('error', (err: Error) => {
      logger.debug('[cs-socket] ✗ io error', { message: err.message });
    });
    socket.io.on('reconnect_attempt', (n: number) => {
      logger.debug('[cs-socket] … reconnect_attempt', { attempt: n });
    });
    socket.io.on('reconnect_failed', () => {
      logger.debug('[cs-socket] ✗ reconnect_failed (gave up)');
    });
    socket.on('disconnect', (reason: string) => {
      logger.debug('[cs-socket] ✗ disconnect', { reason });
      cbRef.current.onDisconnect?.();
    });

    const onAppState = (next: AppStateStatus): void => {
      logger.debug('[cs-socket] appstate', { next, connected: socket.connected });
      if (next === 'active') {
        if (!socket.connected) socket.connect(); // 'connect' handler re-subscribes both rooms
      } else {
        socket.disconnect();
      }
    };
    const appSub = AppState.addEventListener('change', onAppState);

    return () => {
      logger.debug('[cs-socket] cleanup — disconnecting', { groupId });
      appSub.remove();
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [groupId]);
}
