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

export type AssessmentsStackParamList = {
  AssessmentsHome: undefined;
  AssessmentsIntro: { kind: AssessKind };
  ObjectiveExam: undefined;
  AdaptiveExam: undefined;
  AssessmentsSubmitted: { kind: AssessKind; answered: number };
};
