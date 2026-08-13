// Personality (Big Five / OCEAN) endpoints — PERSONALITY_API_HANDOFF. Three hosts:
//  • questionsHost (z0c0fzo9mj …/{stage}) — fetch all questions + submit one answer.
//  • reportHost    (612se6iky0 …/{stage}) — the scored per-semester report.
//  • main `api`    (apiBaseUrl)            — the PDF download (presigned S3 url).
// The stage segment comes from env.environment.appEnvironment (test / vapt) — the app's
// equivalent of the doc's VITE_LAMBDA_ENV. DTO→VM mapping lives here so hooks/screen stay thin.
// Scoring is SERVER-side: the app never computes trait scores; it submits answers and fetches
// the report. Neuroticism is shown RAW (high = more reactive), per product decision.
import { api, apiFor } from '@core/api';
import { env } from '@core/config/env';
import { logger } from '@core/utils';

import type { Scores, TraitKey } from '../types';

const stage = env.environment.appEnvironment;
const questionsHost = apiFor(`https://z0c0fzo9mj.execute-api.ap-south-1.amazonaws.com/${stage}`);
const reportHost = apiFor(`https://612se6iky0.execute-api.ap-south-1.amazonaws.com/${stage}`);

const safeMap = <U>(label: string, fn: () => U): U => {
  try {
    return fn();
  } catch (err) {
    logger.error(err, { label: `personality:${label}` });
    throw err;
  }
};

// API returns full English trait names; the UI keys everything by single letter.
const TRAIT_KEY: Record<string, TraitKey> = {
  openness: 'O',
  conscientiousness: 'C',
  extraversion: 'E',
  agreeableness: 'A',
  neuroticism: 'N',
};
const TRAIT_KEYS: TraitKey[] = ['O', 'C', 'E', 'A', 'N'];

// ── wire DTOs (handoff shapes) ──
interface QuestionDTO {
  id: number;
  name: string;
  option_id?: 1 | 2 | 3 | 4 | 5; // present only in `done`
}
interface QuestionsDTO {
  body?: { to_be_done?: QuestionDTO[]; done?: QuestionDTO[] };
}
interface ScoresDTO {
  extraversion?: number;
  agreeableness?: number;
  conscientiousness?: number;
  neuroticism?: number;
  openness?: number;
}
interface FacetDTO {
  trait_text?: string;
  insight?: string;
  facets?: string[];
}
interface ActionBlockDTO {
  title?: string;
  action_items?: { text?: string; highlights?: string[] }[];
}
interface SimilarStudentDTO {
  id?: number;
  name?: string;
  match_pct?: number;
  profile_type?: string;
}
interface AllStudentScoreDTO {
  id?: number;
  name?: string;
  semester_id?: string;
  extraversion_score?: number;
  agreeableness_score?: number;
  conscientiousness_score?: number;
  neuroticism_score?: number;
  openness_score?: number;
}
interface ReportDataDTO {
  test_completed_date?: string;
  student_name?: string;
  scores?: ScoresDTO;
  trait_texts?: Record<string, string> | null;
  facets_json?: Record<string, FacetDTO> | null;
  strengths_text?: string | null;
  growth_text?: string | null;
  how_to_study_and_work?: ActionBlockDTO[] | null;
  profile_type?: string;
  tagline?: string;
  similar_students?: SimilarStudentDTO[];
  all_students_score?: AllStudentScoreDTO[];
}
interface ReportDTO {
  status?: number;
  data?: ReportDataDTO;
}
interface DownloadDTO {
  status?: number;
  message?: string;
  pdf_url?: string;
}

// ── view models (what the hooks/screen consume) ──
export interface PersonalityQuestion {
  id: number;
  name: string;
  /** Set for already-answered questions (resume). 1–5 Likert. */
  optionId?: number;
}
export interface PersonalityQuestions {
  toBeDone: PersonalityQuestion[];
  done: PersonalityQuestion[];
  total: number;
}
export interface StudyBlock {
  title: string;
  items: { text: string; highlights: string[] }[];
}
export interface TraitInsight {
  /** API trait_texts paragraph (per trait), or '' when the report isn't generated yet. */
  text: string;
  /** facets_json entry — the insight line + facet chips. */
  insight: string;
  facets: string[];
}
export interface SimilarPeerVM {
  id: number;
  name: string;
  matchPct: number;
  profileType?: string;
}
export interface PeerScoreVM {
  id: number;
  name: string;
  semesterId: string;
  scores: Scores;
}
export interface PersonalityReport {
  completedDate: string;
  studentName: string;
  scores: Scores; // 0–100 per trait; N is RAW neuroticism
  /** null until the async report is generated (scores may still be present). */
  traitTexts: Record<TraitKey, string> | null;
  insights: Record<TraitKey, TraitInsight> | null;
  strengthsMd: string | null;
  growthMd: string | null;
  studyBlocks: StudyBlock[] | null;
  profileType?: string;
  tagline?: string;
  similar: SimilarPeerVM[];
  allScores: PeerScoreVM[];
  /** true when all 5 trait scores are non-zero — the report is fully generated & shows in history. */
  generated: boolean;
}

const zeroScores = (): Scores => ({ O: 0, C: 0, E: 0, A: 0, N: 0 });

const mapScores = (s: ScoresDTO | undefined): Scores => ({
  O: s?.openness ?? 0,
  C: s?.conscientiousness ?? 0,
  E: s?.extraversion ?? 0,
  A: s?.agreeableness ?? 0,
  N: s?.neuroticism ?? 0, // RAW neuroticism (high = more reactive)
});

// Re-key a full-name-keyed map (trait_texts / facets_json) to TraitKey.
const rekey = <V>(obj: Record<string, V> | null | undefined): Record<TraitKey, V> | null => {
  if (!obj) return null;
  const out = {} as Record<TraitKey, V>;
  let any = false;
  Object.entries(obj).forEach(([name, v]) => {
    const k = TRAIT_KEY[name.toLowerCase()];
    if (k) {
      out[k] = v;
      any = true;
    }
  });
  return any ? out : null;
};

// Our own five scores for the queried semester, taken from `all_students_score`. Matched on the
// logged-in student id AND the queried semester — PER-004/PER-013: `all_students_score` can echo the
// student's row for a semester they never completed (or a stale/other-semester row); without the
// `semester_id` guard those phantom rows made an un-taken semester look "generated" (a fake Sem N in
// Previous Reports + Change-Over-Time) and could attribute the wrong semester's values to the report.
const myScoresFromAll = (
  rows: AllStudentScoreDTO[] | undefined,
  myId: number,
  semId: number,
): Scores | null => {
  const row = myId
    ? rows?.find((p) => p.id === myId && (semId <= 0 || Number(p.semester_id) === semId))
    : undefined;
  return row
    ? {
        O: row.openness_score ?? 0,
        C: row.conscientiousness_score ?? 0,
        E: row.extraversion_score ?? 0,
        A: row.agreeableness_score ?? 0,
        N: row.neuroticism_score ?? 0,
      }
    : null;
};

const mapReport = (d: ReportDataDTO, myId = 0, semId = 0): PersonalityReport => {
  // PER-013 — prefer the report's own top-level `scores` (the SAME source the web report/PDF use) so
  // the in-app report agrees with web and doesn't drift when reopened. `all_students_score` is only a
  // fallback for PAST semesters (where the top-level scores can come back empty) — and it's now
  // semester-scoped (see myScoresFromAll) so it can't leak another semester's values.
  const dScores = mapScores(d.scores);
  const hasDScores = TRAIT_KEYS.some((k) => dScores[k] > 0);
  const scores = hasDScores
    ? dScores
    : (myScoresFromAll(d.all_students_score, myId, semId) ?? dScores);
  const traitTexts = rekey<string>(d.trait_texts ?? null);
  const facetsByKey = rekey<FacetDTO>(d.facets_json ?? null);
  const insights: Record<TraitKey, TraitInsight> | null = facetsByKey
    ? (Object.fromEntries(
        TRAIT_KEYS.map((k) => [
          k,
          {
            text: traitTexts?.[k] ?? '',
            insight: facetsByKey[k]?.insight ?? '',
            facets: facetsByKey[k]?.facets ?? [],
          },
        ]),
      ) as Record<TraitKey, TraitInsight>)
    : null;
  const studyBlocks: StudyBlock[] | null = d.how_to_study_and_work
    ? d.how_to_study_and_work.map((b) => ({
        title: b.title ?? '',
        items: (b.action_items ?? []).map((it) => ({
          text: it.text ?? '',
          highlights: it.highlights ?? [],
        })),
      }))
    : null;
  const similar: SimilarPeerVM[] = (d.similar_students ?? []).map((p) => ({
    id: p.id ?? 0,
    name: p.name ?? '',
    // PER-003 — keep one decimal so the in-app match % lines up with the downloaded PDF (which prints
    // decimals); integer rounding here made the page and the PDF disagree. (BE to confirm the PDF's
    // exact precision — if it differs from 1dp, align this to match.)
    matchPct: Math.round((p.match_pct ?? 0) * 10) / 10,
    profileType: p.profile_type,
  }));
  const allScores: PeerScoreVM[] = (d.all_students_score ?? []).map((p) => ({
    id: p.id ?? 0,
    name: p.name ?? '',
    semesterId: p.semester_id ?? '',
    scores: {
      O: p.openness_score ?? 0,
      C: p.conscientiousness_score ?? 0,
      E: p.extraversion_score ?? 0,
      A: p.agreeableness_score ?? 0,
      N: p.neuroticism_score ?? 0,
    },
  }));
  const generated = TRAIT_KEYS.every((k) => scores[k] > 0);
  return {
    completedDate: d.test_completed_date ?? '',
    studentName: d.student_name ?? '',
    scores,
    traitTexts,
    insights,
    strengthsMd: d.strengths_text ?? null,
    growthMd: d.growth_text ?? null,
    studyBlocks,
    profileType: d.profile_type,
    tagline: d.tagline,
    similar,
    allScores,
    generated,
  };
};

/** Peer match % from the doc's euclidean formula (all 5 traits, RAW). */
export const peerMatchPct = (a: Scores, b: Scores): number => {
  const dist = Math.sqrt(TRAIT_KEYS.reduce((s, k) => s + (a[k] - b[k]) ** 2, 0));
  return Math.round((1 - dist / Math.sqrt(5 * 10000)) * 100);
};

export const personalityApi = {
  /** 1 — all 44 questions, split into unanswered (to_be_done) + answered (done). */
  getQuestions: (): Promise<PersonalityQuestions> =>
    questionsHost
      .get<QuestionsDTO>('/personality_assessment/', { params: { send_all: 1 } })
      .then((res) =>
        safeMap('questions', () => {
          const toBeDone = (res.body?.to_be_done ?? []).map((q) => ({ id: q.id, name: q.name }));
          const done = (res.body?.done ?? []).map((q) => ({
            id: q.id,
            name: q.name,
            optionId: q.option_id,
          }));
          return { toBeDone, done, total: toBeDone.length + done.length };
        }),
      ),

  /** 2 — submit ONE answer (trigger_id=6). Write-over-GET; response body is ignored. The
   *  caller guards with ensureOnline (the offline chokepoint treats a GET as a silent read). */
  submitAnswer: (questionId: number, optionId: number): Promise<void> =>
    questionsHost
      .get('/personality_assessment/', {
        params: { trigger_id: 6, question_id: questionId, option_id: optionId },
      })
      .then(() => undefined),

  /** 3 — scored report for a semester. 404 ⇒ no report for that sem (history filters it out). */
  getReport: (semId: number, myId = 0): Promise<PersonalityReport> =>
    reportHost
      .get<ReportDTO>('/personalityAssessment/getPersonalityReport', { params: { sem_id: semId } })
      .then((res) => safeMap('report', () => mapReport(res.data ?? {}, myId, semId))),

  /** 4 — presigned S3 PDF url (main api host). `color` = optional hex brand tint. */
  downloadReport: (semId: number, color?: string): Promise<string> =>
    api
      .get<DownloadDTO>('/downloadPersonalityReport', {
        params: { sem_id: semId, ...(color ? { color } : {}) },
      })
      .then((res) => res.pdf_url ?? ''),
};

export { zeroScores };
