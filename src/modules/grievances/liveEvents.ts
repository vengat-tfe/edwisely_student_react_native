// Pure helpers for the live grievance feed (Centrifugo, feature id 51). The envelope only
// ever carries `{ ref, action }` — never content — so the app REFETCHES (REST is the truth).

export interface GrievanceLiveEvent {
  event_id?: string;
  type: string;
  payload?: { ref?: string; action?: string } | null;
}

export interface GrievanceLiveSummary {
  /** Grievance refs touched by the batch. */
  refs: string[];
  /** A `grievance.settings` event was in the batch (college SLA numbers changed). */
  settings: boolean;
  /** Staff-driven toast texts, de-duplicated, in arrival order. */
  toasts: string[];
}

/** How many event ids we remember for de-duplication. */
const SEEN_LIMIT = 200;

// Staff-driven actions only. The student's own actions echo to their other devices and are
// deliberately absent (submitted, student_reply, escalated, withdrawn, confirmed, reopened):
// they refresh silently with no toast.
const TOAST_BY_ACTION: Record<string, (ref: string) => string> = {
  reply: (r) => `The college replied on ${r}`,
  acknowledged: (r) => `${r} was received`,
  info_requested: (r) => `The college needs more information on ${r}`,
  forwarded: (r) => `${r} was passed to a higher level`,
  takeover: (r) => `${r} was passed to a higher level`,
  assigned: (r) => `${r} was referred for action`,
  resolved: (r) => `${r} was marked resolved. Please confirm or reopen it`,
  closed: (r) => `${r} was closed`,
};

const SETTINGS_TOAST = 'The grievance deadlines were updated';

/** Drops events already in `seen` (mutated, bounded) and summarises the rest. */
export const summarizeGrievanceEvents = (
  events: readonly GrievanceLiveEvent[],
  seen: Set<string>,
): GrievanceLiveSummary => {
  const refs = new Set<string>();
  const toasts: string[] = [];
  let settings = false;

  const addToast = (text: string): void => {
    if (!toasts.includes(text)) toasts.push(text);
  };

  events.forEach((e) => {
    if (e.event_id) {
      if (seen.has(e.event_id)) return;
      seen.add(e.event_id);
      if (seen.size > SEEN_LIMIT) {
        const oldest = seen.values().next().value;
        if (oldest !== undefined) seen.delete(oldest);
      }
    }

    if (e.type === 'grievance.settings') {
      settings = true;
      addToast(SETTINGS_TOAST);
      return;
    }
    if (e.type !== 'grievance.message' && e.type !== 'grievance.changed') return;

    const ref = e.payload?.ref;
    const action = e.payload?.action;
    if (ref) refs.add(ref);
    if (ref && action) {
      const text = TOAST_BY_ACTION[action]?.(ref);
      if (text) addToast(text);
    }
  });

  return { refs: [...refs], settings, toasts };
};
