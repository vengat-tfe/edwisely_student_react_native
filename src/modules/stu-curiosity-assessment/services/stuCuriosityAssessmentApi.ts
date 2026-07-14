// Curiosity Assessment student API. Most of the student flow is wired to the
// real Lambda now — only `listInbox` is still 🔧 FAKE (see ADDING_A_FEATURE.md
// → "No API yet?"); its fake data lives ONLY in `ASSESSMENT` below.
import { apiFor } from '@core/api';

import type {
  CuriosityAssessmentDetail,
  CuriosityAssessmentSummary,
  CuriosityAttemptLive,
  CuriosityAttemptPreview,
  CuriosityGradedQuestion,
  CuriosityResults,
  CuriositySubmitReason,
  CuriositySubmitResult,
} from '../types';

const delay = <T>(value: T, ms = 400): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

// This student Lambda lives on a different host than the app's main API (see
// FRONTEND_HANDOFF_FINAL.md §2).
// TODO: move this host into env/flavor config instead of hardcoding it here.
const be = apiFor('https://gyep8eszlj.execute-api.ap-south-1.amazonaws.com/test');

// gradeCuriosityQuestion is AI-scored (~2-6s per the handoff doc, but real grading
// can run well past that — same ECONNABORTED/network-error class of issue the
// case-study module hit with its Bedrock calls). The global apiClient timeout is
// 15s (see @core/api/client.ts); give this one room so a slow grade doesn't
// surface as a false "network error".
const GRADE_TIMEOUT = { timeout: 60_000 };

interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

// Hardcoded while `getResults` has no id source of its own yet (the Intro
// screen now gets a real id via route params — see getAttemptPreview above).
// Change this to point Results at a different assessment.
const cur_assessment_id = 78;

const ASSESSMENT_ID = 'sqli-primer';

const ASSESSMENT: CuriosityAssessmentDetail = {
  id: ASSESSMENT_ID,
  title: 'SQL Injection — A Primer',
  course: 'Cybersecurity I',
  chapter: 'Ch. 3',
  kind: 'Curiosity Check',
  questionsTarget: 5,
  estMin: 15,
  attempt: 2,
  attemptsAllowed: 3,
  best: 6.8,
  due: 'Fri, 6 Jun',
  status: 'assigned',
  passage: [
    {
      type: 'heading',
      level: 1,
      runs: [{ text: 'What an attacker sees when they look at your login form.' }],
    },
    {
      type: 'paragraph',
      muted: true,
      runs: [
        {
          text: "A SQL injection isn't a hack of your server. It's a quiet renegotiation of the question your database thought it was answering.",
        },
      ],
    },
    { type: 'heading', level: 2, runs: [{ text: 'The vulnerable query' }] },
    {
      type: 'paragraph',
      tight: true,
      runs: [
        {
          text: "Most login forms compile a query like this — the user's input dropped directly into SQL:",
        },
      ],
    },
    {
      type: 'code',
      runs: [
        { text: "SELECT * FROM users\nWHERE username = '" },
        { text: '{input}', highlight: true },
        { text: "'\n  AND password = '" },
        { text: '{pw}', highlight: true },
        { text: "'" },
      ],
    },
    {
      type: 'paragraph',
      runs: [
        { text: 'When the username contains ' },
        { text: "' OR 1=1 --", code: true },
        { text: ', the query stops asking “is there a user” and starts asking ' },
        { text: '“give me every row, because 1 always equals 1.”', italic: true },
      ],
    },
    { type: 'heading', level: 2, runs: [{ text: 'Why the comment matters' }] },
    {
      type: 'paragraph',
      tight: true,
      runs: [
        { text: 'The trailing ' },
        { text: '--', code: true },
        {
          text: ' tells the parser to ignore everything that follows — including the password check.',
        },
      ],
    },
    { type: 'heading', level: 2, runs: [{ text: 'Three defenses' }] },
    {
      type: 'list',
      items: [
        { title: 'Parameterised queries', body: 'the value never enters SQL grammar.' },
        { title: 'ORMs with bound params', body: 'safer, but raw-query escape hatches bite.' },
        { title: 'Input validation', body: 'necessary, not sufficient.' },
      ],
    },
    {
      type: 'paragraph',
      muted: true,
      runs: [
        {
          text: "Hashing the password column doesn't stop the attack. The injection bypasses the comparison entirely.",
          italic: true,
        },
      ],
    },
  ],
};

export const stuCuriosityAssessmentApi = {
  /** Real call — GET /getCuriosityAttempt?id=<id>&mode=preview. `id` is the real
   *  activity id (e.g. Activity Wall's `activity_id` for feature_id 44). */
  getAttemptPreview: (id: number): Promise<CuriosityAttemptPreview> =>
    be
      .get<Envelope<CuriosityAttemptPreview>>('/getCuriosityAttempt', {
        params: { id, mode: 'preview' },
      })
      .then((res) => res.data),

  /** Real call — GET /getCuriosityAttempt?id=<id>&mode=live. Anchors the timer
   *  and flips the assessment to writing. */
  getAttemptLive: (id: number): Promise<CuriosityAttemptLive> =>
    be
      .get<Envelope<CuriosityAttemptLive>>('/getCuriosityAttempt', {
        params: { id, mode: 'live' },
      })
      .then((res) => res.data),

  /** Real call — POST /gradeCuriosityQuestion. Blocks until scored (~2-6s).
   *  422/409/503 in-body errors surface as a thrown ApiError (see @core/api
   *  client's response interceptor) — the caller switches on `error.status`. */
  gradeQuestion: (id: number, question: string): Promise<CuriosityGradedQuestion> =>
    be
      .post<
        Envelope<CuriosityGradedQuestion>
      >('/gradeCuriosityQuestion', { id, question }, GRADE_TIMEOUT)
      .then((res) => res.data),

  listInbox: (): Promise<CuriosityAssessmentSummary[]> =>
    delay([
      { ...ASSESSMENT, status: 'assigned' },
      { ...ASSESSMENT, status: 'resultsReady' },
      {
        id: 'csrf-same-origin',
        title: 'CSRF & Same-Origin Policy',
        course: 'Cybersecurity I',
        chapter: 'Ch. 5',
        kind: 'Curiosity Check',
        questionsTarget: 5,
        estMin: 12,
        attempt: 1,
        attemptsAllowed: 3,
        best: 8.4,
        due: 'Mon, 26 May',
        status: 'completed',
      },
    ]),

  /** Real call — POST /submitCuriosity. Ends the attempt and generates the
   *  coach takeaway server-side; `data.already` is set instead of
   *  `questions_submitted` on a repeat submit. */
  submitCuriosity: (id: number, reason: CuriositySubmitReason): Promise<CuriositySubmitResult> =>
    be
      .post<Envelope<CuriositySubmitResult>>('/submitCuriosity', { id, reason })
      .then((res) => res.data),

  /** Real call — GET /getCuriosityResults?id=<cur_assessment_id>. Coaching
   *  (`nudge`/`stronger_rewrite`/`coach_takeaway`) is revealed only here. */
  getResults: (): Promise<CuriosityResults> =>
    be
      .get<Envelope<CuriosityResults>>('/getCuriosityResults', {
        params: { id: cur_assessment_id },
      })
      .then((res) => res.data),
};
