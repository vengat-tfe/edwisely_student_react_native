// Adaptive assessment RESULTS (MOB_012). Mirrors the web app, which routes adaptive
// "View Results" to `/assessment/adaptive/{test_id}` and calls `GET /adaptiveGetTest?test_id=`
// on this gateway host. Same `apiFor` seam as objectiveApi → Bearer token + offline/error
// handling still apply.
//
// ⚠️ The rich AdaptiveResultsScreen (ability model / topics / bloom's / …) is NOT wired to
// this response yet: it needs a COMPLETED adaptive test to map the success shape against, and
// none exist in the current account (every adaptive test returns "Test not found" on the web
// too). So for now the flow fetches the real endpoint and shows the real title + a graceful
// "Test not found" / "not available" state — exactly what the web shows for these empty tests.
// Wiring the full breakdown is a follow-up once a real adaptiveGetTest success payload is known.
import { apiFor } from '@core/api';
import { env } from '@core/config/env';

const adaptiveHost = apiFor(
  `https://g5yrbrzz1i.execute-api.ap-south-1.amazonaws.com/${env.environment.appEnvironment}`,
);

/** What the screen consumes: whether the backend has a result for this test, and its title. */
export interface AdaptiveResultInfo {
  found: boolean;
  title: string;
  raw: unknown;
}

interface AdaptiveEnvelope {
  status?: number;
  message?: string;
  data?: Record<string, unknown> | null;
}

export const adaptiveApi = {
  /** GET /adaptiveGetTest?test_id= — the web's adaptive-results endpoint. Returns
   *  `found:false` (mirroring the web's "Test not found") when the backend has no data. */
  getTest: (testId: number): Promise<AdaptiveResultInfo> =>
    adaptiveHost
      .get<AdaptiveEnvelope>('/adaptiveGetTest', { params: { test_id: testId } })
      .then((res) => {
        const data = res?.data ?? null;
        const msg = (res?.message ?? '').toLowerCase();
        const found = !!data && Object.keys(data).length > 0 && !msg.includes('not found');
        const title =
          (data?.name as string) || (data?.test_name as string) || (data?.title as string) || '';
        return { found, title, raw: data };
      }),
};
