import type { TopicRef } from './apiTypes';

// Navigation param list for the Catch-up tracks module.
export type CatchupStackParamList = {
  /** `insightsCsm` (optional) deep-opens the Course-insights tab on that subject —
   *  used by the Logs & outcomes "See related course insights" jump (BUG_012).
   *  `buildCsm` + `buildTopics` carry a build-a-track intent from a home Insight
   *  (dest 'improve'). Per the close-the-loop contract this is NOT an auto-build:
   *  it opens the topic picker PRE-SELECTED with those topics so the student can
   *  confirm/edit, then builds. `buildCardId` is the source card's id, sent as
   *  `source_card_id` so the card links to the track it produced. */
  CatchupHome:
    | { insightsCsm?: number; buildCsm?: number; buildTopics?: TopicRef[]; buildCardId?: number }
    | undefined;
  /**
   * The API-driven track runner (GET /getTrack?track_id=). buildTrack callers seed
   * the track query cache before navigating, so a fresh build opens instantly.
   * `expired` is a hint from the tracks list (round-2 §2.G/§3) so the runner locks
   * to view-only immediately, before getTrack resolves.
   */
  TrackRunner: { trackId: number; expired?: boolean };
};
