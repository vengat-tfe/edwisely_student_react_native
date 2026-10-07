// Real-time layer for the Case Study chat + waiting screens (individual, group-phase waiting,
// group chat — solo included, since every attempt has a group_id).
//
// ── No polling (2026-10-07) ──────────────────────────────────────────────────────────────
// This channel (plus the personal `notify:` channel's `schedule_updated`, handled in
// CaseStudyScreen) REPLACES every recurring viewGroupDetails / studentViewCaseStudies poll — the
// polls' combined load spiked production DB CPU to 90%. What each poll used to catch now arrives
// here: faculty close → `assessment_closed`; teammates finishing → `status`; report ready →
// `live` `*_report_generated`; chat → `response` / `message`; missed events → `onGap` refetch.
//
// ── Migrated off Socket.IO (2026-08) ────────────────────────────────────────────────────
// This used to run its own `socket.io-client` connection to `app_socket.py` on the main app
// host (path `/app-socket/socket.io`, namespace `/casestudy`), subscribing seven rooms. That
// whole stack has been DELETED backend-side: the Lambdas now publish to Centrifugo, and
// `/app-socket` was never routed through the student-v2 ALB — so on production the handshake
// returned a 404 and case-study realtime silently delivered NOTHING (the cause of the "group
// messages only update after leaving and re-entering" reports).
//
// It now rides the ONE app-wide Centrifugo connection through the `@core/realtime` seam — the
// same connection objective/adaptive exams, subjective and discussions already use. That gets
// us, for free: token-authorized channels (a student can no longer subscribe to another
// group's chat), connection + per-channel token refresh, automatic history recovery after a
// reconnect, and event de-duplication on `event_id`.
//
// PRESENCE (the green "in the room" dots, CS-36) is Centrifugo-native: being subscribed to the
// group channel IS being present. The seam's `onPresence` hands back the de-duplicated list of
// subscribed user ids (snapshot on every (re)subscribe, then each join/leave); this hook converts
// them to student ids. The channel is subscribed on the individual chat, group waiting and group
// chat screens, so a teammate shows green while they have the case study open on any of those,
// and grey once they leave it (close the screen, background the app past the socket, or go offline).
//
// The hook stays deliberately "dumb" — it fans the envelope out by `type` and forwards raw
// payloads; all interpretation lives in CaseStudyScreen.
import { useEffect } from 'react';

import { useRealtimeSubscription, type RealtimeEnvelope, type SubIntent } from '@core/realtime';
import { logger } from '@core/utils';

/** Case study = activity type 34. The backend maps it to the `case_study:` namespace. */
const CASE_STUDY_FEATURE_ID = 34;

// Credits block on a `response` event — every value is a STRING (confirmed on-device on the
// old stack). Kept because the migrated payload may still carry it; see onCredits below for
// the dedicated `credits` event, which uses plain numbers.
export interface GroupResponseCredits {
  group_credits_limit?: string;
  group_credits_used?: string;
  individual_credits_limit?: string;
  individual_credits_used?: string;
  total_credits?: string;
}

// `response` — the AI reply. AI replies carry `ai_involved: true`; `ai_involved: false` is a
// member message echoed to the room.
export interface GroupResponsePayload {
  group_id?: number;
  conversation_id?: string;
  response?: string | null;
  // A member (ai_involved: false) message may carry its content in `text` instead of `response`.
  text?: string;
  credits?: GroupResponseCredits;
  // The migration handoff documents a flat `remaining_credits` on this payload instead of the
  // string-valued `credits` object above. Which one the migrated backend actually sends is
  // UNCONFIRMED, so the screen reads whichever is present.
  remaining_credits?: number;
  ai_involved?: boolean;
  // AI reply signalled the group dialogue is wrapping up → show "Submit / Continue chat".
  is_conclusion?: boolean;
  // For a TEAMMATE message (ai_involved === false): student_id identifies the sender (used to
  // skip our own echo) and name is their display name.
  student_id?: number;
  name?: string;
  id?: number | null;
  [key: string]: unknown;
}

// `message` — a teammate's normal (non-AI) group message, broadcast to every member including
// the sender. The text lives in `text` (NOT `response`), and `student_id` identifies the sender.
export interface GroupMessagePayload {
  student_id?: number;
  text?: string;
  group_id?: number;
  name?: string;
  // Server message id when present — used to drop a replayed/recovered duplicate.
  id?: number | null;
  [key: string]: unknown;
}

// `status` — a member's phase status changed (e.g. individual_completed).
export interface MemberStatusPayload {
  student_id?: number;
  name?: string;
  assignment_status?: string;
  group_id?: number;
  [key: string]: unknown;
}

// `credits` — a dedicated credit update (plain numbers, unlike the string-valued block on
// `response`). `student_id` scopes the INDIVIDUAL counters; group counters are shared.
export interface GroupCreditsPayload {
  student_id?: number;
  group_id?: number;
  individual_remaining?: number;
  individual_limit?: number;
  group_remaining?: number;
  group_limit?: number;
  [key: string]: unknown;
}

// `assessment_closed` — the faculty closed the case study (`closeassessment_v3.py` publishes it on
// the group channel). Handoff correction 2026-10-07: this IS live — an older handoff called it dead.
// The same close also rides every socraticDialogue reply (`is_assessment_closed_by_faculty`) as a
// second delivery path. Only the type matters; the payload is logged, never read.
export interface AssessmentClosedPayload {
  assignment_id?: number;
  group_id?: number;
  [key: string]: unknown;
}

interface Callbacks {
  onGroupResponse: (data: GroupResponsePayload) => void;
  onGroupMessage?: (data: GroupMessagePayload) => void;
  onMemberStatus?: (data: MemberStatusPayload) => void;
  onCredits?: (data: GroupCreditsPayload) => void;
  /** Faculty closed the case study — force-submit whatever phase the student is in. */
  onAssessmentClosed?: (data: AssessmentClosedPayload) => void;
  /**
   * A report was generated for this group — `live` with an inner `payload.type` ending in
   * `_report_generated` (individual_report_generated / group_report_generated). It's a "go refetch"
   * signal: the report itself is read from viewGroupDetails.
   */
  onReportGenerated?: (kind: string) => void;
  /**
   * The stream missed messages (version/epoch gap, or an unrecoverable reconnect) — do a
   * SILENT REST refetch here; viewGroupDetails is the source of truth. Replaces the old
   * `onConnect` refetch, which fired on every socket connect.
   */
  onGap?: () => void;
  /**
   * CS-36: the student ids subscribed to the group channel right now (Centrifugo presence — the
   * `user` of each connection is the student id). Full list every time; replace, don't merge.
   */
  onPresence?: (studentIds: number[]) => void;
}

/**
 * Subscribes the group's case-study channel while the screen is focused.
 *
 * Pass `groupId = null` to subscribe nothing (picker / pre-start / brief / report screens).
 * The Centrifugo connection itself is app-wide and owned by `@core/realtime` — this only
 * joins/leaves one channel.
 */
export function useCaseStudySocket(groupId: number | null, callbacks: Callbacks): void {
  // Intent, never a channel string — the backend builds and authorizes the channel. Null
  // gates the subscription off entirely.
  const intent: SubIntent | null =
    groupId != null
      ? { featureId: CASE_STUDY_FEATURE_ID, scope: 'group', activityId: groupId }
      : null;

  // Diagnostic: shows exactly which input decides the gate, so "no realtime" can be traced to a
  // missing group_id rather than a transport fault. In an effect — render must stay pure.
  useEffect(() => {
    if (groupId == null) {
      logger.debug('[cs-socket] SKIP — no groupId (not in group phase yet)', { groupId });
      return;
    }
    logger.debug('[cs-socket] → subscribing', {
      featureId: CASE_STUDY_FEATURE_ID,
      scope: 'group',
      activityId: groupId,
    });
  }, [groupId]);

  useRealtimeSubscription(intent, {
    onEvent: (e: RealtimeEnvelope) => {
      const payload = (e.payload ?? {}) as Record<string, unknown>;
      // LOUD, greppable dump of EVERY inbound event. Prefix kept as `[cs-socket] ◀` so existing
      // debugging notes/log filters still work after the Centrifugo migration.
      logger.debug(`[cs-socket] ◀ "${e.type}"`, payload);
      switch (e.type) {
        case 'response':
          callbacks.onGroupResponse(payload as GroupResponsePayload);
          break;
        case 'message':
          callbacks.onGroupMessage?.(payload as GroupMessagePayload);
          break;
        case 'status':
          callbacks.onMemberStatus?.(payload as MemberStatusPayload);
          break;
        case 'credits':
          callbacks.onCredits?.(payload as GroupCreditsPayload);
          break;
        case 'assessment_closed':
          callbacks.onAssessmentClosed?.(payload as AssessmentClosedPayload);
          break;
        case 'live': {
          // Mostly the faculty monitoring feed (its own inner `payload.type` discriminator), which
          // students ignore — EXCEPT `*_report_generated`, the real "report ready" signal (there
          // is no `report_ready` event; nothing ever published one).
          const kind = typeof payload.type === 'string' ? payload.type : '';
          if (kind.endsWith('_report_generated')) callbacks.onReportGenerated?.(kind);
          break;
        }
        default:
          logger.debug('[cs-socket] ↳ unhandled event type', { type: e.type });
      }
    },
    // A gap means we missed publications — REST is truth, so reconcile from viewGroupDetails.
    onGap: () => {
      logger.debug('[cs-socket] ↳ gap — reconciling from viewGroupDetails');
      callbacks.onGap?.();
    },
    // CS-36: presence — the seam's user ids are student ids as STRINGS; coerce, drop anything else.
    onPresence: (userIds: string[]) => {
      const ids = userIds.map(Number).filter((n) => Number.isFinite(n));
      logger.debug('[cs-presence] online', { ids });
      callbacks.onPresence?.(ids);
    },
    onError: (err) => logger.debug('[cs-socket] ✗ subscription error', { err }),
  });
}
