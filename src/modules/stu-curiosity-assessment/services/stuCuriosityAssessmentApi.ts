// 🔧 FAKE API — NO BACKEND YET. Every function here returns static/derived data
// instead of calling the network. Function names + return types ARE the real
// contract (see ADDING_A_FEATURE.md → "No API yet?"): when the backend lands,
// only these bodies change to `api.get/post(...)` — screens, hooks, and types
// never do. Fake data lives ONLY in this file.
import type {
  AskQuestionInput,
  CuriosityAssessmentDetail,
  CuriosityAssessmentSummary,
  CuriosityAttempt,
  CuriosityQuestionResult,
  SubmitAttemptInput,
} from '../types';

const delay = <T>(value: T, ms = 400): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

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
      runs: [
        { text: 'What an attacker sees when they look at ' },
        { text: 'your login form', italic: true },
        { text: '.' },
      ],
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

/** Scripted scored responses — one per question up to `questionsTarget` (5), so
 *  "Submit assessment" only appears once all 5 have been asked and scored. The
 *  first 4 mirror the prototype's SEED + NEWQ; the 5th extends the same canned
 *  demo sequence (the typed question text is intentionally ignored — no real
 *  AI grading yet). */
const SCRIPT: CuriosityQuestionResult[] = [
  {
    id: 1,
    text: 'What does the OR 1=1 part actually do to the WHERE clause?',
    score: 5.4,
    verdict: 'Solid mechanism probe.',
    relevance: 8.0,
    depth: 4.5,
    bloom: 2,
    nudge: "Now compare: would ' OR 1=1 -- still work against a parameterised query?",
    stronger:
      'How does OR 1=1 transform the boolean evaluation of the WHERE clause when the input bypasses escaping?',
  },
  {
    id: 2,
    text: 'Is SQL injection still a thing if I use an ORM?',
    score: 6.8,
    top: true,
    verdict: 'Sharp comparative move.',
    relevance: 7.5,
    depth: 7.0,
    bloom: 4,
    nudge:
      'Push further: what ORM patterns still leak — raw queries, string interpolation in filters?',
    stronger:
      'Under what ORM usage patterns does parameter binding break down and re-expose injection — raw SQL, dynamic ORDER BY, string-built filters?',
  },
  {
    id: 3,
    text: "Why is it called injection if you're not adding anything new?",
    score: 4.1,
    verdict: 'Curious framing, but mostly definitional.',
    relevance: 6.0,
    depth: 3.0,
    bloom: 1,
    nudge: "Reframe: what is being 'injected' — a value, a clause, or a piece of grammar?",
    stronger:
      "What part of the query — a literal value, a clause, or a piece of grammar — gets 'injected' when an attacker exploits an unparameterised input?",
  },
  {
    id: 4,
    text: "If we hash the password column with bcrypt, does ' OR 1=1 -- still match?",
    score: 7.4,
    top: true,
    verdict: 'Excellent — you tested the defense against the payload.',
    relevance: 8.5,
    depth: 7.5,
    bloom: 4,
    nudge:
      'One more: what if the username column is also case-folded — does the bypass still slip through?',
    stronger:
      'Does password hashing change the truth value of the injected OR 1=1 clause, given the comment operator nullifies the password check?',
  },
  {
    id: 5,
    text: 'What would happen if the app used a stored procedure instead of string-built SQL?',
    score: 6.2,
    verdict: 'Good defense comparison, stayed close to the mechanism.',
    relevance: 7.8,
    depth: 6.0,
    bloom: 3,
    nudge:
      'Take it further: does a stored procedure fully close the gap, or just move where the concatenation happens?',
    stronger:
      'Does calling a stored procedure eliminate the injection risk outright, or only if its own internals still concatenate the input?',
  },
];

const average = (values: number[]): number =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

const attemptFromAsked = (
  assessmentId: string,
  asked: number,
  timeUsed: number,
  reason: CuriosityAttempt['reason'],
): CuriosityAttempt => {
  const questions = SCRIPT.slice(0, asked);
  return {
    assessmentId,
    asked: questions.length,
    best: questions.length ? Math.max(...questions.map((q) => q.score)) : 0,
    avgScore: average(questions.map((q) => q.score)),
    avgRelevance: average(questions.map((q) => q.relevance)),
    avgDepth: average(questions.map((q) => q.depth)),
    avgBloom: questions.length ? Math.round(average(questions.map((q) => q.bloom))) : 0,
    timeUsed,
    reason,
    questions,
  };
};

export const stuCuriosityAssessmentApi = {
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

  getAssessment: (id: string): Promise<CuriosityAssessmentDetail> =>
    delay(id === ASSESSMENT.id ? ASSESSMENT : { ...ASSESSMENT, id }),

  askQuestion: ({ index }: AskQuestionInput): Promise<CuriosityQuestionResult> =>
    delay(SCRIPT[Math.min(index, SCRIPT.length - 1)] ?? SCRIPT[0]!, 2200),

  submitAttempt: ({
    assessmentId,
    asked,
    timeUsed,
    reason,
  }: SubmitAttemptInput): Promise<CuriosityAttempt> =>
    delay(attemptFromAsked(assessmentId, asked, timeUsed, reason)),

  getResults: (assessmentId: string): Promise<CuriosityAttempt> =>
    delay(attemptFromAsked(assessmentId, SCRIPT.length, 762, 'questions')),
};

/** Number of scripted questions available this attempt (fake-data limit). */
export const SCRIPTED_QUESTION_COUNT = SCRIPT.length;
