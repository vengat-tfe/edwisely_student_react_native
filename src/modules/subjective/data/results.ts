// API → SubjectiveResult adapter for getStudentSubjectiveTestResults.
//
// ⚠️ THE ONE place that touches the results shape — see types.ts →
// ApiSubjectiveResultsData (confirmed from test_id 1772). Two quirks handled here:
//   • Each section repeats the FULL question set → dedupe by question_id.
//   • A not-yet-graded test has null marks_scored / faculty_comments → `graded`
//     stays false and the screen shows a "pending" state.
import type {
  ApiResultQuestion,
  ApiSubjectiveResultsData,
  ProctorLogEntry,
  ResultQuestion,
  ResultSection,
  SubjectiveEnvelope,
  SubjectiveResult,
} from '../types';

import { toUrlList } from './exam';

/** Split a multiline faculty string into bullet lines (empty → []). */
const toLines = (s?: string): string[] =>
  (s ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-06-18 11:25:00" → "18 Jun 2026" (returns '' for empty / unparseable). */
const formatDate = (s?: string): string => {
  const datePart = (s ?? '').trim().split(/[ T]/)[0] ?? '';
  const [y, m, d] = datePart.split('-');
  const mi = Number(m) - 1;
  if (!y || !d || Number.isNaN(mi) || mi < 0 || mi > 11) return '';
  return `${Number(d)} ${MONTHS[mi]} ${y}`;
};

/** Human-readable label for a proctoring action code. */
const PROCTOR_LABELS: Record<string, string> = {
  tab_switch: 'Switched away from the test',
  full_screen: 'Exited full screen',
  full_screen_exit: 'Exited full screen',
};
const proctorLabel = (action?: string): string =>
  !action
    ? 'Proctoring event'
    : (PROCTOR_LABELS[action] ?? action.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()));

/** "2026-07-06 11:54:51" → "6 Jul 2026 · 11:54" (drops seconds; '' if unparseable). */
const formatProctorTime = (s?: string): string => {
  const [datePart, timePart] = (s ?? '').trim().split(/[ T]/);
  const date = formatDate(datePart);
  const hm = timePart ? timePart.slice(0, 5) : '';
  return [date, hm].filter(Boolean).join(' · ');
};

const toResultQuestion = (q: ApiResultQuestion, sectionName: string): ResultQuestion => ({
  id: q.question_id,
  topic: sectionName,
  question: q.question ?? '',
  answer: q.questionnaire_answer ?? '',
  answerUrls: toUrlList(q.questionnaire_answer_url),
  marks: q.total_marks ?? 0,
  score: q.marks_scored ?? null,
  feedback: q.faculty_comments ?? '',
  strengths: toLines(q.strengths),
  improve: toLines(q.areas_of_improvement),
  attempted: q.question_attempted === 1,
});

export const mapApiToResult = (
  envelope: SubjectiveEnvelope<ApiSubjectiveResultsData> | null | undefined,
): SubjectiveResult => {
  const data = envelope?.data ?? {};

  // Keep each section's questions so BOTH parts render (dedupe only WITHIN a
  // section). Note: this backend may repeat the full set in every section.
  const sections: ResultSection[] = (data.sections ?? []).map((sec) => {
    const seen = new Set<number>();
    const questions: ResultQuestion[] = [];
    (sec.questions ?? []).forEach((q) => {
      if (q.question_id == null || seen.has(q.question_id)) return;
      seen.add(q.question_id);
      questions.push(toResultQuestion(q, sec.section_name ?? ''));
    });
    return { id: sec.section_id, name: sec.section_name ?? '', questions };
  });

  // Totals from globally-unique questions, so repeated sections don't double-count.
  const uniqueById = new Map<number, ResultQuestion>();
  sections.forEach((sec) =>
    sec.questions.forEach((q) => {
      if (!uniqueById.has(q.id)) uniqueById.set(q.id, q);
    }),
  );
  const unique = [...uniqueById.values()];

  const graded = unique.some((q) => q.score != null);
  const scored = unique.reduce((sum, q) => sum + (q.score ?? 0), 0);
  const totalMarks = unique.reduce((sum, q) => sum + q.marks, 0);
  const pct = totalMarks > 0 ? Math.round((scored / totalMarks) * 100) : 0;
  const grade = !graded ? null : pct >= 80 ? 'A' : pct >= 70 ? 'A−' : pct >= 60 ? 'B+' : 'B';

  const proctorActions: ProctorLogEntry[] = (data.proctor_actions ?? []).map((p) => ({
    action: p.action ?? '',
    label: proctorLabel(p.action),
    at: formatProctorTime(p.time_stamp),
  }));

  return {
    testId: data.test_id ?? 0,
    title: data.test_name ?? 'Subjective Test',
    studentName: data.student?.student_name ?? '',
    rollNumber: data.student?.student_rollnumber ?? '',
    facultyName: (data.faculty_details?.faculty_name ?? '').trim(),
    gradedOn: formatDate(data.end_time),
    overallFeedback: data.overall_feedback?.trim() ?? '',
    answerSheetUrl: data.answer_sheet_url ?? null,
    attempted: data.is_student_attempted ?? unique.some((q) => q.attempted),
    graded,
    scored,
    totalMarks,
    grade,
    sections,
    proctorActions,
  };
};
