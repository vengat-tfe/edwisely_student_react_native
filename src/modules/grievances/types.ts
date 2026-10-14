// Grievances domain types + navigation params. Mirrors the student web app
// (features/Grievances/types) and the `/studentGrievance` backend contract.
import type { PickedFile } from './pickers';

export type GrievanceLevel = 'counsellor' | 'hod' | 'principal';

export type GrievanceStatus = 'submitted' | 'review' | 'info' | 'resolved' | 'closed';

export type GrievanceCategoryKey =
  | 'academic'
  | 'exam'
  | 'attendance'
  | 'conduct'
  | 'ragging'
  | 'harassment'
  | 'hostel'
  | 'infra'
  | 'fees'
  | 'admin'
  | 'transport'
  | 'other';

export type GrievanceLogKind =
  | 'submitted'
  | 'ack'
  | 'reply'
  | 'info'
  | 'student'
  | 'forward'
  | 'assign'
  | 'action'
  | 'resolved'
  | 'reopened'
  | 'closed';

export type GrievanceLogRole = 'student' | 'counsellor' | 'hod' | 'principal' | 'faculty';

export interface GrievanceLogEntry {
  id: string;
  kind: GrievanceLogKind;
  actor: string;
  role: GrievanceLogRole;
  when: string;
  text: string;
}

export type GrievanceActionStatus = 'planned' | 'progress' | 'done';

export interface GrievanceAction {
  id: string;
  text: string;
  owner: string;
  due: string;
  status: GrievanceActionStatus;
}

export interface GrievanceAttachment {
  name: string;
  url: string;
}

export interface Grievance {
  id: string;
  category: GrievanceCategoryKey;
  subject: string;
  description: string;
  desired: string;
  incident: string;
  location: string;
  attachments: GrievanceAttachment[];
  urgent: boolean;
  level: GrievanceLevel;
  handlerName: string | null;
  routedTo: GrievanceLevel;
  status: GrievanceStatus;
  ageDays: number;
  referred?: { tag: string; name: string };
  actions: GrievanceAction[];
  resolution?: { summary: string; by: string; when: string };
  feedback?: { satisfied: boolean; note?: string; when: string };
  withdrawn?: boolean;
  log: GrievanceLogEntry[];
}

export interface GrievanceDraft {
  category: GrievanceCategoryKey;
  subject: string;
  description: string;
  incident: string;
  location: string;
  desired: string;
  files: PickedFile[];
  urgent: boolean;
}

export type GrievanceFilter = 'all' | 'open' | 'submitted' | 'review' | 'resolved' | 'closed';

/** `enabled` is decided per college by the backend; `showProgress` switches the stepper on. */
export interface GrievanceConfig {
  enabled: boolean;
  showProgress: boolean;
}

// ── Navigation ──────────────────────────────────────────────────────
export type GrievancesStackParamList = {
  GrievanceList: undefined;
  GrievanceForm: undefined;
  /** `submitted` shows the "Grievance submitted" confirmation instead of the detail. */
  GrievanceDetail: { id: string; submitted?: boolean };
};
