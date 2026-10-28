// Projects data model (fake — no API yet). Mirrors the prototype.

export interface ProjFile {
  name: string;
  size: string;
  /** Local uri when picked on-device (no upload API). */
  uri?: string;
}

export interface RubricLevel {
  /** Faculty's level label, e.g. "Meets expectations". */
  name: string;
  /** Faculty's per-level descriptor text (may be empty). */
  description: string;
  /** 0–100 — the fraction of this criterion's points the level earns. */
  percentage: number;
}
export interface RubricItem {
  id: string;
  criterion: string;
  weight: number;
  /** Performance levels, ordered L1→Ln (index-aligned with grade rubric scores). */
  levels: RubricLevel[];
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
  /** Who actually graded THIS checkpoint (`grade.graded_by`). Distinct from the project's
   *  `evaluators` list, which is everyone assigned — with multiple evaluators the two
   *  differ, and only this one answers "who marked my work". */
  gradedBy?: string;
  group?: boolean;
}

export interface Step {
  id: string;
  title: string;
  gate: boolean;
  /** The backend's own availability for this checkpoint (get_project_details →
   *  checkpoints[].status): OPEN = submission allowed · UPCOMING = gated and the previous
   *  checkpoint isn't graded yet · GRADED. Authoritative when present (ISS_23). */
  apiStatus?: string;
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

/** A student-sourced mentor request as returned by the backend (get_nominations /
 *  group.mentor_nominations) — the full history the student sees, each with its approval
 *  status. Distinct from MentorLogEntry (the local, session-only change log). */
export type MentorNominationStatus = 'pending' | 'approved' | 'rejected';
export interface MentorNomination {
  name: string;
  email?: string;
  /** Organisation — the backend stores this in `context_note`. */
  org?: string;
  role?: string;
  status: MentorNominationStatus;
  /** College faculty account the request was made for (group payloads carry it). */
  collegeAccountId?: string;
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
  /** Team roster excluding the inviter — accepted members first, then anyone else who
   *  was invited and hasn't answered (`pending`). */
  members: { name: string; av: string; pending?: boolean }[];
  /** Accepted members INCLUDING the inviter, straight from `current_member_count`. Used
   *  for the "currently N of up to M" line — never inferred from the roster length. */
  confirmedCount?: number;
}

/** A group invitation the student sent that was declined — shown in the group card. */
export interface RejectedInvite {
  name: string;
  /** Invited student's roll number — shown beside the name, as on web. */
  roll?: string;
  /** Reason the invited student gave (may be empty). */
  note: string;
}

/** Next checkpoint still awaiting submission (list payload). Absent/null = none left. */
export interface NextCheckpoint {
  id: string;
  title: string;
  order: number;
  dueISO: string;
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
  /** Authoritative counts from the list payload (the list has no steps[] to count). */
  stepsCompleted?: number;
  stepsGraded?: number;
  /** Next checkpoint awaiting submission — drives the list card's footer line.
   *  `null` = nothing pending, so the footer falls back to the project's close date. */
  nextCheckpoint?: NextCheckpoint | null;
  formationDeadlineISO?: string;
  /** First pending invitation (kept for callers that only need "is there one"). */
  pendingInvite?: PendingInvite | null;
  /** EVERY pending invitation — several groups can invite the same student at once, and
   *  all of them must be visible together, not revealed one per decline (#89). */
  pendingInvites?: PendingInvite[];
  /** Invitations the student sent that were declined (with the decliner's reason). */
  rejectedInvites?: RejectedInvite[];
  myGroup?: Group | null;
  soloMentor?: Mentor | null;
  mentorLog?: MentorLogEntry[];
  /** Full student-sourced nomination history (all statuses), shown under the mentor card —
   *  from group.mentor_nominations (groups) or get_nominations (individual). */
  mentorNominations?: MentorNomination[];
}

export interface MentorPoolItem {
  id: string;
  name: string;
  role: string;
  dept: string;
  email: string;
  capacity: number;
  taken: number;
  /** No per-mentor number came back, but the pool says this mentor isn't full — claimable
   *  without a slot count. */
  openEnded?: boolean;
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
