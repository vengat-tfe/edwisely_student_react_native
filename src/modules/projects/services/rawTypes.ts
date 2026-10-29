// Raw response shapes from academicProjectsV2/* — captured live from the staging
// backend. Fields marked "UNCONFIRMED" had only null/empty samples available; they
// are mapped defensively in adapters.ts and should be verified against a real
// graded / grouped / invited project payload.

/** The next checkpoint the student still has to submit (get_my_projects). Null/absent
 *  once nothing is pending — that's what switches the card footer from a checkpoint
 *  deadline to the project's own closing date. */
export interface RawNextCheckpoint {
  id: number;
  title: string;
  order: number;
  due_date: string; // "YYYY-MM-DD HH:mm:ss"
}

export interface RawProjectListItem {
  id: number;
  name: string;
  description: string;
  subject: string | null;
  semester: string | null;
  faculty: string;
  status: string; // ACTIVE | CLOSED (others possible)
  start_time: string; // "YYYY-MM-DD HH:mm:ss"
  end_time: string;
  late_buffer: number;
  late_penalty: number;
  marks_so_far: number;
  total_marks: number;
  total_steps: number;
  steps_completed: number;
  steps_graded?: number;
  next_checkpoint?: RawNextCheckpoint | null;
  mentoring_type: string; // "No Mentors" | "Student-Sourced" | (pool/mapped strings TBD)
  in_group: boolean;
  team: number;
  team_min_size: number | null;
  team_max_size: number | null;
}

export interface RawAttachment {
  file_name?: string | null;
  /** Pre-formatted by the backend, e.g. "210.65 KB". Older payloads sent raw bytes
   *  as a number; the adapter accepts both (and null). */
  file_size?: string | number | null;
  url: string;
}

export interface RawSubmission {
  id: number;
  /** Attachments — objects { file_name, file_size, url }; older payloads sent bare
   *  URL strings, so the adapter accepts both. */
  attachments: (RawAttachment | string)[];
  is_late: number; // 0 | 1
  submitted_at: string;
  /** Echo of what submit_checkpoint sent (title + written response). The written
   *  response was sent as `abstract`; get_project_details has been observed to echo
   *  it back under different keys depending on the build, so the adapter reads any of
   *  these (first non-empty wins). */
  title?: string | null;
  abstract?: string | null;
  written_response?: string | null;
  response?: string | null;
  text?: string | null;
  answer?: string | null;
}

/** Rubric criterion — verified live shape: { criterion_name, id, weight,
 *  levels:[{ id, level_name, level_order, level_percentage, description }] }.
 *  Legacy field aliases kept so the adapter tolerates older payloads too. */
export interface RawRubricLevel {
  id?: number | string | null;
  level_name?: string | null;
  level_order?: number | null;
  level_percentage?: number | null;
  description?: string | null;
  // legacy aliases
  level?: number | null;
  descriptor?: string | null;
  label?: string | null;
  text?: string | null;
}
export interface RawRubricCriterion {
  id?: number | string | null;
  criterion_name?: string | null;
  weight?: number | null;
  levels?: (string | RawRubricLevel)[] | null;
  // legacy aliases
  criterion?: string | null;
  name?: string | null;
  title?: string | null;
  weightage?: number | null;
  descriptors?: (string | RawRubricLevel)[] | null;
}
export interface RawRubricScore {
  criterion_id?: number | string | null;
  id?: number | string | null;
  level?: number | null;
  selected_level?: number | null;
}

export interface RawGrade {
  /** Marks awarded — the backend sends `total_score`; `marks` kept as a legacy alias. */
  total_score?: number;
  marks?: number;
  grade_status?: number; // 1 = graded (observed)
  feedback?: string;
  graded_by?: string;
  rubric_scores?: Record<string, number> | RawRubricScore[] | null;
}

export interface RawCheckpoint {
  id: number;
  title: string;
  description: string;
  order: number;
  due_date: string;
  /** 0 | 1 — has also been seen as a boolean / string, so parse defensively. */
  gated: number | boolean | string;
  max_marks: number;
  /** Faculty-configured attachment limits for THIS checkpoint (get_project_details). */
  max_files?: number | null;
  max_size_mb?: number | null;
  status: string; // OPEN | UPCOMING | GRADED (API contract)
  /** Usually a string array; some rows come back as a Postgres array literal ("{pdf,docx}",
   *  "{}") or null — normalized in adapters.ts. */
  submission_formats: string[] | string | null;
  submission: RawSubmission | null;
  grade: RawGrade | null;
  rubric?: RawRubricCriterion[] | null;
}

export interface RawGroupMember {
  name: string;
  roll_number: string;
  student_id: number;
}

export interface RawGroupMentor {
  // UNCONFIRMED — mentor was null in every sample. Best-effort.
  mentor_id?: number;
  mentor_name?: string;
  mentor_type?: string;
  affiliation?: string | null;
  email?: string;
  status?: string;
}

/** A student-sourced mentor request on the GROUP, echoed inside get_project_details →
 *  group.mentor_nominations. Distinct from the top-level get_nominations shape (`id` here
 *  vs `nomination_id`, plus college_account_id/affiliation). The approved mentor still lands
 *  on group.mentor; a still-Pending (or Rejected) request only appears here. */
export interface RawGroupNomination {
  id?: number;
  mentor_name?: string | null;
  mentor_email?: string | null;
  mentor_type?: string | null;
  affiliation?: string | null;
  college_account_id?: number | null;
  context_note?: string | null;
  created_at?: string | null;
  status?: string; // pending | approved | rejected
}

export interface RawGroup {
  team_id: number;
  team_name: string | null;
  creator: RawGroupMember;
  members: RawGroupMember[];
  mentor: RawGroupMentor | null;
  /** Student-sourced nominations for this group (pending/approved/rejected). Present on
   *  get_project_details; the approved one is also on `mentor`. Absent in older payloads. */
  mentor_nominations?: RawGroupNomination[] | null;
  pending_invitations: RawGroupMember[]; // UNCONFIRMED shape (empty samples)
}

export interface RawProjectCore {
  id: number;
  name: string;
  description: string;
  instructions: string;
  subject: string | null;
  faculty: string;
  evaluators: string[];
  status: string;
  start_time: string;
  end_time: string;
  late_buffer: number;
  late_penalty: number;
  marks_so_far: number;
  total_marks: number;
  total_steps: number;
  steps_completed: number;
  mentoring_type: string;
  team: number;
  team_min_size: number | null;
  team_max_size: number | null;
  /** When the team locks / formation window closes (group projects). */
  team_lock_time?: string | null;
}

export interface RawProjectDetails {
  project: RawProjectCore;
  checkpoints: RawCheckpoint[];
  group: RawGroup | null;
  /** Mentor for an INDIVIDUAL project (groups carry their mentor on group.mentor).
   *  UNCONFIRMED — null/absent in every sample; mapped defensively (same shape as
   *  the group mentor). Verify against a graded individual project with a mentor. */
  solo_mentor?: RawGroupMentor | null;
}

export interface RawMentorPoolItem {
  mentor_id: number;
  mentor_name: string;
  mentor_type: string;
  affiliation: string | null;
  capacity: number | null;
  claimed: number;
  available_slots: number;
  is_full: boolean;
}

export interface RawMentorPool {
  mentors: RawMentorPoolItem[];
  total_capacity: number;
  total_claimed: number;
}

export interface RawStudent {
  student_id: number;
  name: string;
  roll_number: string;
  status: string; // IN_GROUP | INVITE_PENDING | NO_GROUP
}

export interface RawInvitationEntry {
  invitation_id?: number;
  team_id?: number;
  status?: string; // received: Pending; sent: Pending | Rejected | Accepted
  created_at?: string;
  current_member_count?: number;
  /** Reason the invited student gave when declining (present on rejected `sent` invites). */
  decline_note?: string;
  /** The student who sent the invite (also appears in team_members). */
  invited_by?: RawGroupMember;
  /** The student who was invited — present on `sent` invitations. */
  invited_student?: RawGroupMember;
  /** Current team roster — INCLUDES the inviter. Accepted members only. */
  team_members?: RawGroupMember[];
  /** Other students this team has invited who haven't answered yet. Rendered as greyed
   *  "invite pending" rows on the invitation card so the invitee can see why the team
   *  isn't full. Absent in older payloads — the card degrades to the accepted roster. */
  pending_invitations?: RawGroupMember[];
}

export interface RawInvitations {
  received: RawInvitationEntry[];
  sent: RawInvitationEntry[];
}

export interface RawNomination {
  nomination_id: number;
  mentor_name: string;
  mentor_email: string;
  context_note: string;
  nominated_by: string;
  created_at: string;
  status: string; // Pending | Approved | Rejected
}

export interface RawFacultyRef {
  id: number;
  name: string;
}

/** get_faculties. V3 returns a FLAT array `[{ id, name }]` (all college accounts); older
 *  builds split it into same/other department. Both shapes are accepted. */
export type RawFaculties =
  | RawFacultyRef[]
  | { same_dept?: RawFacultyRef[] | null; other_dept?: RawFacultyRef[] | null };

// ── Multipart checkpoint submission (MULTIPART_UPLOAD_FRONTEND_HANDOFF) ──
// Files go device → S3 directly via presigned part URLs; only JSON passes through the API.

/** One presigned S3 UploadPart URL (part_number is 1-based). */
export interface RawMultipartPart {
  part_number: number;
  url: string;
}

/** submit_checkpoint_multipart_initiate → data.files[] — one S3 multipart upload per file.
 *  `parts` is sized to the checkpoint's MAX file size, so it can hold more URLs than a
 *  given file needs — upload only ceil(fileSize / part_size) of them. */
export interface RawMultipartFile {
  /** Index into the files_meta array sent to initiate. */
  index: number;
  file_name: string;
  /** Display size ("6.4 MB") — echoed back untouched at complete. */
  file_size: string;
  key: string;
  upload_id: string;
  url: string;
  part_size: number;
  part_count: number;
  parts: RawMultipartPart[];
}

export interface RawMultipartInit {
  /** 10 MiB (10485760) — the slice size every part must use. */
  part_size: number;
  files: RawMultipartFile[];
}

/** A part that was actually uploaded — `etag` is lowercase and kept verbatim (with quotes). */
export interface RawMultipartCompletedPart {
  part_number: number;
  etag: string;
}

/** complete → uploaded_files[] entry. */
export interface RawMultipartUploadedFile {
  key: string;
  upload_id: string;
  file_name: string;
  file_size: string;
  parts: RawMultipartCompletedPart[];
}

/** A previously-submitted attachment carried over unchanged into a resubmission. */
export interface RawKeptAttachment {
  url: string;
  file_name: string;
  file_size: string | null;
}

/** complete → data. */
export interface RawSubmitResult {
  submission_id: number;
  is_late: number;
}
