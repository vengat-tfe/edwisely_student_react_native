// Real Student Dashboard V2 API (student_web_dashboard_apis_v2). Scoped to its own
// API-Gateway via apiFor() — token injection + envelope `{status,message,data}` error
// handling come from @core/api. The To-Do endpoint lives on a SEPARATE gateway.
// Field → view-model mapping is added per-section as sample responses land; for now
// these return the raw `data` so we can confirm shapes against the live app.
import { apiFor } from '@core/api';
import { env } from '@core/config/env';
import { logger } from '@core/utils';

// From the "Student Dashboard V2" Postman collection. The env stage (test/prod) is the single
// source in environments.ts (env.environment.appEnvironment).
const E = env.environment.appEnvironment;
const dash = apiFor(`https://4c5ie0ug5h.execute-api.ap-south-1.amazonaws.com/${E}`);
const todo = apiFor(`https://rma2yovfd6.execute-api.ap-south-1.amazonaws.com/${E}`);
// Insights & Actions WRITE gateway (act / plan / dismiss a card).
const insights = apiFor(`https://ak9s4kzi0c.execute-api.ap-south-1.amazonaws.com/${E}`);

interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

// getFeaturesList → feature_id ↔ display_name (Objective / Live / Subjective / Coding…).
export interface Feature {
  feature_id: number;
  display_name: string;
}

// A section entry in user_layout / default_layout.
export interface LayoutSection {
  section_key: string;
  section_title: string;
  column_no: number;
  display_order: number;
  is_visible: 0 | 1;
}
export interface DashboardLayout {
  default_layout: LayoutSection[];
  user_layout: LayoutSection[];
}

export type DeviceType = 'web' | 'mobile';
export type SectionView = 'full' | 'preview';

// ── getDashboardSectionV2 coalescer ────────────────────────────────────────────────────
// Every section query is still its OWN React Query (its own key + invalidation), but the
// actual network is batched: getSection(...) calls that happen in the same microtask are
// merged into ONE `getDashboardSectionV2?section=a,b,c&view=...` request per `view`. This
// cuts the dashboard's first load from ~12 calls to a handful without touching any hook or
// the per-section invalidations elsewhere. See migration_of_dashbaord_apis.md.
//
// Each section's payload under `data.<section_key>` is byte-for-byte what V1 returned, so the
// existing mappers are reused unchanged. On a whole-request failure every waiter rejects, so
// each caller's `safe()` wrapper falls back to its empty value — same as a failed V1 call. On
// a PARTIAL failure the server returns the failed section's empty value (and lists it in
// `failed_sections`), so that section simply renders its empty state (no throw).
//
// `my_courses` is intentionally EXCLUDED from batching: it's the heaviest section, so it rides
// its own parallel single-section V2 call and never delays the combined paint.
const NO_BATCH = new Set<string>(['my_courses']);

interface SectionsV2Response {
  [key: string]: unknown;
  failed_sections?: string[];
}

// One combined request. A single-section call behaves like V1 (per the handoff doc).
const getSectionsV2 = async (sections: string[], view: SectionView): Promise<SectionsV2Response> =>
  (
    await dash.get<Envelope<SectionsV2Response>>(
      `/getDashboardSectionV2?tab=student_home&section=${sections.join(',')}&view=${view}`,
    )
  ).data;

type Waiter = { resolve: (v: unknown) => void; reject: (e: unknown) => void };
interface PendingBatch {
  sections: Set<string>;
  waiters: Map<string, Waiter[]>;
}
// Keyed by `view` so sections needing a different view don't share a request. Today every
// Home section uses `full`, so there's one group; kept per-view for correctness if a section
// ever needs `preview` (the only view that changes a payload — insights_actions).
const pendingByView = new Map<SectionView, PendingBatch>();
let flushScheduled = false;

const flushBatches = (): void => {
  flushScheduled = false;
  const batches = [...pendingByView.entries()];
  pendingByView.clear();
  for (const [view, pending] of batches) {
    const sections = [...pending.sections];
    void getSectionsV2(sections, view)
      .then((data) => {
        if (__DEV__ && Array.isArray(data.failed_sections) && data.failed_sections.length)
          logger.info('[dashboard] getDashboardSectionV2 failed_sections', data.failed_sections);
        // Resolve each waiter with its section's payload — exactly as V1 returned data[section]
        // (a failed section arrives as its empty value, so it maps to an empty state).
        for (const section of sections)
          pending.waiters.get(section)?.forEach((w) => w.resolve(data[section]));
      })
      .catch((err) => {
        for (const section of sections) pending.waiters.get(section)?.forEach((w) => w.reject(err));
      });
  }
};

const enqueueSection = <T>(section: string, view: SectionView): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    let pending = pendingByView.get(view);
    if (!pending) {
      pending = { sections: new Set(), waiters: new Map() };
      pendingByView.set(view, pending);
    }
    pending.sections.add(section);
    const list = pending.waiters.get(section) ?? [];
    list.push({ resolve: resolve as (v: unknown) => void, reject });
    pending.waiters.set(section, list);
    if (!flushScheduled) {
      flushScheduled = true;
      queueMicrotask(flushBatches);
    }
  });

export const dashboardRemote = {
  getFeatures: async (): Promise<Feature[]> =>
    (await dash.get<Envelope<Feature[]>>('/getFeaturesList')).data,

  getLayout: async (device: DeviceType): Promise<DashboardLayout> =>
    (
      await dash.get<Envelope<DashboardLayout>>(
        `/getDashboardLayout?dashboard_type=student_home&device_type=${device}`,
      )
    ).data,

  // Returns the section's payload (the `data[section]` object/array). Backed by the
  // getDashboardSectionV2 coalescer above: same-tick calls merge into one request per view.
  // `my_courses` skips the batch and fires its own single-section V2 call in parallel.
  getSection: async <T>(section: string, view: SectionView = 'full'): Promise<T> => {
    if (NO_BATCH.has(section)) {
      const data = await getSectionsV2([section], view);
      return data[section] as T;
    }
    return enqueueSection<T>(section, view);
  },

  // Mini activity wall for the home. (Postman 403s on this route — the gateway uses the
  // wrong authorizer — but the app's session token works. Shape confirmed live.)
  getActivityWallMini: async (): Promise<unknown> =>
    (await dash.get<Envelope<{ activities: unknown[] }>>('/getDashboardActivityWall')).data,

  // Full, paginated activity wall (semester scoped; optional phase filter e.g. 'to_do').
  // Distinct from the mini wall above — backs the dedicated Activity Wall list.
  getActivityWall: async (params: {
    semester_id: number;
    phase?: string;
    page?: number;
    page_size?: number;
  }): Promise<unknown> => {
    const q = new URLSearchParams({
      semester_id: String(params.semester_id),
      page: String(params.page ?? 1),
      page_size: String(params.page_size ?? 20),
    });
    if (params.phase) q.set('phase', params.phase);
    return (await dash.get<Envelope<unknown>>(`/getActivityWall?${q.toString()}`)).data;
  },

  // Mark an activity's results as seen (clears the "new results" badge).
  markSeenResults: (body: { activity_id: number; feature_id: number }): Promise<unknown> =>
    dash.post('/markSeenResults', body),

  updateLayout: (
    body:
      | { dashboard_type: 'student_home'; op: 'add' | 'remove'; section_key: string }
      | {
          dashboard_type: 'student_home';
          op: 'reorder';
          device_type: DeviceType;
          sections: { section_key: string; display_order: number }[];
        },
  ): Promise<unknown> => dash.post('/updateDashboardLayout', body),

  // To-Do (separate gateway). op_type: 1 add, 2 edit, 3 delete, 4 toggle.
  updateToDo: (body: {
    op_type: 1 | 2 | 3 | 4;
    task_id?: number;
    title?: string;
    task_status?: 0 | 1;
  }): Promise<unknown> => todo.post('/updateToDo', body),

  // ── Insights & Actions card writes (separate gateway) ──
  // Student opened the card's destination.
  actCard: (cardId: number): Promise<unknown> => insights.post('/actCard', { card_id: cardId }),
  // +Plan: schedule for a date (YYYY-MM-DD); pass null to unplan.
  planCard: (cardId: number, targetDate: string | null): Promise<unknown> =>
    insights.post('/planCard', { card_id: cardId, target_date: targetDate }),
  // Dismiss: removes it, won't resurface for a window.
  dismissCard: (cardId: number): Promise<unknown> =>
    insights.post('/dismissCard', { card_id: cardId }),
};
