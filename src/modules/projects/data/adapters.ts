// Maps raw academicProjectsV2 API shapes → the module's domain types, so the
// screens keep rendering the existing Project/Step/Group/Mentor models unchanged.
// Defensive where a shape was only seen null/empty (grade, group.mentor,
// invitations.received) — those degrade gracefully (guarded sections hide).
import { mIni } from './projects';
import { toSize } from '../pickers';
import type {
  RawCheckpoint,
  RawFaculties,
  RawFacultyRef,
  RawGroup,
  RawGroupMember,
  RawInvitationEntry,
  RawMentorPoolItem,
  RawProjectCore,
  RawProjectDetails,
  RawProjectListItem,
  RawRubricLevel,
  RawStudent,
} from '../services/rawTypes';
import type {
  Classmate,
  FacultyDir,
  GroupMember,
  Mentor,
  MentorMode,
  MentorNomination,
  MentorPoolItem,
  PendingInvite,
  ProjectMode,
  Project,
  ProjFile,
  RejectedInvite,
  RubricItem,
  RubricLevel,
  Step,
  StepSub,
} from '../types';

/** "2026-06-23 09:00:00" → "2026-06-23T09:00:00" (Hermes-safe). Null → ''. */
const iso = (s: string | null | undefined): string => (s ? s.replace(' ', 'T') : '');

/** Any API string field → safe trimmed string ('' for null/undefined). */
const str = (s: string | null | undefined): string => (s == null ? '' : String(s));
const trimName = (s: string | null | undefined): string => str(s).replace(/\s+$/, '');

/** `context_note` arrives either as plain text ("Edwisely") or as a JSON string such as
 *  `{"note": "Edwisely"}` (the web / newer backend shape) — which rendered raw on the mentor
 *  card, the nomination history and the edit form (ISS_29). Pull out the organisation (and a
 *  title, if one was stored); anything that isn't a JSON object is used as-is. */
const parseContextNote = (raw: string | null | undefined): { org: string; role: string } => {
  const text = str(raw).trim();
  if (!text.startsWith('{')) return { org: text, role: '' };
  try {
    const obj = JSON.parse(text) as Record<string, unknown>;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { org: text, role: '' };
    const pick = (keys: string[]): string =>
      keys
        .map((k) => obj[k])
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .find(Boolean) ?? '';
    const org = pick([
      'organisation',
      'organization',
      'org',
      'affiliation',
      'institution',
      'company',
      'note',
      'context_note',
    ]);
    const role = pick(['title', 'role', 'designation']);
    return { org, role };
  } catch {
    return { org: text, role: '' }; // looked like JSON but wasn't — show it untouched
  }
};

/** A mentor's affiliation for display. Pool and assigned mentors carry it as a JSON string —
 *  `{"role": "Faculty", "organisation": "Edwisely"}` — which rendered raw on the mentor card
 *  and in the pool list. Show "Faculty · Edwisely" (web's format); plain text passes through. */
const humanAffiliation = (raw: string | null | undefined): string => {
  const { org, role } = parseContextNote(raw);
  return [role, org].filter(Boolean).join(' · ');
};

/** mentoring_type string → MentorMode (or null = no mentor feature). */
export const toMentorMode = (t: string): MentorMode | null => {
  const v = (t || '').toLowerCase();
  if (v.includes('student')) return 'student-sourced'; // "Student-Sourced"
  if (v.includes('pool')) return 'pool'; // "Pool and Limits"
  if (
    v.includes('mapping') ||
    v.includes('mapped') ||
    v.includes('assign') ||
    v.includes('faculty')
  )
    return 'mapped'; // "Direct Mapping"
  return null; // "No Mentors"
};

const adaptMode = (teamMin: number | null, teamMax: number | null): ProjectMode => {
  if (teamMax == null || teamMax <= 1) return { kind: 'individual' };
  const a = teamMin ?? 2;
  const b = teamMax;
  return {
    kind: 'group',
    formation: 'student-formed', // API has no formation flag; the app supports forming
    groupSize: { min: Math.max(2, Math.min(a, b)), max: Math.max(a, b) },
  };
};

const mentorsField = (mentoringType: string): Project['mentors'] => {
  const mode = toMentorMode(mentoringType);
  return mode ? { enabled: true, mode } : undefined;
};

// ── list ──
export const adaptListItem = (raw: RawProjectListItem): Project => {
  const total = raw.total_steps ?? 0;
  const done = Math.min(raw.steps_completed ?? 0, total);
  // Synthetic steps so the card's "x/y" + progress bar work (list API has no steps[]).
  const steps: Step[] = Array.from({ length: total }, (_, i) => ({
    id: `s${i + 1}`,
    title: `Step ${i + 1}`,
    gate: false,
    description: '',
    dueISO: iso(raw.end_time),
    formats: [],
    maxFiles: 1,
    maxMB: 25,
    maxMarks: total ? Math.round((raw.total_marks ?? 0) / total) : 0,
    rubric: [],
    sub: i < done ? { state: 'graded', marks: 0 } : undefined,
  }));
  return {
    id: String(raw.id),
    subject: raw.subject?.trim() || raw.semester || 'Project',
    from: trimName(raw.faculty),
    title: str(raw.name),
    description: str(raw.description),
    instructions: '',
    evaluators: [],
    mode: adaptMode(raw.team_min_size, raw.team_max_size),
    mentors: mentorsField(raw.mentoring_type),
    timeline: {
      startISO: iso(raw.start_time),
      endISO: iso(raw.end_time),
      bufferDays: raw.late_buffer ?? 0,
      penaltyPctPerDay: raw.late_penalty ?? 0,
    },
    status: raw.status === 'CLOSED' ? 'closed' : undefined,
    apiStatus: raw.status,
    stepsCompleted: done,
    stepsGraded: Math.min(raw.steps_graded ?? 0, total),
    // Drives the card footer. Only mapped when the API sends a usable due_date —
    // otherwise the footer treats it as "nothing pending" rather than showing a
    // checkpoint with no deadline.
    nextCheckpoint: raw.next_checkpoint?.due_date
      ? {
          id: String(raw.next_checkpoint.id),
          title: str(raw.next_checkpoint.title) || `Checkpoint ${raw.next_checkpoint.order}`,
          order: raw.next_checkpoint.order,
          dueISO: iso(raw.next_checkpoint.due_date),
        }
      : null,
    steps,
  };
};

// ── detail ──
/** Written response the student submitted. submit_checkpoint sends it as `abstract`;
 *  get_project_details has echoed it back under different keys across builds, so read
 *  whichever non-empty field is present (prevents the response looking "lost" on the
 *  View/Edit Submission screen when only the attachments come back). */
const submissionText = (cp: RawCheckpoint): string | undefined => {
  const s = cp.submission;
  if (!s) return undefined;
  // First non-empty wins (an empty `abstract` must fall through to an alias, not win).
  const found = [s.abstract, s.written_response, s.response, s.text, s.answer]
    .map((c) => str(c).trim())
    .find((v) => v.length > 0);
  return found || undefined;
};

const adaptStepSub = (cp: RawCheckpoint): StepSub | undefined => {
  const rubric = adaptRubric(cp);
  if (cp.grade) {
    return {
      state: 'graded',
      marks: cp.grade.total_score ?? cp.grade.marks ?? 0,
      feedback: cp.grade.feedback ?? '',
      gradedBy: str(cp.grade.graded_by).trim() || undefined,
      files: mapAttachments(cp),
      text: submissionText(cp),
      late: cp.submission?.is_late === 1,
      submittedAt: iso(cp.submission?.submitted_at),
      rubricScores: adaptRubricScores(cp, rubric),
    };
  }
  if (cp.submission) {
    return {
      state: 'submitted',
      files: mapAttachments(cp),
      text: submissionText(cp),
      late: cp.submission.is_late === 1,
      submittedAt: iso(cp.submission.submitted_at),
    };
  }
  return undefined;
};

// ── rubric (best-effort: only emits criteria that clearly have a name; otherwise
//    the "How this is graded" / "Rubric breakdown" sections hide — never wrong data) ──
const levelName = (d: string | RawRubricLevel): string =>
  typeof d === 'string' ? d : str(d?.level_name || d?.label);
const levelDescText = (d: string | RawRubricLevel): string =>
  typeof d === 'string' ? '' : str(d?.description || d?.descriptor || d?.text);
const levelPct = (d: string | RawRubricLevel): number =>
  typeof d === 'string' ? 0 : Number(d?.level_percentage ?? 0);

const levelOrder = (d: string | RawRubricLevel): number =>
  typeof d === 'string' ? 0 : (d?.level_order ?? d?.level ?? 0);

const adaptRubric = (cp: RawCheckpoint): RubricItem[] =>
  (cp.rubric ?? [])
    .map((r, i) => {
      const criterion = str(r?.criterion_name || r?.criterion || r?.name || r?.title);
      if (!criterion) return null; // unknown shape → skip (section stays hidden)
      const raw = [...(r?.levels ?? r?.descriptors ?? [])].sort(
        (a, b) => levelOrder(a) - levelOrder(b),
      );
      // `rubric_scores` selects a level by its INDEX in this array, so the array must stay
      // index-aligned with the source order (#010) — every level keeps its slot. Carry the
      // name, descriptor text AND percentage so the feedback breakdown can show the
      // per-level points, exactly like web.
      const levels: RubricLevel[] = raw.map((d, li) => ({
        name: levelName(d).trim() || `Level ${li + 1}`,
        description: levelDescText(d).trim(),
        percentage: levelPct(d),
      }));
      return {
        id: String(r?.id ?? `r${i + 1}`),
        criterion,
        weight: r?.weight ?? r?.weightage ?? 0,
        levels,
      };
    })
    .filter((r): r is RubricItem => r != null);

const adaptRubricScores = (cp: RawCheckpoint, items: RubricItem[]): Record<string, number> => {
  const raw = cp.grade?.rubric_scores;
  if (!raw || items.length === 0) return {};
  const out: Record<string, number> = {};
  if (Array.isArray(raw)) {
    raw.forEach((s) => {
      const id = s?.criterion_id ?? s?.id;
      const lvl = s?.selected_level ?? s?.level;
      if (id != null && lvl != null) out[String(id)] = Number(lvl);
    });
  } else {
    Object.entries(raw).forEach(([k, v]) => {
      if (v != null) out[k] = Number(v);
    });
  }
  return out;
};

/** Filename = last path segment of the S3 URL (query/hash stripped, url-decoded). */
const fileNameFromUrl = (url: string): string => {
  const path = (url.split('?')[0] ?? url).split('#')[0] ?? url;
  const last = path.split('/').pop() || 'file';
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

/** Attachment size → display string. Backend sends a pre-formatted string
 *  ("210.65 KB"); older payloads sent raw bytes as a number. Both handled, in the
 *  backend's binary format — see pickers.ts `toSize` (ISS_99). */
const attachSize = (raw: string | number | null | undefined): string => {
  if (raw == null) return '';
  if (typeof raw === 'string') return raw.trim();
  if (raw <= 0) return '';
  // Numeric bytes (older payloads) → the backend's own string format, so every size in the
  // module reads the same way (see pickers.ts toSize).
  return toSize(raw);
};

/** Human file name from what the API returns. `file_name` comes back URL-encoded
 *  ("Screen%20Recording%202026-…"), and a name that was re-uploaded on a resubmit gets
 *  encoded AGAIN ("%2520", shown as "%25") — ISS_22 / ISS_88. Decode repeatedly until it
 *  stops changing (bounded; malformed sequences are left as they are). Showing the real
 *  name also means a resubmit re-uploads it under that name instead of compounding the
 *  encoding, and the by-name duplicate check can recognise the file. */
const decodeFileName = (raw: string): string => {
  let out = raw;
  for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(out); i++) {
    try {
      const next = decodeURIComponent(out);
      if (next === out) break;
      out = next;
    } catch {
      break;
    }
  }
  return out.trim() || raw;
};

const mapAttachments = (cp: RawCheckpoint): ProjFile[] =>
  (cp.submission?.attachments ?? []).map((a) => {
    // Attachments are objects { file_name, file_size, url }; older payloads sent
    // bare URL strings — handle both.
    const url = typeof a === 'string' ? a : (a?.url ?? '');
    const name = decodeFileName(
      typeof a === 'string' ? fileNameFromUrl(a) : a?.file_name || fileNameFromUrl(url),
    );
    const size = typeof a === 'string' ? '' : attachSize(a?.file_size);
    return { name, size, uri: url };
  });

/** Accepted formats → clean extensions ("pdf", "docx"). The API usually sends a string
 *  array, but an empty/unset list has been seen as a Postgres literal "{}" (or "{pdf,docx}")
 *  and elements carrying braces/quotes/dots — which rendered as ".{ }" (#105). Strip all of
 *  that, drop blanks and duplicates. Empty = the checkpoint doesn't restrict formats. */
const normFormats = (raw: RawCheckpoint['submission_formats']): string[] => {
  const parts = Array.isArray(raw) ? raw.map((x) => str(x)) : [str(raw)];
  const out = parts
    .flatMap((x) => x.split(/[,\s]+/))
    .map((x) =>
      x
        .replace(/[{}[\]"'.]/g, '')
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);
  return [...new Set(out)];
};

// Fallback attachment limits, used only when a checkpoint doesn't carry its own.
const DEFAULT_MAX_FILES = 5;
const DEFAULT_MAX_MB = 25;
/** A positive number from the API, else undefined (null / 0 / garbage → use the default). */
const posNum = (v: unknown): number | undefined => {
  const n = Number(v);
  return v != null && Number.isFinite(n) && n > 0 ? n : undefined;
};

const adaptStep = (cp: RawCheckpoint): Step => ({
  id: String(cp.id),
  title: cp.title || `Step ${cp.order}`,
  // Accept 1 / "1" / true — a strict `=== 1` silently dropped the gate when the API sent it
  // as a boolean or string, leaving a gated checkpoint to the generic "upcoming" rule.
  gate: cp.gated === true || Number(cp.gated) === 1,
  apiStatus: str(cp.status).trim().toUpperCase() || undefined,
  description: cp.description || '',
  dueISO: iso(cp.due_date),
  formats: normFormats(cp.submission_formats),
  // Faculty-configured per-checkpoint limits (max_files / max_size_mb). These were
  // hard-coded to 5 files / 25 MB, so a checkpoint set to e.g. 1 file / 10 MB still showed
  // and allowed 5 × 25 MB (ISS_19 / ISS_87). Defaults apply only when the API omits them.
  maxFiles: posNum(cp.max_files) ?? DEFAULT_MAX_FILES,
  maxMB: posNum(cp.max_size_mb) ?? DEFAULT_MAX_MB,
  maxMarks: cp.max_marks ?? 0,
  rubric: adaptRubric(cp), // best-effort; hides cleanly when absent/unknown shape
  sub: adaptStepSub(cp),
});

const adaptMentor = (
  m: NonNullable<RawGroup['mentor']>,
  mentorMode: MentorMode | null,
): Mentor => ({
  name: m.mentor_name || 'Mentor',
  role: m.mentor_type || 'Mentor',
  affiliation: humanAffiliation(m.affiliation) || undefined,
  email: str(m.email),
  // Source drives the card label + claim/change routing: a pool project's mentor is a
  // pool slot; a student-sourced one is a "bring your own" (external) mentor; otherwise
  // it was assigned by faculty.
  source: mentorMode === 'pool' ? 'pool' : mentorMode === 'student-sourced' ? 'external' : 'mapped',
  poolId: mentorMode === 'pool' && m.mentor_id != null ? String(m.mentor_id) : undefined,
  status: (m.status || '').toLowerCase() === 'pending' ? 'pending' : 'confirmed',
});

const adaptGroup = (
  g: RawGroup,
  currentUserId: number,
  mentorMode: MentorMode | null,
): Project['myGroup'] => {
  // The backend can send an all-null creator placeholder ({name:null, student_id:null})
  // when there's no distinct creator record. Treat that as "no creator": otherwise it was
  // added as a phantom, nameless member — and since `null === null`, wrongly tagged
  // "Creator" (PRJ_STU_033). A creator is real only with an id or a name.
  const realCreator: RawGroupMember | null =
    g.creator && (g.creator.student_id != null || !!str(g.creator.name).trim()) ? g.creator : null;
  const seen = new Set<string>();
  const members: GroupMember[] = [];
  const add = (m: RawGroupMember, pending: boolean): void => {
    // Dedup by student_id when the API sends one, else by normalized name — so a member
    // the API returns twice (or the creator already present in members[]) renders once.
    const key =
      m?.student_id != null ? `id:${m.student_id}` : `name:${str(m.name).trim().toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    members.push({
      name: str(m.name),
      av: mIni(m.name),
      you: m.student_id === currentUserId,
      // Only a real creator with a matching id earns the badge — never null === null.
      role:
        realCreator?.student_id != null && m.student_id === realCreator.student_id
          ? 'Creator'
          : undefined,
      pending,
    });
  };
  (g.members ?? []).forEach((m) => add(m, false));
  if (realCreator) add(realCreator, false); // creator may be omitted from members[]
  (g.pending_invitations ?? []).forEach((m) => add(m, true));
  return {
    name: g.team_name,
    members,
    // The APPROVED mentor comes on group.mentor. When absent, surface a still-Pending (or
    // Approved-but-not-yet-on-mentor) student-sourced request from group.mentor_nominations
    // so the nominated mentor + its status shows on mobile, matching web (PRJ_STU_030).
    mentor: g.mentor
      ? adaptMentor(g.mentor, mentorMode)
      : adaptNominationMentor(g.mentor_nominations ?? []),
    mentorLog: [],
  };
};

/** The API returns an empty group shell ({team_id:null, members:[], creator:null})
 *  when you're NOT in a group (e.g. after leaving) — treat that as no group. */
const hasRealGroup = (g: RawGroup | null): g is RawGroup =>
  !!g && (g.team_id != null || (g.members?.length ?? 0) > 0 || !!g.creator);

export const adaptDetails = (raw: RawProjectDetails, currentUserId: number): Project => {
  const p: RawProjectCore = raw.project;
  const mode = adaptMode(p.team_min_size, p.team_max_size);
  const mMode = toMentorMode(p.mentoring_type);
  return {
    id: String(p.id),
    subject: p.subject?.trim() || 'Project',
    from: trimName(p.faculty),
    title: str(p.name),
    description: p.description || '',
    instructions: p.instructions || '',
    evaluators: p.evaluators ?? [],
    mode,
    mentors: mentorsField(p.mentoring_type),
    timeline: {
      startISO: iso(p.start_time),
      endISO: iso(p.end_time),
      bufferDays: p.late_buffer ?? 0,
      penaltyPctPerDay: p.late_penalty ?? 0,
    },
    status: p.status === 'CLOSED' ? 'closed' : undefined,
    apiStatus: p.status,
    // Authoritative running grade from the API — the detail tile shows these directly
    // rather than summing per-checkpoint marks.
    marksSoFar: p.marks_so_far ?? 0,
    totalMarks: p.total_marks ?? 0,
    formationDeadlineISO: p.team_lock_time ? iso(p.team_lock_time) : undefined,
    steps: (raw.checkpoints ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map(adaptStep),
    myGroup: hasRealGroup(raw.group) ? adaptGroup(raw.group, currentUserId, mMode) : null,
    // Full nomination history for a GROUP student-sourced project comes inline on
    // group.mentor_nominations. (Individual projects fill this from get_nominations in the
    // hook.) Empty for pool/mapped/no-mentor — the history section then stays hidden.
    mentorNominations: adaptNominations(raw.group?.mentor_nominations ?? []),
    // Individual projects carry their APPROVED mentor on solo_mentor — including
    // student-sourced ones once faculty approves a nomination. solo_mentor is the source
    // of truth for the approved mentor (this is what fixes showing the latest-*nominated*
    // mentor instead of the faculty-*approved* one). When it's absent, the hook falls
    // back to get_nominations to surface a still-pending request.
    soloMentor:
      mode.kind === 'individual' && mMode && raw.solo_mentor && raw.solo_mentor.mentor_id != null
        ? adaptMentor(raw.solo_mentor, mMode)
        : undefined,
  };
};

// ── mentor pool ──
/** Slot numbers for a pool mentor. `capacity` can arrive as 0 / null when the limit isn't
 *  stored per mentor; the old `capacity ?? (claimed + available_slots)` KEPT an explicit 0
 *  (`??` only falls back on null/undefined), so a mentor with free slots read "0/0 · 0 left"
 *  and was then filtered out — "No mentors are available in the pool" (ISS_133). Use the
 *  real capacity when positive, else derive it from claimed + available_slots. If nothing
 *  numeric is known but the backend says the mentor isn't full, keep it claimable. */
const poolCapacity = (
  m: RawMentorPoolItem,
): { capacity: number; taken: number; openEnded: boolean } => {
  const taken = Math.max(0, Number(m.claimed) || 0);
  const free = Math.max(0, Number(m.available_slots) || 0);
  const capacity = Number(m.capacity) > 0 ? Number(m.capacity) : taken + free;
  return { capacity, taken, openEnded: capacity <= 0 && m.is_full === false };
};

export const adaptPoolItem = (m: RawMentorPoolItem): MentorPoolItem => ({
  id: String(m.mentor_id),
  name: str(m.mentor_name),
  role: m.mentor_type || 'Mentor',
  dept: humanAffiliation(m.affiliation),
  email: '',
  ...poolCapacity(m),
});

// ── students (Form Group roster) ──
export const adaptStudents = (rows: RawStudent[]): Classmate[] =>
  // Show everyone: NO_GROUP can be invited, INVITE_PENDING can be re-invited, and
  // IN_GROUP is listed too (dimmed + not selectable in the picker).
  (rows ?? []).map((s) => ({
    id: s.student_id,
    name: str(s.name),
    av: mIni(s.name),
    roll: str(s.roll_number),
    pending: s.status === 'INVITE_PENDING',
    inGroup: s.status === 'IN_GROUP',
  }));

// ── invitations → pending-invite banner ──
const adaptOneInvite = (inv: RawInvitationEntry | undefined): PendingInvite | null => {
  if (!inv) return null;
  const inviterId = inv.invited_by?.student_id;
  // team_members includes the inviter — drop them so the invite card doesn't list them
  // twice (they're already shown as the group creator).
  const accepted = (inv.team_members ?? [])
    .filter((m) => m.student_id !== inviterId)
    .map((m) => ({ name: str(m.name), av: mIni(m.name), pending: false }));
  // Everyone else this team has invited. Absent in older payloads → no pending rows, and
  // the "N of up to M" line still states the real limit.
  const seen = new Set(accepted.map((m) => m.name.trim().toLowerCase()));
  const pending = (inv.pending_invitations ?? [])
    .filter((m) => m.student_id !== inviterId && !seen.has(str(m.name).trim().toLowerCase()))
    .map((m) => ({ name: str(m.name), av: mIni(m.name), pending: true }));
  return {
    invitationId: inv.invitation_id,
    from: str(inv.invited_by?.name) || 'A classmate',
    fromAv: mIni(inv.invited_by?.name || '?'),
    members: [...accepted, ...pending],
    // Authoritative accepted count (includes the inviter); falls back to the roster.
    confirmedCount: inv.current_member_count ?? accepted.length + 1,
  };
};

/** EVERY pending invitation the student has received (#89) — the backend returns them
 *  all in `received`; the app used to read only `received[0]`, so a second group's
 *  invite surfaced only after the first was declined. */
export const adaptPendingInvites = (received: RawInvitationEntry[] | undefined): PendingInvite[] =>
  (received ?? []).map(adaptOneInvite).filter((x): x is PendingInvite => x != null);

/** First pending invitation, or null. */
export const adaptPendingInvite = (received: RawInvitationEntry[]): PendingInvite | null =>
  adaptPendingInvites(received)[0] ?? null;

// ── sent invitations that were declined → the "Rejected" tile under the group card.
// Only `sent` entries with a Rejected status qualify; each carries the invited student's
// name and the reason they gave (decline_note, which may be empty). ──
export const adaptRejectedInvites = (sent: RawInvitationEntry[] | undefined): RejectedInvite[] =>
  (sent ?? [])
    .filter((s) => (s?.status || '').toLowerCase() === 'rejected')
    .map((s) => ({
      name: str(s?.invited_student?.name) || 'Invited student',
      roll: str(s?.invited_student?.roll_number).trim() || undefined,
      note: str(s?.decline_note).trim(),
    }));

// ── get_faculties → College-tab directory (id + name only) ──
// V3 returns a FLAT array; the app only understood the old { same_dept, other_dept } split,
// so the College tab always came up empty — "No college faculty are available" (#28 /
// #106). Accept both: a flat list has no department grouping, so `dept` stays blank.
export const adaptFaculties = (raw: RawFaculties): FacultyDir[] => {
  const row = (f: RawFacultyRef, dept: string): FacultyDir => ({
    id: String(f.id),
    name: str(f.name).trim(),
    role: 'Faculty',
    dept,
    email: '',
  });
  const list = Array.isArray(raw)
    ? raw.map((f) => row(f, ''))
    : [
        ...(raw?.same_dept ?? []).map((f) => row(f, 'Same department')),
        ...(raw?.other_dept ?? []).map((f) => row(f, 'Other department')),
      ];
  return list.filter((f) => f.id && f.name);
};

// ── nominations → student-sourced mentor card. The active nomination is the most
// recent one that isn't rejected (get_nominations returns newest first). An "Approved"
// nomination is the confirmed mentor (no Pending pill); a "Pending" one is still
// awaiting faculty approval. Rejected-only history → no mentor.
/** Minimal shape both get_nominations (RawNomination) and group.mentor_nominations
 *  (RawGroupNomination) satisfy — only these fields drive the mentor card. */
type NominationLike = {
  mentor_name?: string | null;
  mentor_email?: string | null;
  status?: string | null;
  mentor_type?: string | null;
  /** The backend stores the mentor's ORGANISATION here (not a free-form note) — the app
   *  sends the org as context_note when nominating, so read it back the same way. */
  context_note?: string | null;
  affiliation?: string | null;
  college_account_id?: number | null;
};
const nomOrg = (n: NominationLike): string =>
  parseContextNote(n.context_note).org || str(n.affiliation).trim();
const nomRole = (n: NominationLike): string =>
  str(n.mentor_type).trim() || parseContextNote(n.context_note).role;
const nomStatus = (s: string | null | undefined): 'pending' | 'approved' | 'rejected' => {
  const v = (s || '').toLowerCase();
  return v === 'approved' ? 'approved' : v === 'rejected' ? 'rejected' : 'pending';
};

/** The CURRENT mentor derived from nominations — the most recent APPROVED one only. Like web,
 *  a still-pending (or declined) request is never shown as "your mentor": the card stays at
 *  "No mentor yet" and the request appears in Nomination history with its status. */
export const adaptNominationMentor = (noms: NominationLike[]): Mentor | null => {
  const active = noms.find((n) => nomStatus(n.status) === 'approved');
  if (!active) return null;
  const org = nomOrg(active);
  const role = nomRole(active);
  return {
    name: str(active.mentor_name) || 'Nominated mentor',
    role: role || 'Nominated mentor',
    affiliation: org || undefined,
    email: str(active.mentor_email),
    source: 'external',
    status: 'confirmed',
  };
};

/** Full nomination history (every status), newest-first as the backend returns it. Drives
 *  the "Nomination history · N" list under the mentor card (PRJ_STU_030). */
export const adaptNominations = (noms: NominationLike[]): MentorNomination[] =>
  (noms ?? []).map((n) => {
    const org = nomOrg(n);
    const role = nomRole(n);
    return {
      name: str(n.mentor_name) || 'Nominated mentor',
      email: str(n.mentor_email) || undefined,
      org: org || undefined,
      role: role || undefined,
      status: nomStatus(n.status),
      collegeAccountId: n.college_account_id != null ? String(n.college_account_id) : undefined,
    };
  });
