// Logs & outcomes endpoints. These live on the STUDENT remediation Lambda (its own
// API Gateway host — NOT the auth/app host), so we bind a scoped client to it. Same
// axios instance ⇒ the student JWT is attached and the {status,message,data} envelope
// + global error handling still apply. (FRONTEND_HANDOFF — student side.)
import { apiFor } from '@core/api';
import { pickByEnv } from '@core/config/env';

import type { ApiEnvelope, ImproveLogData, LogTab } from '../types';

// STUDENT remediation Lambda. Only the trailing stage differs (/test vs /prod).
const STUDENT_BASE_URL = pickByEnv({
  staging: 'https://qtvwob5970.execute-api.ap-south-1.amazonaws.com/test',
  production: 'https://qtvwob5970.execute-api.ap-south-1.amazonaws.com/prod',
});

const sc = apiFor(STUDENT_BASE_URL);

const unwrap = <T>(envelope: ApiEnvelope<T>): T => envelope.data;

export const outcomesApi = {
  /**
   * GET /getImproveLog[?tab=] — stats + the outcome log. The web app omits the
   * param for 'all' and sends tab=from_insights / tab=my_practice for the filters.
   */
  getImproveLog: (tab: LogTab = 'all'): Promise<ImproveLogData> =>
    sc
      .get<
        ApiEnvelope<ImproveLogData>
      >('/getImproveLog', tab === 'all' ? undefined : { params: { tab } })
      .then(unwrap),
};
