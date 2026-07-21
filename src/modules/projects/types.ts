// Projects data model (fake — no API yet). Mirrors the prototype.

export interface ProjFile {
  name: string;
  size: string;
  /** Local uri when picked on-device (no upload API). */
  uri?: string;
}

export interface RubricItem {
  id: string;
  criterion: string;
  weight: number;
  descriptors: string[];
}

export type SubState = 'submitted' | 'graded';

export interface StepSub {
  state: SubState;
  files?: ProjFile[];
  text?: string;
  submittedAt?: string;
  late?: boolean;
  marks?: number;
  rubricScores?: Record<string, number>;
  feedback?: string;
  group?: boolean;
}

export interface Step {
  id: string;
  title: string;
  gate: boolean;
  description: string;
  dueISO: string;
  formats: string[];
  maxFiles: number;
  maxMB: number;
  maxMarks: number;
  rubric: RubricItem[];
  sub?: StepSub;
}

export interface Timeline {
  startISO: string;
  endISO: string;
  bufferDays: number;
  penaltyPctPerDay: number;
}

export type GroupFormation = 'student-formed' | 'faculty-defined';
export type ProjectMode =
  | { kind: 'individual' }
  | { kind: 'group'; formation: GroupFormation; groupSize: { min: number; max: number } };

export type MentorSource = 'pool' | 'mapped' | 'college' | 'external';
export type MentorMode = 'pool' | 'mapped' | 'student-sourced';

export interface Mentor {
  name: string;
  role: string;
  affiliation?: string;
  email?: string;
  source: MentorSource;
  poolId?: string;
  status?: 'pending' | 'confirmed';
}

export type MentorAction = 'added' | 'changed' | 'removed';
export interface MentorLogEntry {
  at: string;
  by: string;
  action: MentorAction;
  fromName: string | null;
  toName: string | null;
}

export interface GroupMember {
  name: string;
  av: string;
  you?: boolean;
  role?: string;
  pending?: boolean;
}

export interface Group {
  name: string | null;
  createdByMe?: boolean;
  members: GroupMember[];
  mentor?: Mentor | null;
  mentorLog?: MentorLogEntry[];
}

export interface PendingInvite {
  /** Backend invitation_id — required to accept/decline. */
  invitationId?: number | string;
  from: string;
  fromAv: string;
  members: { name: string; av: string }[];
}

/** A group invitation the student sent that was declined — shown in the group card. */
export interface RejectedInvite {
  name: string;
  /** Reason the invited student gave (may be empty). */
  note: string;
}

export interface Project {
  id: string;
  subject: string;
  from: string;
  mode: ProjectMode;
  evaluators: string[];
  mentors?: { enabled: boolean; mode: MentorMode };
  title: string;
  description: string;
  instructions: string;
  timeline: Timeline;
  steps: Step[];
  /** Running grade straight from get_project_details: marks earned so far and the project
   *  total. The detail grade tile uses these instead of summing per-checkpoint marks. */
  marksSoFar?: number;
  totalMarks?: number;
  status?: 'closed';
  /** Raw status string from the API (ACTIVE | CLOSED | UPCOMING | …) — drives the status pill. */
  apiStatus?: string;
  formationDeadlineISO?: string;
  pendingInvite?: PendingInvite | null;
  /** Invitations the student sent that were declined (with the decliner's reason). */
  rejectedInvites?: RejectedInvite[];
  myGroup?: Group | null;
  soloMentor?: Mentor | null;
  mentorLog?: MentorLogEntry[];
}

export interface MentorPoolItem {
  id: string;
  name: string;
  role: string;
  dept: string;
  email: string;
  capacity: number;
  taken: number;
}

export interface FacultyDir {
  id: string;
  name: string;
  role: string;
  dept: string;
  email: string;
}

export interface Classmate {
  /** Backend student_id — required to create groups / send invitations. */
  id?: number;
  name: string;
  av: string;
  roll?: string;
  /** Already has a pending invite — can still be re-invited until they accept. */
  pending?: boolean;
  /** Already in another group — shown dimmed and not selectable. */
  inGroup?: boolean;
}

export type ProjDerived = 'scheduled' | 'running' | 'due-soon' | 'closed';
export type StepAvail = 'graded' | 'submitted' | 'open' | 'upcoming' | 'locked' | 'closed';

export type ProjectsStackParamList = {
  ProjectsList: undefined;
  ProjectsDetail: { projectId: string };
  ProjectsSubmit: { projectId: string; stepId: string };
  ProjectsFeedback: { projectId: string; stepId: string };
};
