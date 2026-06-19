// Assessments data model (fake — no API yet). Mirrors the prototype's OBJ/ADP.
import type { ToneKey } from './theme';

export type AssessKind = ToneKey; // 'obj' | 'adp'

export interface ObjectiveQuestion {
  q: string;
  options: string[];
  /** 0-based index of the correct option */
  answer: number;
  topic: string;
}
export interface ObjectiveSection {
  name: string;
  /** inclusive question-index range */
  from: number;
  to: number;
}
export interface ObjectiveAssessment {
  kind: 'obj';
  kindLabel: string;
  title: string;
  course: string;
  code: string;
  from: string;
  due: string;
  durationMin: number;
  totalMarks: number;
  marksPerQ: number;
  negativeMark: number;
  passPct: number;
  instructions: string[];
  sections: ObjectiveSection[];
  questions: ObjectiveQuestion[];
}

export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export interface AdaptiveQuestion {
  d: Difficulty;
  q: string;
  options: string[];
  answer: number;
  topic: string;
}
export interface AdaptiveAssessment {
  kind: 'adp';
  kindLabel: string;
  title: string;
  course: string;
  code: string;
  from: string;
  due: string;
  durationMin: number;
  startDifficulty: Difficulty;
  marksPerQ: number;
  negativeMark: number;
  instructions: string[];
  pool: AdaptiveQuestion[];
}

export type Assessment = ObjectiveAssessment | AdaptiveAssessment;

export interface AdaptiveHistoryEntry {
  q: AdaptiveQuestion;
  picked: number;
  correct: boolean;
  d: Difficulty;
  topic: string;
  bloom: string;
  timeMs: number;
}

// ── results (a fixed sample graded attempt — the "Results ready" tiles are static) ──
export interface ProctorEvent {
  txt: string;
  when: string;
  sev: 'warn' | 'info';
}
export interface Proctor {
  flagged: boolean;
  warnings: number;
  events: ProctorEvent[];
}
export interface ResultObjQuestion {
  q: string;
  options: string[];
  answer: number;
  topic: string;
  bloom: string;
  sol: string;
}
export interface ObjResultData {
  title: string;
  course: string;
  marksPerQ: number;
  negativeMark: number;
  totalMarks: number;
  passPct: number;
  durationMin: number;
  sections: ObjectiveSection[];
  questions: ResultObjQuestion[];
  answers: (number | null)[];
  perQ: number[];
  proctor: Proctor;
}
export interface AdaResultEntry {
  d: Difficulty;
  bloom: string;
  correct: boolean;
  picked: number;
  timeMs: number;
  topic: string;
  q: string;
  options: string[];
  answer: number;
  sol: string;
}
export interface AdaResultData {
  title: string;
  course: string;
  durationMin: number;
  history: AdaResultEntry[];
  startDifficulty: Difficulty;
  proctor: Proctor;
}

export type AssessmentsStackParamList = {
  AssessmentsHome: undefined;
  AssessmentsIntro: { kind: AssessKind };
  ObjectiveExam: undefined;
  AdaptiveExam: undefined;
  AssessmentsSubmitted: { kind: AssessKind; answered: number };
  ObjectiveResults: undefined;
  AdaptiveResults: undefined;
};
