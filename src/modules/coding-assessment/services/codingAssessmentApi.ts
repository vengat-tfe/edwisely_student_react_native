import { api } from '@core/api';

import type {
  CodingTest,
  CodingTestItem,
  Difficulty,
  Language,
  Problem,
  ProblemResult,
  ProctoringConfig,
} from '../types';

// ─── Sphere Engine compiler IDs for endpoint 241fe65b ────────────────────────
export const COMPILER_IDS: Record<Language, number> = {
  JavaScript: 112,
  Python: 116,
  Java: 10,
  'C++': 44,
  C: 11,
};

const ALL_LANGUAGES: Language[] = ['JavaScript', 'Python', 'Java', 'C++', 'C'];

// getTestDetails' `allowed_language_ids` restricts a specific test to a subset of
// compilers — filters ALL_LANGUAGES down to just those (in our canonical order),
// rather than trusting the API's own array order or its `allowed_languages[].name`
// labels (which don't match our Language strings exactly, e.g. "Python 3.x").
function languagesFromAllowedIds(allowedIds: number[] | undefined): Language[] {
  if (!allowedIds || allowedIds.length === 0) return ALL_LANGUAGES;
  const allowed = new Set(allowedIds);
  return ALL_LANGUAGES.filter((lang) => allowed.has(COMPILER_IDS[lang]));
}

function difficultyFromLevel(level: number): Difficulty {
  if (level === 1) return 'Easy';
  if (level === 3) return 'Hard';
  return 'Medium';
}

// ─── API response shapes ──────────────────────────────────────────────────────

interface ApiEnvelope<T> {
  status: string;
  message: string;
  data?: T;
}

interface TestDetailsData {
  id: number;
  name: string;
  subject_name: string;
  timeLimit: string; // seconds as string, e.g. "5400"
  no_of_questions: number;
  total_marks: number;
  college_subject_mapping_id: number;
  start_time: string;
  doe: string;
  server_time: string;
  already_started?: boolean;
  remaining_time_seconds?: number;
  // Sphere Engine compiler ids this specific test allows (see COMPILER_IDS below) —
  // absent/empty means no restriction, so every language stays available.
  allowed_language_ids?: number[];
  proctoring_config?: {
    mode: string;
    disable_copy_paste: number | boolean;
    disable_tab_switch: number | boolean;
    force_fullscreen: number | boolean;
    lock_tab: number | boolean;
    tab_switch_threshold: number;
    webcam_snapshots: number | boolean;
  };
}

function parseProctoringConfig(
  raw: TestDetailsData['proctoring_config'],
): ProctoringConfig | undefined {
  if (!raw) return undefined;
  const openBook = (raw.mode ?? '').toLowerCase() === 'open_book';
  // OPEN BOOK is unconditionally the most relaxed mode — no kiosk lock, no forced fullscreen —
  // regardless of what force_fullscreen/lock_tab the backend sends (verified inconsistent: a
  // real open_book response had disable_tab_switch=true but force_fullscreen/lock_tab left at
  // their default 0, and the guard wasn't reading either anyway — see
  // CodingAssessmentTestScreen's ExamSessionGuard config). Same override subjective's
  // buildExam() applies for the identical reason.
  return {
    mode: raw.mode,
    disableCopyPaste: !!raw.disable_copy_paste,
    disableTabSwitch: !!raw.disable_tab_switch,
    forceFullscreen: !openBook && !!raw.force_fullscreen,
    lockTab: !openBook && !!raw.lock_tab,
    tabSwitchThreshold: raw.tab_switch_threshold,
    webcamSnapshots: !!raw.webcam_snapshots,
  };
}

// timeLimit is seconds-as-string from the API; convert to whole minutes for CodingTest.durationMin.
function durationMinFromTimeLimit(timeLimit: string | undefined): number {
  return timeLimit ? Math.max(1, Math.round(parseInt(timeLimit, 10) / 60)) : 90;
}

interface ApiProblem {
  id: number;
  name: string;
  body: string; // HTML
  language_id: number | null;
  sphere_engine_problem_id: number;
  difficulty_level: number;
  marks: number;
  sample_test_cases: { test_case_no: number; input: string; output: string }[];
  grand_topics: { id: number; code: string; name: string }[];
  topics: { id: number; code: string; name: string }[];
  sub_topics?: { id: number; code: string; name: string }[];
}

function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<li>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface ProblemsData {
  message?: string;
  problems: ApiProblem[];
  status?: string;
}

// `inprogress` is set implicitly server-side on Start — never sent from the client.
export type TestSubmissionType =
  | 'user_submission'
  | 'timeout_submission'
  | 'interrupted_submission';

export interface SubmitCodeParams {
  testId: number;
  problemId: number;
  sphereEngineProblemId: number;
  sourceCode: string;
  compilerId: number;
  submissionType: 1 | 2 | 3;
  inputData?: string;
  collegeSubjectMappingId?: number;
}

export interface SubmitCodeResult {
  submissionId: number;
  submissionType: number;
  marksAssigned: number;
  statusCode: number;
  statusName: string;
  runtimeMs: number;
  memMb: number;
  testcases: { statusCode: number; statusName: string; number: number }[];
  output: string;
  error: string;
  cmpinfo: string;
}

function parseProblems(problems: ApiProblem[]): Problem[] {
  return [...problems]
    .sort((a, b) => a.id - b.id)
    .map((p) => ({
      id: String(p.id),
      title: p.name,
      sphereEngineProblemId: p.sphere_engine_problem_id,
      languageId: p.language_id ?? 0,
      difficulty: difficultyFromLevel(p.difficulty_level),
      marks: p.marks,
      topic: [...p.grand_topics, ...p.topics].map((t) => t.name).join(' · ') || 'General',
      statement: htmlToText(p.body),
      starter: STARTER_TEMPLATES,
      tests: p.sample_test_cases.map((tc) => ({ in: tc.input, exp: tc.output })),
      examples: p.sample_test_cases.map((tc) => ({ in: tc.input, out: tc.output })),
    }));
}

// Update this to switch which test the list screen shows.
export const TEST_ID = '809';

// ─── Default starter templates ────────────────────────────────────────────────

const STARTER_TEMPLATES: Record<Language, string> = {
  // prettier-ignore
  JavaScript:
    "process.stdin.resume();\n" +
    "process.stdin.setEncoding('utf8');\n" +
    "let input = [];\n" +
    "process.stdin.on('data', d => input.push(d));\n" +
    "process.stdin.on('end', () => {\n" +
    "  const lines = input.join('').trim().split('\\n');\n" +
    "  // Your solution here\n" +
    "});",

  // prettier-ignore
  Python:
    "import sys\n" +
    "input = sys.stdin.readline\n" +
    "\n" +
    "# Your solution here",

  // prettier-ignore
  Java:
    "import java.util.*;\n" +
    "import java.io.*;\n" +
    "\n" +
    "public class Main {\n" +
    "    public static void main(String[] args) throws Exception {\n" +
    "        Scanner sc = new Scanner(System.in);\n" +
    "        // Your solution here\n" +
    "    }\n" +
    "}",

  // prettier-ignore
  'C++':
    "#include <bits/stdc++.h>\n" +
    "using namespace std;\n" +
    "\n" +
    "int main() {\n" +
    "    ios_base::sync_with_stdio(false);\n" +
    "    cin.tie(NULL);\n" +
    "\n" +
    "    // Your solution here\n" +
    "\n" +
    "    return 0;\n" +
    "}",

  // prettier-ignore
  C:
    "#include <stdio.h>\n" +
    "#include <stdlib.h>\n" +
    "\n" +
    "int main() {\n" +
    "    // Your solution here\n" +
    "\n" +
    "    return 0;\n" +
    "}",
};

// ─── API calls ────────────────────────────────────────────────────────────────

const CORE_INSTRUCTIONS = [
  'This coding test has problems to be solved in the in-app editor.',
  'Run your code against the sample tests as often as you like; Submit to run the full test suite.',
  'Each problem is auto-graded on correctness and shows how many test cases passed.',
  'You may switch languages per problem. Your code is auto-saved as you type.',
];
// Only applies when the test is actually proctored — an open-book test isn't
// monitored/flagged, so stating that it is would be misleading.
const MONITORED_INSTRUCTION = 'The editor is timed and monitored — tab switches are flagged.';

export const codingAssessmentApi = {
  list: async (): Promise<CodingTestItem[]> => {
    const env = await api.get<ApiEnvelope<TestDetailsData>>(
      `/codingAssessment/getTestDetails?test_id=${TEST_ID}`,
    );
    const d = env.data;
    const testId = d?.id != null ? String(d.id) : TEST_ID;
    return [
      {
        id: testId,
        title: d?.name ?? 'Coding Assessment',
        course: d?.subject_name ?? 'Assessment',
        code: `TEST-${testId}`,
        durationMin: durationMinFromTimeLimit(d?.timeLimit),
        totalMarks: d?.total_marks ?? 0,
        totalProblems: d?.no_of_questions ?? 0,
        languages: languagesFromAllowedIds(d?.allowed_language_ids),
      },
    ];
  },

  // API 1 + API 2: load test metadata and problems in parallel
  detail: async (id: string): Promise<CodingTest> => {
    const [detailsEnv, problemsEnv] = await Promise.all([
      api.get<ApiEnvelope<TestDetailsData>>(`/codingAssessment/getTestDetails?test_id=${id}`),
      api.get<ApiEnvelope<ProblemsData>>(`/codingAssessment/getTestProblems?test_id=${id}`),
    ]);

    // When the student has already started, getTestDetails returns the full
    // TestDetailsData with already_started: true (data is never emptied). A response
    // with NO usable `id` means something actually went wrong (e.g. max attempts
    // exceeded, which comes back with no `data` at all) — surface that as a real
    // error instead of silently falling through every `??` below into a fake
    // "0 problems / 0 marks" screen.
    const rawData = detailsEnv.data as (TestDetailsData & { message?: string }) | undefined;
    if (rawData?.id == null) {
      throw new Error(detailsEnv.message || 'Unable to load this test.');
    }
    const alreadyStarted =
      rawData?.already_started === true ||
      rawData?.message === 'Student has already started this test!';
    const details = rawData;

    const problemsData = problemsEnv.data;
    if (problemsData?.status && problemsData.status !== '200') {
      throw new Error(problemsData.message ?? 'Failed to load problems');
    }
    const problems = problemsData?.problems ?? [];

    const languages = languagesFromAllowedIds(details?.allowed_language_ids);
    const proctoringConfig = parseProctoringConfig(details?.proctoring_config);

    const testId = details?.id != null ? String(details.id) : id;
    const durationMin = durationMinFromTimeLimit(details?.timeLimit);
    const totalMarks = details?.total_marks ?? problems.reduce((s, p) => s + p.marks, 0);

    return {
      id: testId,
      title: details?.name ?? 'Coding Assessment',
      course: details?.subject_name ?? 'Assessment',
      code: `TEST-${testId}`,
      durationMin,
      totalMarks,
      totalProblems: details?.no_of_questions ?? problems.length,
      languages,
      collegeSubjectMappingId: details?.college_subject_mapping_id,
      alreadyStarted,
      remainingTimeSecs: details?.remaining_time_seconds,
      proctoringConfig,
      instructions:
        proctoringConfig?.mode === 'open_book'
          ? CORE_INSTRUCTIONS
          : [...CORE_INSTRUCTIONS, MONITORED_INSTRUCTION],
      problems: parseProblems(problems),
    };
  },

  // API 2 alone — re-fetched right when the student taps Start/Resume on
  // Instructions, so the Test screen gets the freshest problem set rather than
  // whatever was cached at Instructions' mount (which may be a while earlier).
  // Deliberately does NOT touch getTestDetails (API 1), which counts toward the
  // student's attempt limit server-side — that's fetched once per Instructions
  // focus, never again for the same attempt (see useCodingAssessmentDetail).
  getTestProblems: async (id: string): Promise<Problem[]> => {
    const env = await api.get<ApiEnvelope<ProblemsData>>(
      `/codingAssessment/getTestProblems?test_id=${id}`,
    );
    const data = env.data;
    if (data?.status && data.status !== '200') {
      throw new Error(data.message ?? 'Failed to load problems');
    }
    return parseProblems(data?.problems ?? []);
  },

  // API 3: fire-and-forget activity tracking (multipart/form-data)
  trackActivity: async (params: {
    testId: number;
    problemId: number;
    actionType: 1 | 2 | 3 | 4 | 5 | 6;
    timeSpent: number;
  }): Promise<void> => {
    const form = new FormData();
    form.append('test_id', String(params.testId));
    form.append('problem_id', String(params.problemId));
    form.append('action_type', String(params.actionType));
    form.append('time_spent', String(Math.min(params.timeSpent, 3600)));
    await api.post<ApiEnvelope<unknown>>('/codingAssessment/trackStudentCodingActivity', form, {
      headers: { 'Content-Type': null },
    });
  },

  // Marks the test-level submission status (fire-and-forget, multipart/form-data) —
  // called once per exit path (manual submit / leave without submitting / timer
  // auto-submit) so the backend knows how the attempt actually ended.
  updateTestSubmissionType: async (
    testId: number,
    submissionType: TestSubmissionType,
  ): Promise<void> => {
    const form = new FormData();
    form.append('test_id', String(testId));
    form.append('submission_type', submissionType);
    await api.post<ApiEnvelope<unknown>>('/codingAssessment/updateTestSubmissionType', form, {
      headers: { 'Content-Type': null },
    });
  },

  // API 4: run/submit code (multipart/form-data, 120 s timeout)
  submitCode: async (params: SubmitCodeParams): Promise<SubmitCodeResult> => {
    const form = new FormData();
    form.append('test_id', String(params.testId));
    form.append('problem_id', String(params.problemId));
    form.append('sphere_engine_problem_id', String(params.sphereEngineProblemId));
    form.append('source_code', params.sourceCode);
    form.append('compiler_id', String(params.compilerId));
    form.append('submission_type', String(params.submissionType));
    if (params.inputData !== undefined) {
      form.append('input_data', params.inputData);
    }
    if (params.collegeSubjectMappingId !== undefined) {
      form.append('college_subject_mapping_id', String(params.collegeSubjectMappingId));
    }

    const env = await api.post<
      ApiEnvelope<{
        submission_id: number;
        submission_type: string;
        marks_assigned: number;
        result: { status: { code: number; name: string }; time: number; memory: number };
        testcases: { status_code: number; status_name: string; number: number }[];
        stream_descriptions: { output: string; error: string; cmpinfo: string };
      }>
    >('/codingAssessment/submitCode', form, { timeout: 120000, headers: { 'Content-Type': null } });

    const d = env.data;
    if (!d) throw new Error(env.message ?? 'Submission failed');

    return {
      submissionId: d.submission_id,
      submissionType: parseInt(d.submission_type, 10),
      marksAssigned: d.marks_assigned,
      statusCode: d.result.status.code,
      statusName: d.result.status.name,
      runtimeMs: Math.round(d.result.time * 1000),
      memMb: parseFloat((d.result.memory / 1024).toFixed(1)),
      testcases: d.testcases.map((tc) => ({
        statusCode: tc.status_code,
        statusName: tc.status_name,
        number: tc.number,
      })),
      output: d.stream_descriptions.output,
      error: d.stream_descriptions.error,
      cmpinfo: d.stream_descriptions.cmpinfo,
    };
  },
};

// ─── Result API types ─────────────────────────────────────────────────────────

export interface AssessmentResultProblem {
  id: number;
  number: number;
  title: string;
  difficulty: string;
  topics: string;
  marksScored: number;
  totalMarks: number;
  status: string;
}

export interface AssessmentTopicAnalysis {
  topic: string;
  percentage: number;
}

export interface AssessmentResult {
  acceptedCount: number;
  evaluationType: string;
  grade: string;
  marksScored: number;
  percentage: number;
  testId: string;
  testName: string;
  subjectName: string;
  releasedAt: string;
  totalMarks: number;
  totalProblems: number;
  problems: AssessmentResultProblem[];
  topicAnalysis: AssessmentTopicAnalysis[];
}

export interface AssessmentSubmission {
  id: number;
  isFinal: boolean;
  language: string;
  sourceCode: string;
  status: string;
  submittedAt: string;
  testsPassed: number;
  testsTotal: number;
  timeTaken: number;
  // NOTE: memory per submission not returned by the API — only best_submission has memory
}

export interface AssessmentRubricCategory {
  name: string;
  description: string;
  level: string;
  scored: number;
  total: number;
}

export interface AssessmentRubrics {
  categories: AssessmentRubricCategory[];
  strengths: string[];
  areasToImprove: string[];
  marking: { scored: number; total: number };
}

export interface AssessmentProblemResult {
  problem: {
    id: number;
    number: number;
    title: string;
    difficulty: string;
    topics: string;
    marksScored: number;
    totalMarks: number;
  };
  result: {
    label: string;
    marksScored: number;
    memory: number;
    percentage: number;
    status: string;
    testsPassed: number;
    testsTotal: number;
    /** Already in ms (unlike the submissions' `time_taken`, which is seconds) — the API's own
     *  `total_timetaken`, not derived. */
    totalTimeTakenMs: number;
    totalMarks: number;
  };
  body: string;
  examples: { in: string; out: string }[];
  allSubmissions: AssessmentSubmission[];
  bestSubmission: {
    id: number;
    language: string;
    memory: number;
    sourceCode: string;
    status: string;
    testsPassed: number;
    testsTotal: number;
    timeTaken: number;
  } | null;
  rubrics: AssessmentRubrics | null;
}

// Appended to codingAssessmentApi object below.
// getResult — flat response (no data envelope)
export async function getAssessmentResult(testId: string): Promise<AssessmentResult> {
  const raw = await api.get<{
    accepted_count: number;
    evaluation_type: string;
    grade: string;
    marks_scored: number;
    percentage: number;
    problems: {
      difficulty: string;
      id: number;
      marks_scored: number;
      number: number;
      status: string;
      title: string;
      topics: string;
      total_marks: number;
    }[];
    released_at: string;
    subject_name: string;
    test_id: string;
    test_name: string;
    topic_analysis: { percentage: number; topic: string }[];
    total_marks: number;
    total_problems: number;
  }>(`/codingAssessment/getCodingAssessmentResults?test_id=${testId}`);
  // Null-safe: a partial/late result payload (seen on Android) left `problems` or
  // `topic_analysis` undefined, so the screen crashed to blank instead of opening
  // (SGC-18). Guard every field. Also recompute percentage from marks when the API's
  // own `percentage` disagrees with marks_scored/total_marks, so the ring and the
  // "X / Y" score can't show two different numbers.
  const problems = raw.problems ?? [];
  const marksScored = raw.marks_scored ?? 0;
  const totalMarks = raw.total_marks ?? 0;
  const marksPct = totalMarks > 0 ? Math.round((marksScored / totalMarks) * 100) : 0;
  const apiPct = raw.percentage ?? marksPct;
  return {
    acceptedCount: raw.accepted_count ?? 0,
    evaluationType: raw.evaluation_type ?? '',
    grade: raw.grade ?? '',
    marksScored,
    percentage: Math.abs(apiPct - marksPct) > 1 ? marksPct : apiPct,
    testId: raw.test_id,
    testName: raw.test_name ?? '',
    subjectName: raw.subject_name ?? '',
    releasedAt: raw.released_at ?? '',
    totalMarks,
    totalProblems: raw.total_problems ?? problems.length,
    problems: problems.map((p) => ({
      id: p.id,
      number: p.number,
      title: p.title,
      difficulty: p.difficulty,
      topics: p.topics,
      marksScored: p.marks_scored ?? 0,
      totalMarks: p.total_marks ?? 0,
      status: p.status,
    })),
    topicAnalysis: (raw.topic_analysis ?? []).map((t) => ({
      topic: t.topic,
      percentage: t.percentage,
    })),
  };
}

// getProblemResult — standard data envelope
export async function getAssessmentProblemResult(
  testId: string,
  problemId: number,
): Promise<AssessmentProblemResult> {
  const env = await api.get<
    ApiEnvelope<{
      all_submissions: {
        id: number;
        is_final: boolean;
        language: string;
        source_code: string;
        status: string;
        submitted_at: string;
        tests_passed: number;
        tests_total: number;
        time_taken: number;
      }[];
      best_submission: {
        id: number;
        language: string;
        memory: number;
        source_code: string;
        status: string;
        tests_passed: number;
        tests_total: number;
        time_taken: number;
      } | null;
      body: string;
      examples: { in?: string; input?: string; out?: string; output?: string }[];
      problem: {
        difficulty: string;
        id: number;
        marks_scored: number;
        number: number;
        title: string;
        topics: string;
        total_marks: number;
      };
      result: {
        label: string;
        marks_scored: number;
        memory: number;
        percentage: number;
        status: string;
        tests_passed: number;
        tests_total: number;
        total_timetaken: number;
        total_marks: number;
      };
      rubrics?: {
        areas_to_improve: string[];
        categories: {
          description: string;
          level: string;
          name: string;
          scored: number;
          total: number;
        }[];
        marking: { scored: number; total: number };
        strengths: string[];
      } | null;
    }>
  >(`/codingAssessment/getCodingAssessmentProblemDetail?test_id=${testId}&problem_id=${problemId}`);

  const d = env.data;
  if (!d) throw new Error(env.message ?? 'Failed to load problem result');

  return {
    problem: {
      id: d.problem.id,
      number: d.problem.number,
      title: d.problem.title,
      difficulty: d.problem.difficulty,
      topics: d.problem.topics,
      marksScored: d.problem.marks_scored,
      totalMarks: d.problem.total_marks,
    },
    result: {
      label: d.result.label,
      marksScored: d.result.marks_scored,
      memory: d.result.memory,
      percentage: d.result.percentage,
      status: d.result.status,
      testsPassed: d.result.tests_passed,
      testsTotal: d.result.tests_total,
      totalTimeTakenMs: d.result.total_timetaken,
      totalMarks: d.result.total_marks,
    },
    body: d.body,
    examples: d.examples.map((e) => ({
      in: e.in ?? e.input ?? '',
      out: e.out ?? e.output ?? '',
    })),
    allSubmissions: d.all_submissions.map((s) => ({
      id: s.id,
      isFinal: s.is_final,
      language: s.language,
      sourceCode: s.source_code,
      status: s.status,
      submittedAt: s.submitted_at,
      testsPassed: s.tests_passed,
      testsTotal: s.tests_total,
      timeTaken: s.time_taken,
    })),
    bestSubmission: d.best_submission
      ? {
          id: d.best_submission.id,
          language: d.best_submission.language,
          memory: d.best_submission.memory,
          sourceCode: d.best_submission.source_code,
          status: d.best_submission.status,
          testsPassed: d.best_submission.tests_passed,
          testsTotal: d.best_submission.tests_total,
          timeTaken: d.best_submission.time_taken,
        }
      : null,
    rubrics: d.rubrics
      ? {
          categories: d.rubrics.categories.map((c) => ({
            name: c.name,
            description: c.description,
            level: c.level,
            scored: c.scored,
            total: c.total,
          })),
          strengths: d.rubrics.strengths,
          areasToImprove: d.rubrics.areas_to_improve,
          marking: d.rubrics.marking,
        }
      : null,
  };
}

// ─── Map a submitCode result to a Redux ProblemResult ────────────────────────
export function mapSubmitResult(
  r: SubmitCodeResult,
  mode: 'run' | 'submit' | 'custom',
  customInput?: string,
): ProblemResult {
  if (mode === 'custom') {
    return {
      submitted: false,
      passed: 0,
      total: 0,
      mode: 'custom',
      custom: {
        input: customInput ?? '',
        output: r.output || r.error || null,
        simulated: false,
        needsCode: false,
      },
    };
  }

  const passed = r.testcases.filter((tc) => tc.statusCode === 15).length;
  const total = r.testcases.length;

  return {
    submitted: mode === 'submit',
    passed,
    total,
    runtimeMs: r.runtimeMs,
    memMb: r.memMb,
    mode,
    ran: r.testcases.map((tc) => ({ in: '', exp: '', pass: tc.statusCode === 15, num: tc.number })),
  };
}
