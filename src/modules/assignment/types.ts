// Domain types for the Assignment module + its navigation param list.
// Shapes mirror the prototype's fake data (BASE question + graded payload).

export interface AssignmentQuestion {
  topic: string;
  marks: number;
  /** Question text; may contain <b>…</b> emphasis (rendered inline). */
  q: string;
  answer: string;
  feedback: string;
  strengths: string[];
  improve: string[];
  file: string;
  fsize: string;
  score: number;
}

export interface IntegrityEvent {
  sev: 'danger' | 'warn' | 'info';
  msg: string;
  at: string;
}

export interface AssignmentGraded {
  by: string;
  on: string;
  grade: string;
  overall: string;
  integrity: { warnings: number; events: IntegrityEvent[] };
}

export interface AssignmentUpload {
  maxFiles: number;
  maxSizeMB: number;
  formats: string[];
}

export interface Assignment {
  title: string;
  course: string;
  code: string;
  from: string;
  qCount: number;
  totalMarks: number;
  scored: number;
  opensDay: string;
  opensTime: string;
  dueDay: string;
  dueTime: string;
  dueDate: string;
  upload: AssignmentUpload;
  instructions: string[];
  questions: AssignmentQuestion[];
  graded: AssignmentGraded;
}

/** Where the assignment flow currently is (single-screen state machine). */
export type AssignmentView = 'instructions' | 'work' | 'exit' | 'results' | 'detail';

/** Terminal status of the student's attempt. */
export type AssignmentStatus = 'draft' | 'saved' | 'submitted';

/** Per-module navigation params. */
export type AssignmentStackParamList = {
  Assignment: undefined;
};
