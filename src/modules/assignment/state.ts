// Single-source state machine for the Assignment flow (mirrors the prototype's `S`).
import type { Assignment, AssignmentStatus, AssignmentView } from './types';

export interface AsgState {
  view: AssignmentView;
  status: AssignmentStatus;
  agreed: boolean;
  idx: number; // current question (Work)
  answers: string[]; // typed answer per question
  files: number[]; // attached-file count per question
  detailQ: number; // current question (Detail / Results)
  ansOpen: boolean; // Detail "your answer" collapsible
  palette: boolean; // question-palette sheet
  finish: boolean; // finish sheet
  confirm: boolean; // confirm-submit sheet
}

// Prototype seeds every answer with the model text (demo starts "fully answered")
// and gives even-indexed questions one attached file.
export const initialState = (a: Assignment): AsgState => ({
  view: 'instructions',
  status: 'draft',
  agreed: false,
  idx: 0,
  answers: a.questions.map((q) => q.answer),
  files: a.questions.map((_, i) => (i % 2 === 0 ? 1 : 0)),
  detailQ: 0,
  ansOpen: false,
  palette: false,
  finish: false,
  confirm: false,
});

export type Action =
  | { type: 'view'; view: AssignmentView }
  | { type: 'toggleAgree' }
  | { type: 'start' }
  | { type: 'setIdx'; idx: number }
  | { type: 'answer'; idx: number; text: string }
  | { type: 'addFile'; idx: number; max: number }
  | { type: 'removeFile'; idx: number }
  | { type: 'palette'; open: boolean }
  | { type: 'finish'; open: boolean }
  | { type: 'confirm'; open: boolean }
  | { type: 'saveClose' }
  | { type: 'submit' }
  | { type: 'detail'; q: number }
  | { type: 'setDetailQ'; q: number }
  | { type: 'toggleAns' };

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

export const makeReducer =
  (count: number) =>
  (s: AsgState, action: Action): AsgState => {
    switch (action.type) {
      case 'view':
        return { ...s, view: action.view };
      case 'toggleAgree':
        return { ...s, agreed: !s.agreed };
      case 'start':
        return { ...s, view: 'work', idx: 0 };
      case 'setIdx':
        return { ...s, idx: clamp(action.idx, 0, count - 1) };
      case 'answer': {
        const answers = s.answers.slice();
        answers[action.idx] = action.text;
        return { ...s, answers };
      }
      case 'addFile': {
        const files = s.files.slice();
        files[action.idx] = Math.min(action.max, (files[action.idx] ?? 0) + 1);
        return { ...s, files };
      }
      case 'removeFile': {
        const files = s.files.slice();
        files[action.idx] = Math.max(0, (files[action.idx] ?? 0) - 1);
        return { ...s, files };
      }
      case 'palette':
        return { ...s, palette: action.open };
      case 'finish':
        return { ...s, finish: action.open };
      case 'confirm':
        return { ...s, confirm: action.open };
      case 'saveClose':
        return { ...s, finish: false, status: 'saved', view: 'exit' };
      case 'submit':
        return { ...s, confirm: false, status: 'submitted', view: 'exit' };
      case 'detail':
        return { ...s, detailQ: action.q, ansOpen: false, view: 'detail' };
      case 'setDetailQ':
        return { ...s, detailQ: clamp(action.q, 0, count - 1), ansOpen: false };
      case 'toggleAns':
        return { ...s, ansOpen: !s.ansOpen };
      default:
        return s;
    }
  };

export const answeredCount = (s: AsgState): number =>
  s.answers.filter((t, i) => t.trim().length > 0 || (s.files[i] ?? 0) > 0).length;
