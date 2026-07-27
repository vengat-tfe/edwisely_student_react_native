import type { TopicRef } from './apiTypes';

// Navigation param list for the Catch-up tracks module.
export type CatchupStackParamList = {
  /** `insightsCsm` (optional) deep-opens the Course-insights tab on that subject —
   *  used by the Logs & outcomes "See related course insights" jump (BUG_012).
   *  `buildCsm` + `buildTopics` carry a build-a-track intent from a home Insight
   *  (dest 'improve'): POST /buildTrack {csm, topics} → open the runner directly. */
  CatchupHome: { insightsCsm?: number; buildCsm?: number; buildTopics?: TopicRef[] } | undefined;
  /**
   * The API-driven track runner (GET /getTrack?track_id=). buildTrack callers seed
   * the track query cache before navigating, so a fresh build opens instantly.
   */
  TrackRunner: { trackId: number };
};
