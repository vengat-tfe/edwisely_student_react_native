// Navigation param list for the Catch-up tracks module.
export type CatchupStackParamList = {
  CatchupHome: undefined;
  /**
   * The API-driven track runner (GET /getTrack?track_id=). buildTrack callers seed
   * the track query cache before navigating, so a fresh build opens instantly.
   */
  TrackRunner: { trackId: number };
};
