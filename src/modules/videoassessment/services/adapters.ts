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

export const assessmentFromTest = (t: GetTestResponse): Assessment => ({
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
  questions: [...t.questions].sort((a, b) => a.order - b.order).map(takeQuestion),
  proctoringEvents: Object.fromEntries(
    (t.proctoring_events ?? []).map((e) => [e.event_code, e.id]),
  ),
});

/* ── getStudentAssessmentResults → Assessment (the results flow) ────────────── */
const resultQuestion = (q: RawResultQuestion, i: number): Question => {
  const { score, marks } = parseFraction(q.grade);
  const byName = (name: string): number =>
    q.criteria.find((c) => c.name.toLowerCase() === name)?.percent ?? 0;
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
    eval: { content: byName('content'), coherence: byName('coherence') },
    summary: q.summary,
    // API sends timestamped lines; the prototype renders a plain string[] (its own timestamps).
    transcript: q.transcript.map((t) => t.text),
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
