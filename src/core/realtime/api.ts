// Realtime token endpoints on the app backend. The user's normal auth JWT is added
// by the @core/api request layer, so these are plain POSTs. The backend BUILDS the
// channel from our intent and returns it — we never format channel strings.
import { api } from '@core/api';

import type { SubIntent } from './types';

export interface ConnectionTokenResponse {
  token: string;
  ws_url?: string; // empty today — ignore; we use the hard-coded wss:// constant
  env?: string; // informational (backend injects into channels)
  college_id?: number; // informational
  auto_channels?: string[]; // personal notify channel(s), auto-subscribed on connect
}

export interface SubscriptionTokenResponse {
  channel: string; // backend-built + authorized channel string
  token: string; // subscription JWT for that channel
}

// Wire keys match the backend contract (handoff §3). Only send ids the scope needs.
// `feature_id` is omitted entirely for scope 'ticket' — that namespace is always
// `judge0`, and the endpoint 422s on unexpected params.
const intentBody = (i: SubIntent): Record<string, unknown> => ({
  ...(i.featureId != null ? { feature_id: i.featureId } : {}),
  scope: i.scope,
  ...(i.activityId != null ? { activity_id: i.activityId } : {}),
  ...(i.studentId != null ? { student_id: i.studentId } : {}),
  ...(i.ticketId != null ? { ticket_id: i.ticketId } : {}),
});

export const realtimeApi = {
  /** Connection token (+ env / college / auto_channels). Re-called by the SDK on refresh. */
  connectionToken: (): Promise<ConnectionTokenResponse> =>
    api.post<ConnectionTokenResponse>('/realtime/connection-token'),
  /** Ask the backend to build + authorize a channel from intent → { channel, token }. */
  subscriptionToken: (intent: SubIntent): Promise<SubscriptionTokenResponse> =>
    api.post<SubscriptionTokenResponse>('/realtime/subscription-token', intentBody(intent)),
};
