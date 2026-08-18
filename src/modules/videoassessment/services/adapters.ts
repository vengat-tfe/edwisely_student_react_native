// Map raw Video Assessment v2 API responses → the prototype view-model (Assessment/Question),
// so the screens keep consuming the same shape. Fields the API does NOT send are left empty
// and flagged here (the design shows them; the backend doesn't provide them yet):
//   • Question: level (Bloom), diff (difficulty), topics, tip — not in getTest/results.
//   • Assessment: code, section — not in getTest.
//   • AI-insights (confidence, insights, pacing, delivery, vocab) — come from getStudentVideoAiEval,
//     whose blob shape is undocumented, so they're left empty until that's mapped.
import type {
  GetTestResponse,
  RawResultQuestion,
  RawTestQuestion,
  StudentAssessmentResults,
} from '../apiTypes';
import type { Assessment, Question } from '../types';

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
const takeQuestion = (q: RawTestQuestion): Question => ({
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
});

export const assessmentFromTest = (t: GetTestResponse): Assessment => {
  const sortedQuestions = [...t.questions].sort((a, b) => a.order - b.order);
  // resume_test → land directly on the first not-yet-attempted question (skipping
  // Instructions/System Check). Only attempts_used (a plain number) decides the POSITION;
  // prior take history isn't reconstructed — see Assessment.resumeAt's doc comment for why.
  // All questions already attempted → resume at the last one rather than falling off the end.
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
    prepSec: t.prep_time_duration,
    maxRecordSec: Math.max(0, ...t.questions.map((q) => q.max_duration ?? 0)),
    minRecordSec: Math.min(...t.questions.map((q) => q.min_duration ?? 0).filter((n) => n > 0), 0),
    maxAttempts: t.max_attempts_per_question,
    instructions: t.description ? [t.description] : [], // ⚠ API has no "how it works" list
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
          forceFullscreen: t.proctoring.force_fullscreen === 1,
          disableCopyPaste: t.proctoring.disable_copy_paste === 1,
          lockTab: t.proctoring.lock_tab === 1,
        }
      : undefined,
  };
};

/* ── getStudentAssessmentResults → Assessment (the results flow) ────────────── */
const resultQuestion = (q: RawResultQuestion, i: number): Question => {
  const { score, marks } = parseFraction(q.grade);
  // Real criteria names are likely full labels (e.g. "Content Accuracy & Subject Mastery"), not
  // the bare "content"/"coherence" this originally matched exactly — that would silently score
  // 0 against real data. Match by SUBSTRING first; if the backend's naming doesn't contain
  // either word at all, fall back to POSITION (criteria are Content-then-Coherence per the UI's
  // own fixed row order) rather than showing a false 0.
  const byName = (needle: string, index: number): number => {
    const hit = q.criteria.find((c) => c.name.toLowerCase().includes(needle));
    if (hit) return hit.percent;
    return q.criteria[index]?.percent ?? 0;
  };
  return {
    id: displayId(i + 1),
    qid: q.id,
    level: '', // ⚠ not in results
    diff: '', // ⚠ not in results
    topics: [], // ⚠ not in results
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
    confidence: [], // ⚠ AI-insights blob (getStudentVideoAiEval) — not mapped yet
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
  const total = parseFraction(r.assessment_overview?.final_marks);
  return {
    title: r.test_name,
    course: r.subject_name,
    code: '',
    section: '',
    totalMarks: total.marks,
    scored: total.score,
    prepSec: 0,
    maxRecordSec: 0,
    minRecordSec: 0,
    maxAttempts: 0,
    instructions: [],
    questions: r.questions.map(resultQuestion),
  };
};
