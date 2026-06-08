// Subjective assessment data model (fake — no API yet). Mirrors the prototype.

export type SubjectiveScreenName =
  | 'instructions'
  | 'mode'
  | 'test'
  | 'receipt'
  | 'results'
  | 'detail';

export type AnswerMode = 'bulk' | 'perq';

export interface Question {
  part: string;
  topic: string;
  marks: number;
  q: string; // may contain simple <b> markers — rendered as plain text
  answer: string;
  feedback: string;
  strengths: string[];
  improve: string[];
  file: string;
  fsize: string;
  score: number;
}

export interface ExamSection {
  n: string;
  range: string;
}

export type Severity = 'danger' | 'warn' | 'info';

export interface IntegrityEvent {
  sev: Severity;
  msg: string;
  at: string;
}

export interface GradedReport {
  by: string;
  on: string;
  grade: string;
  overall: string;
  integrity: { warnings: number; events: IntegrityEvent[] };
}

export interface Exam {
  title: string;
  course: string;
  code: string;
  qCount: number;
  durationMin: number;
  totalMarks: number;
  scored: number;
  upload: { maxFiles: number; maxSizeMB: number; formats: string[] };
  sections: ExamSection[];
  instructions: string[];
  questions: Question[];
  graded: GradedReport;
}

/** Lab toggles (in the prototype these are dev controls; here they're config). */
export interface SubjectiveConfig {
  count: 5 | 20;
  feedback: 'feedback' | 'detailed';
  integ: 'on' | 'off';
}

export type SubjectiveStackParamList = {
  Subjective: undefined;
};
