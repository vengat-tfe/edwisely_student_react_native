// Push-notification → screen resolver. Activity-wall pushes carry
//   data: { feature_id, feature, type, test_id }
// (every value a STRING — FCM data is string-only; `test_id` is the activity id for EVERY feature).
// Mirrors WallScreen.onAction's Start/Resume targets: features with an instructions / start page
// open it directly. Live (2/10) opens the join-code entry screen. Everything else (case study,
// announcement, …) opens the Activity Wall with a `focus` → the wall finds that card, scrolls to it
// and taps it programmatically, so the card's own logic runs (selection screen, popup, …). A push
// with no `feature_id` isn't an activity push → null (just open the app).
//
// Pure + UI-free: the app layer (usePushNotificationRedirect) decides WHEN to navigate (session
// restored, logged in, navigator ready) and how to stack it (wall underneath, so Back → wall).

const LIVE_CLASS_FEATURE_ID = 28;

/** Route name of the wall itself — the fallback destination. */
export const ACTIVITY_WALL_ROUTE = 'activitywall';

export interface PushTarget {
  /** Root route (module nav name). `activitywall` alone = open the wall. */
  route: string;
  /** Nested-navigator params: `{ screen, params }`. Omitted for a plain (unfocused) wall. */
  params?: { screen: string; params?: object };
}

const toInt = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim()) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** Pull the FCM `data` object out of a RemoteMessage (or accept a bare data object). */
export const pushDataOf = (msg: Record<string, unknown> | null | undefined) => {
  if (!msg) return null;
  const data = (msg.data ?? msg) as Record<string, unknown> | undefined;
  return data && typeof data === 'object' ? data : null;
};

export const resolvePushTarget = (
  data: Record<string, unknown> | null | undefined,
): PushTarget | null => {
  const featureId = toInt(data?.feature_id);
  if (featureId == null) return null; // not an activity push — just open the app
  const wall: PushTarget = { route: ACTIVITY_WALL_ROUTE };
  // Live Class (28) pushes carry the class id in `live_class_id` / `entity_id`, NOT `test_id`
  // (Live Class handoff §7: check-in started, RSVP reminder, cancelled, rescheduled). Tap → the
  // class detail; a check-in push sets `checkin` so the detail refetches and shows the banner.
  if (featureId === LIVE_CLASS_FEATURE_ID) {
    const classId = toInt(data?.live_class_id) ?? toInt(data?.entity_id);
    // (A brand without the module falls back to the wall in usePushNotificationRedirect.)
    if (classId == null) return wall;
    return {
      route: 'live-class',
      params: {
        screen: 'LiveClassDetail',
        params: { liveClassId: classId, checkin: data?.checkin_id != null },
      },
    };
  }
  const id = toInt(data?.test_id);
  if (id == null) return wall;

  switch (featureId) {
    case 1: // Objective test → Intro (instructions); it re-checks attempt/status server-side.
      return {
        route: 'assessments',
        params: {
          screen: 'AssessmentsIntro',
          params: { kind: 'obj', testId: id, origin: ACTIVITY_WALL_ROUTE },
        },
      };
    case 32: // Adaptive (IRT) test → Intro.
      return {
        route: 'assessments',
        params: {
          screen: 'AssessmentsIntro',
          params: { kind: 'adp', testId: id, origin: ACTIVITY_WALL_ROUTE },
        },
      };
    case 4: // Coding assessment → Instructions.
      return {
        route: 'coding-assessment',
        params: { screen: 'CodingAssessmentInstructions', params: { id: String(id) } },
      };
    case 3: // Subjective → its flow (opens on the instructions hero).
      return {
        route: 'subjective',
        params: { screen: 'Subjective', params: { questionnaireId: id } },
      };
    case 44: // Curiosity assessment → Intro.
      return {
        route: 'stu-curiosity-assessment',
        params: { screen: 'Intro', params: { assessmentId: String(id) } },
      };
    case 27: // Project → detail.
      return {
        route: 'projects',
        params: { screen: 'ProjectsDetail', params: { projectId: String(id) } },
      };
    case 2: // Live Interactive Teaching / Live survey — the push has no session code, so open the
    case 10: // code-entry (JoinSession without a code) screen.
      return { route: 'live-interactive-teaching', params: { screen: 'JoinSession' } };
    // Case study (34 — needs the wall's selection window), announcements (26) and anything else →
    // the wall, focused on this card (auto scroll + tap). Not found → the wall as-is.
    default:
      return {
        route: ACTIVITY_WALL_ROUTE,
        params: { screen: 'ActivitywallHome', params: { focus: { featureId, activityId: id } } },
      };
  }
};
