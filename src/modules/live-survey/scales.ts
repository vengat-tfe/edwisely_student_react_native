// The fixed scale vocabularies. Only the 1-based POSITION is ever stored, so these
// are display labels — 1:1 with the prototype's SV_LIKERT / SV_EMOJI.
export const SV_LIKERT = [
  'Strongly disagree',
  'Disagree',
  'Neutral',
  'Agree',
  'Strongly agree',
] as const;

// The five faces match the faculty app and the web exactly. They drifted here at the
// ends — 😣 for Rough and 😄 for Great — so the same question showed one face to the
// student and another to the host. Only the POSITION is stored, so changing a glyph
// does not touch any recorded answer.
export const SV_EMOJI = [
  { e: '😞', l: 'Rough' },
  { e: '😕', l: 'Meh' },
  { e: '😐', l: 'OK' },
  { e: '🙂', l: 'Good' },
  { e: '🤩', l: 'Great' },
] as const;
