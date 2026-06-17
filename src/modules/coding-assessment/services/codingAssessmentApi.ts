import { api } from '@core/api';

import type { CodingTest, CodingTestItem, Difficulty, Language, ProblemResult } from '../types';

// ─── Sphere Engine compiler IDs for endpoint 241fe65b ────────────────────────
export const COMPILER_IDS: Record<Language, number> = {
  JavaScript: 112,
  Python: 116,
  Java: 10,
  'C++': 44,
};

// Reverse-lookup: numeric language_id → Language name
const LANG_BY_ID: Record<number, Language> = {
  112: 'JavaScript',
  116: 'Python',
  10: 'Java',
  44: 'C++',
};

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
  timeLimit: string; // minutes as string, e.g. "90"
  no_of_questions: number;
  total_marks: number;
  college_subject_mapping_id: number;
  start_time: string;
  doe: string;
  server_time: string;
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
  problems: ApiProblem[];
}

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
  testcases: { statusCode: number; statusName: string }[];
  output: string;
  error: string;
  cmpinfo: string;
}

// ─── Mock list (no list API defined yet) ─────────────────────────────────────

const FAKE_LIST: CodingTestItem[] = [
  {
    id: '777',
    title: 'Coding Assessment',
    course: 'Data Structures & Algorithms',
    code: 'TEST-777',
    durationMin: 90,
    totalMarks: 10,
    totalProblems: 1,
    languages: ['JavaScript', 'Python', 'Java', 'C++'],
  },
];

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
};

// ─── API calls ────────────────────────────────────────────────────────────────

const DEFAULT_INSTRUCTIONS = [
  'This coding test has problems to be solved in the in-app editor.',
  'Run your code against the sample tests as often as you like; Submit to run the full test suite.',
  'Each problem is auto-graded on correctness and shows how many test cases passed.',
  'You may switch languages per problem. Your code is auto-saved as you type.',
  'The editor is timed and monitored — tab switches are flagged.',
];

export const codingAssessmentApi = {
  list: (): Promise<CodingTestItem[]> =>
    new Promise((resolve) => setTimeout(() => resolve(FAKE_LIST), 400)),

  // API 1 + API 2: load test metadata and problems in parallel
  detail: async (id: string): Promise<CodingTest> => {
    const [detailsEnv, problemsEnv] = await Promise.all([
      api.get<ApiEnvelope<TestDetailsData>>(`/codingAssessment/getTestDetails?test_id=${id}`),
      api.get<ApiEnvelope<ProblemsData>>(`/codingAssessment/getTestProblems?test_id=${id}`),
    ]);

    const details = detailsEnv.data;
    const problems = problemsEnv.data?.problems ?? [];

    // Derive available languages from problems' language_ids
    const langSet = new Set<Language>();
    problems.forEach((p) => {
      const lang = p.language_id != null ? LANG_BY_ID[p.language_id] : undefined;
      if (lang) langSet.add(lang);
    });
    const languages: Language[] =
      langSet.size > 0
        ? Array.from(langSet)
        : (['JavaScript', 'Python', 'Java', 'C++'] as Language[]);

    // Fallbacks for the case where details is missing (already-started returns data: {})
    const testId = details?.id != null ? String(details.id) : id;
    const durationMin = details?.timeLimit ? Math.max(1, parseInt(details.timeLimit, 10)) : 90;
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
      instructions: DEFAULT_INSTRUCTIONS,
      problems: problems.map((p) => ({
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
      })),
    };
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
        testcases: { status_code: number; status_name: string }[];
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
      })),
      output: d.stream_descriptions.output,
      error: d.stream_descriptions.error,
      cmpinfo: d.stream_descriptions.cmpinfo,
    };
  },
};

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
    ran:
      mode === 'run'
        ? r.testcases.map((tc) => ({ in: '', exp: '', pass: tc.statusCode === 15 }))
        : undefined,
  };
}
