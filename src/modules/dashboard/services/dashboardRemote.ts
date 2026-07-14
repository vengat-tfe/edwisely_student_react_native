// Real Student Dashboard V2 API (student_web_dashboard_apis_v2). Scoped to its own
// API-Gateway via apiFor() — token injection + envelope `{status,message,data}` error
// handling come from @core/api. The To-Do endpoint lives on a SEPARATE gateway.
// Field → view-model mapping is added per-section as sample responses land; for now
// these return the raw `data` so we can confirm shapes against the live app.
import { apiFor } from '@core/api';
import { env } from '@core/config/env';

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

export const dashboardRemote = {
  getFeatures: async (): Promise<Feature[]> =>
    (await dash.get<Envelope<Feature[]>>('/getFeaturesList')).data,

  getLayout: async (device: DeviceType): Promise<DashboardLayout> =>
    (
      await dash.get<Envelope<DashboardLayout>>(
        `/getDashboardLayout?dashboard_type=student_home&device_type=${device}`,
      )
    ).data,

  // Returns the section's payload (the `data[section]` object/array). Typed loosely
  // until each section's fields are mapped to a view-model.
  getSection: async <T>(section: string, view: SectionView = 'full'): Promise<T> => {
    const env = await dash.get<Envelope<Record<string, T>>>(
      `/getDashboardSectionData?tab=student_home&section=${section}&view=${view}`,
    );
    return env.data[section] as T;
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
