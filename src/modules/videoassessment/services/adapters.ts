// Map raw Video Assessment v2 API responses → the prototype view-model (Assessment/Question),
// so the screens keep consuming the same shape. Fields the API does NOT send are left empty
// and flagged here (the design shows them; the backend doesn't provide them yet):
//   • Question: level (Bloom), diff (difficulty), topics — now sent by
//     getStudentAssessmentResults (blooms_level/difficulty_level/topics), but still NOT in
//     getTest, so the take-flow (takeQuestion, below) still can't show them. tip is unused.
//   • Assessment: code, section — now sent by getStudentAssessmentResults
//     (subject_code/section_name), but still NOT in getTest, so Instructions/Done (fed by
//     getTest) still show blank.
//   • AI-insights — mapAiEvalBlob (below) maps the confidently-shaped parts of
//     getStudentVideoAiEval's blob (confidence, pacingNote, delivery, vocab, strengths,
//     improve). insights/pacing stay empty — their per-item shape was never specified in the
//     blob's own docs, so guessing one risks showing garbled data instead of nothing.
import type {
  GetTestResponse,
  RawResultCriteria,
  RawResultQuestion,
  RawTestQuestion,
  StudentAssessmentResults,
  VideoAiEvalBlob,
} from '../apiTypes';
import type { Assessment, Question, Take } from '../types';

const displayId = (order: number): string => `Q:${String(order).padStart(2, '0')}`;

/** "17/20" → { score: 17, marks: 20 }. Tolerates spaces / missing denominator. */
const parseFraction = (s: string | undefined): { score: number; marks: number } => {
  const m = /(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)/.exec(s ?? '');
  return m ? { score: Number(m[1]), marks: Number(m[2]) } : { score: 0, marks: 0 };
};

/** Empty results-only fields, so a take-flow Question satisfies the full type. */
const EMPTY_RESULT: Omit<
  Question,
  'id' | 'qid' | 'level' | 'diff' | 'topics' | 'marks' | 'q' | 'tip' | 'instructions'
> = {
  score: 0,
  dur: 0,
  eval: { content: 0, coherence: 0 },
  summary: '',
  transcript: [],
  confidence: [],
  insights: [],
  pacing: [],
  pacingNote: '',
  delivery: [],
  vocab: [],
  strengths: [],
  improve: [],
};

/* ── getTest → Assessment (the record flow: landing / system-check / record) ── */
const takeQuestion = (q: RawTestQuestion): Question => {
  // A 'skipped' row records that the student explicitly skipped, not an actual take — excluded
  // from priorTakes (which seeds the takes-picker); ordered by attempt_number so take 1 is
  // always first regardless of what order the API lists them in.
  const real = (q.recordings ?? [])
    .filter((r) => r.status !== 'skipped')
    .sort((a, b) => a.attempt_number - b.attempt_number);
  const priorTakes: Take[] = real.map((r) => ({ dur: r.duration, videoUrl: r.video_url }));
  const priorSelectedIndex = real.findIndex((r) => r.is_selected === 1);
  return {
    id: displayId(q.order),
    qid: q.id,
    level: '', // ⚠ not in API
    diff: '', // ⚠ not in API
    topics: [], // ⚠ not in API
    marks: q.marks,
    q: q.name,
    tip: '', // ⚠ not in API (per-question `instructions` is the closest)
    instructions: q.instructions ? [q.instructions] : [],
    ...EMPTY_RESULT,
    priorTakes,
    priorSelectedIndex: priorSelectedIndex === -1 ? undefined : priorSelectedIndex,
  };
};

// The getTest API has no "how it works" list (only a faculty description + per-question
// instructions), so show a fixed generic set — same approach objective/adaptive intros take
// (IntroScreen's OBJ_INSTRUCTIONS / ADP_INSTRUCTIONS). Number/duration-agnostic: the real
// prep/takes/marks are shown in the stat grid, so don't hard-code them here. The faculty
// description is kept separately (Assessment.description) and shown in its own card.
const VIDEO_INSTRUCTIONS = [
  'Each question asks for a spoken answer that you record on camera.',
  'You get a short preparation time before recording starts for each question.',
  'You can re-record up to the allowed number of takes per question before moving on.',
  'Keep your face clearly visible and centred in the frame throughout the recording.',
];

export const assessmentFromTest = (t: GetTestResponse): Assessment => {
  const sortedQuestions = [...t.questions].sort((a, b) => a.order - b.order);
  // resume_test → land directly on the first not-yet-attempted question (skipping
  // Instructions/System Check). attempts_used decides the POSITION; each question's own
  // prior takes are separately reconstructed in takeQuestion (above) via priorTakes/
  // priorSelectedIndex. All questions already attempted → resume at the last one rather
  // than falling off the end.
  let resumeAt: number | null = null;
  if (t.resume_test === 1) {
    const firstUnattempted = sortedQuestions.findIndex((q) => q.attempts_used === 0);
    resumeAt = firstUnattempted === -1 ? sortedQuestions.length - 1 : firstUnattempted;
  }
  return {
    title: t.name,
    course: t.subject_name,
    code: '', // ⚠ not in API
    section: '', // ⚠ not in API
    totalMarks: t.questions.reduce((sum, q) => sum + (q.marks ?? 0), 0),
    scored: 0,
    // prep_time is per-question in the real API (no top-level prep_time_duration exists) —
    // take the largest, matching how maxRecordSec is derived below.
    prepSec: Math.max(0, ...t.questions.map((q) => q.prep_time ?? 0)),
    maxRecordSec: Math.max(0, ...t.questions.map((q) => q.max_duration ?? 0)),
    minRecordSec: Math.min(...t.questions.map((q) => q.min_duration ?? 0).filter((n) => n > 0), 0),
    maxAttempts: t.max_attempts_per_question,
    instructions: VIDEO_INSTRUCTIONS, // generic "how it works" — API has no such list
    description: t.description ?? '', // faculty description — shown in its own card
    questions: sortedQuestions.map(takeQuestion),
    proctoringEvents: Object.fromEntries(
      (t.proctoring_events ?? []).map((e) => [e.event_code, e.id]),
    ),
    // diff_face_limit is deliberately NOT mapped: detecting a DIFFERENT face than the one
    // enrolled requires face-matching against an enrolled descriptor, which needs
    // uploadFacialFeaturesV2 (not wired yet — see the registration gap). Only the two limits
    // the app can actually enforce today (tab-switch, multi-face) are carried through.
    restrictiveConfig: t.restrictive_config
      ? {
          enabled: t.restrictive_config.enabled,
          tabSwitchLimit: t.restrictive_config.tab_switch_limit,
          multiFaceLimit: t.restrictive_config.multi_face_limit,
          currentViolations: {
            tabSwitches: t.restrictive_config.current_violations?.tab_switches ?? 0,
            multiFace: t.restrictive_config.current_violations?.multi_face ?? 0,
          },
        }
      : undefined,
    timeLimitMin: t.timelimit,
    remainingMin: t.remaining_test_duration,
    expiryAt: t.date_of_expiry || undefined,
    resumeAt,
    proctoring: t.proctoring
      ? {
          cameraRequired: t.proctoring.camera_required === 1,
          forceFullscreen: t.proctoring.force_fullscreen === 1,
          // Mapped for completeness, but deliberately unenforced HERE: a video assessment has
          // no text entry anywhere in the module (answers are recorded video), so there is no
          // surface for copy/paste to happen on. The objective/coding modules are where this
          // flag does real work. Do not "wire it up" without a text input to guard.
          disableCopyPaste: t.proctoring.disable_copy_paste === 1,
          lockTab: t.proctoring.lock_tab === 1,
        }
      : undefined,
  };
};

/* ── getStudentAssessmentResults → Assessment (the results flow) ────────────── */
const resultQuestion = (q: RawResultQuestion, i: number): Question => {
  const { score, marks } = parseFraction(q.grade);
  // Real criteria names are full labels (e.g. "Content Accuracy & Subject Mastery") — matched
  // by SUBSTRING; if the backend's naming doesn't contain either word at all, fall back to
  // POSITION (criteria are Content-then-Coherence per the UI's own fixed row order) rather than
  // showing a false 0. A newer sample response uses `score_percent` instead of `percent` —
  // read either, whichever is present.
  const byName = (needle: string, index: number): number => {
    const hit = q.criteria.find((c) => c.name.toLowerCase().includes(needle));
    const pct = (c: RawResultCriteria | undefined): number | undefined =>
      c?.score_percent ?? c?.percent;
    return pct(hit) ?? pct(q.criteria[index]) ?? 0;
  };
  return {
    id: displayId(i + 1),
    qid: q.id,
    level: q.blooms_level ?? '',
    diff: q.difficulty_level ?? '',
    topics: q.topics ?? [],
    marks,
    q: q.text,
    tip: '',
    instructions: [],
    score,
    dur: 0,
    // criteria is a dynamic array; the prototype eval is fixed Content/Coherence.
    eval: { content: byName('content', 0), coherence: byName('coherence', 1) },
    summary: q.summary,
    // API sends timestamped lines; the prototype renders a plain string[] (its own timestamps).
    transcript: q.transcript.map((t) => t.text),
    videoUrl: q.video_url || undefined,
    // AI-eval blob (confidence/pacingNote/delivery/vocab/strengths/improve) is mapped
    // separately by mapAiEvalBlob and spread over this base question once the caller has
    // fetched getStudentVideoAiEval — insights/pacing stay empty (see that function's own
    // comment for why). These are the plain per-question grading feedback in the meantime.
    confidence: [],
    insights: [],
    pacing: [],
    pacingNote: '',
    delivery: [],
    vocab: [],
    strengths: q.feedback?.strengths ?? [],
    improve: q.feedback?.areas_of_improvement ?? [],
  };
};

export const assessmentFromResults = (r: StudentAssessmentResults): Assessment => {
  // A newer sample response uses `marks`; the original doc used `final_marks` — read either,
  // whichever the response actually carries.
  const total = parseFraction(r.assessment_overview?.marks ?? r.assessment_overview?.final_marks);
  return {
    title: r.test_name,
    course: r.subject_name,
    code: r.subject_code ?? '',
    section: r.section_name ?? '',
    totalMarks: total.marks,
    scored: total.score,
    prepSec: 0,
    maxRecordSec: 0,
    minRecordSec: 0,
    maxAttempts: 0,
    instructions: [], // results view doesn't show the intro instructions
    description: '',
    questions: r.questions.map(resultQuestion),
  };
};

/** Maps the confidently-shaped parts of getStudentVideoAiEval's blob onto Question's AI-insight
 *  fields, for the caller to spread over a Question once status === 'generated'. `key_insights`/
 *  `concept_map` (→ insights/pacing) are deliberately left unmapped — their per-item shape was
 *  never specified, and guessing one risks silently showing garbled data instead of nothing.
 *  visual_scores is assumed 0..10 to match RadarChart's existing scale (d[1] / 10) — not
 *  confirmed, but the only scale that already has a real UI contract to match. */
export const mapAiEvalBlob = (blob: VideoAiEvalBlob | undefined): Partial<Question> => {
  if (!blob) return {};
  const vs = blob.visual_scores;
  const deliveryPairs: [string, number | undefined][] = [
    ['Eye engagement', vs?.eye_engagement],
    ['Body language', vs?.body_language],
    ['Delivery confidence', vs?.delivery_confidence],
    ['Energy & engagement', vs?.energy_and_engagement],
    ['Presentation professionalism', vs?.presentation_professionalism],
  ];
  const delivery = deliveryPairs.filter((pair): pair is [string, number] => pair[1] != null);
  const rawVocab = blob.speech_quality?.technical_vocabulary_used;
  const vocab = Array.isArray(rawVocab)
    ? rawVocab.filter((v): v is string => typeof v === 'string')
    : [];
  return {
    confidence: blob.confidence_arc ?? [],
    pacingNote: blob.pacing_verdict ?? '',
    delivery,
    vocab,
    strengths: blob.what_worked ?? [],
    improve: blob.what_to_improve ?? [],
  };
};
