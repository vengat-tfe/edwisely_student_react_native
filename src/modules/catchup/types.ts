// Navigation param list for the Catch-up tracks module.
export type CatchupStackParamList = {
  CatchupHome: undefined;
  /** The auto-built track runner. Tone is fixed to plum primary (prototype). */
  TrackRunner: { topic: string; course?: string };
};
