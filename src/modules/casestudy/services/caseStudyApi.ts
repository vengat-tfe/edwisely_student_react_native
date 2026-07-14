// Case Study backend lives on a different host than the common app API, so we
// bind scoped clients with apiFor() — token injection + error handling still
// apply. viewGroupDetails is the source of truth that drives the whole flow;
// socraticDialogue handles every chat interaction; the evaluation/report calls
// finalize each phase.
import { ApiError, apiFor } from '@core/api';
import { env } from '@core/config/env';

// Env stage (test/prod) is the single source in environments.ts (env.environment.appEnvironment).
const CASE = 'https://dmj2bmy0id.execute-api.ap-south-1.amazonaws.com';
const ROOT = `${CASE}/${env.environment.appEnvironment}`;
const v3 = apiFor(`${ROOT}/v3`);
// Activity wall (case-study list) lives on a different gateway.
const WALL = 'https://rma2yovfd6.execute-api.ap-south-1.amazonaws.com';
const wall = apiFor(`${WALL}/${env.environment.appEnvironment}`);

// AI-backed calls (Socratic dialogue replies, evaluations, report generation) can take
// far longer than the global 15s axios timeout — Bedrock generation routinely runs 10–30s
// and was timing out with ECONNABORTED. Give these a generous per-request timeout; the
// fast read endpoints keep the global default so genuine failures still surface quickly.
const AI_TIMEOUT = { timeout: 90_000 };

// ─────────────────────────── shared ───────────────────────────
export interface RawTopic {
  code: string;
  name: string;
}

export interface RawContentSection {
  section_title: string;
  content: string[];
  section_order: number;
}

export interface RawCaseStudy {
  id: number;
  title: string;
  topics_covered?: RawTopic[];
  content: RawContentSection[];
}

export interface RawMessage {
  id: number | null;
  speaker_type: string; // 'ai' | 'student'
  speaker_name?: string;
  content: string;
  continue_chat?: boolean;
  created_at: string;
}

export interface RawConversation {
  exists: boolean;
  conversation_id: string | null;
  message_counts?: Record<string, unknown>;
  messages: RawMessage[];
}

// ─────────────────────── studentViewCaseStudies ───────────────────────
// (used by the launch screen to render the pickable tile)
export interface RawAssignment {
  id: number;
  title: string;
  subject_name: string;
  unit_name: string;
  group_size: number;
  allocation_mode?: string; // 'students_choose' → picker; 'faculty_allots' → direct
  start_date: string | null;
  expiry_date: string | null;
  selection_deadline_start?: string | null; // window the student may pick a case study
  selection_deadline_end?: string | null;
  is_faculty_closed?: boolean; // true if faculty closed the assessment early (see faculty-close handoff)
  faculty_closed_at?: string | null;
}

export interface RawRole {
  role_title: string | null; // null in solo mode (no role)
  role_description: string | null;
  role_tasks: string[];
  assignment_status?: string;
}

export interface RawMember extends RawRole {
  student_id: number;
  name: string;
  individual_conversation: RawConversation;
}

export interface RawAssignmentDetail {
  group_id: number;
  assignment: RawAssignment;
  case_study?: RawCaseStudy | null;
  student_role: RawRole;
  members: RawMember[];
  individual_conversation: RawConversation;
  group_conversation: RawConversation;
  assignment_status: string;
}

// "student chooses" shape: one of several case studies the student picks from.
export interface RawChoiceCaseStudy extends RawCaseStudy {
  difficulty_level?: number;
  description?: string;
  selection_info?: { available_slots?: number };
  student_selection?: { is_selected?: number };
}

/** studentViewCaseStudies returns TWO shapes: a single assigned case (the
 * RawAssignmentDetail fields) OR a "student chooses" list (case_studies[]). This
 * superset covers both; the adapter branches on `case_studies`. */
export interface RawStudentView {
  assignment: RawAssignment;
  assignment_status: string;
  assignment_id?: number;
  case_studies?: RawChoiceCaseStudy[];
  group_id?: number;
  case_study?: RawCaseStudy | null;
  student_role?: RawRole;
  members?: RawMember[];
  individual_conversation?: RawConversation;
  group_conversation?: RawConversation;
}

// ─────────────────────────── viewGroupDetails ───────────────────────────
export interface RawRoleObj {
  id: number;
  title: string;
  description: string;
  tasks: string[];
}

export interface RawCredits {
  individual: { used: number; remaining: number; limit: number };
  group: { used: number; remaining: number; limit: number };
  total_used: number;
  total_remaining: number;
}

/** Populated only once an evaluation exists. Individual and group payloads share
 * criteria_breakdown + performance_summary; individual adds dimension_scores +
 * completion_analysis, group adds key_findings + key_contributions. */
export interface RawEvaluation {
  blooms_level?: string;
  dimension_scores?: number[];
  criteria_breakdown?: { name: string; level: number; status: string; pos?: string }[];
  completion_analysis?: { title: string; content: string[] }[];
  performance_summary?: { title: string; content: string[] }[];
  key_findings?: { title: string; content: string[] }[];
  key_contributions?: { categories: string[]; seriesData: { data: number[]; name: string }[] };
}

export interface RawMemberEvaluations {
  individual: RawEvaluation | null;
  completion_percentage: number | null;
  individual_evaluated_at: string | null;
}

export interface RawGroupMember {
  student_id: number;
  name: string;
  roll_number?: string;
  avatar?: string;
  role: RawRoleObj;
  assignment_status: string;
  credits?: RawCredits;
  evaluations?: RawMemberEvaluations;
  individual_conversation: RawConversation;
  is_current_user: boolean;
  your_rubric_exists: boolean;
}

export interface RawGroupDetails {
  forming?: boolean; // synthesized client-side from the 202 "Groups are being formed" response
  notStarted?: boolean; // synthesized from the 202 "Case study not yet started" response
  group_id?: number | null;
  group_name?: string;
  assignment_id: number;
  case_study?: RawCaseStudy | null;
  group_size?: number;
  assignment_group_size?: number;
  created_at?: string;
  members?: RawGroupMember[];
  group_conversation?: RawConversation;
  report?: {
    report_exists: boolean;
    report_url: string | null;
    report_title: string | null;
    report_name?: string | null; // suggested filename for the downloaded PDF
    report_size?: string | null;
    report_id?: number;
  };
  group_evaluation?: RawEvaluation | null;
  group_rubric_exists?: boolean;
  group_overall_score?: number | null;
  ai_avatar?: string;
  time_info?: {
    start_time: string | null;
    end_time: string | null;
  };
  is_group_phase?: boolean;
  is_case_study_completed?: boolean;
  is_solo_mode?: boolean;
  mode?: string;
  is_faculty_closed?: boolean; // NEW — true if faculty explicitly closed the assessment early
}

// ─────────────────────── socraticDialogue responses ───────────────────────
export interface RawConversationCreated {
  conversation_id?: string;
  response?: string;
  is_new?: boolean;
  // Faculty-close: create_conversation returns status 200 with NO conversation_id when the
  // student hasn't started and faculty has closed the assessment. The screen must detect this
  // and show the Assessment Closed screen — no report, no follow-up API calls.
  is_assessment_closed_by_faculty?: number; // 1|0 — faculty closed for all (new close-assessment flow)
  assessment_closed?: boolean;
  force_submit?: boolean;
  conclusion_reason?: string; // 'faculty_closed' → blocked
  can_access?: boolean;
}

export interface RawDialogueReply {
  conversation_id: string;
  response: string | null;
  // Credits may come back as a flat number OR as the string-valued `credits` object the
  // group socket uses (individual_credits_limit/_used). The screen handles both shapes.
  remaining_credits?: number;
  credits?: {
    individual_credits_limit?: string;
    individual_credits_used?: string;
    [key: string]: unknown;
  };
  is_conclusion?: boolean;
  id?: number | null;
  // true when the timer ended and the backend force-submitted this student's individual
  // phase — the app then runs the evaluation/report sequence and shows the Time Out UI.
  // (Expiry also sets assessment_closed:true alongside it.)
  force_submit?: boolean;
  assessment_closed?: boolean;
  // 1 when the FACULTY closed the assessment for all (new close-assessment flow) — distinct
  // from the expiry force_submit boolean. Read on every individual_dialogue reply: on 1 the
  // app force-submits (submit_individual → generateIndividualEvaluation → generateReport) and
  // shows the Assessment Closed screen until the report lands, then routes to the report.
  is_assessment_closed_by_faculty?: number;
}

export interface RawSubmitIndividual {
  conversation_id: string;
  student_id: number;
  conclusion: string;
  status: string;
  submission_status: string;
  group_id: number;
}

// Close-assessment flow: the group create/dialogue RESPONSES carry the close flags (per the
// Force-Submit handoff) — faculty close as is_assessment_closed_by_faculty:1, expiry as
// force_submit:true + assessment_closed:true. This is the group-phase close channel (NOT the
// socket — the socket only pushes AI replies / member messages / member-status changes).
interface RawGroupCloseFlags {
  is_assessment_closed_by_faculty?: number; // 1|0 — faculty closed for all
  force_submit?: boolean; // timer expired
  assessment_closed?: boolean; // accompanies expiry
}

export interface RawGroupConversationCreated extends RawGroupCloseFlags {
  conversation_id: string;
  initial_message: string;
  is_new: boolean;
}

// Group dialogue is fire-and-confirm: the AI reply does NOT come back here — it arrives
// over the websocket (`response` event). The HTTP body is just an ack: { ok, group_id } —
// plus the close flags above when the assessment ended on this turn.
export interface RawGroupDialogueReply extends RawGroupCloseFlags {
  ok: boolean;
  group_id: number;
}

export interface RawSubmitGroup {
  student_id: number;
  group_id: number;
  submission_status: string;
  can_evaluate: boolean;
  group_status: { total_members: number; submitted_count: number; pending_members: number[] };
  conclusion: string;
}

interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

// Activity-wall item — one case-study assignment in the list.
export interface RawActivity {
  activity_id: number;
  display_name: string;
  activity_name: string;
  subject_name: string;
  activity_phase?: string;
  start_time?: string | null;
  end_time?: string | null;
  date_field?: string | null;
  is_solo_mode?: boolean;
  college_account_details?: { faculty_name?: string | null } | null;
}

export const caseStudyApi = {
  // ── case-study list (activity wall, type 34) ──
  listCaseStudies: async (): Promise<RawActivity[]> => {
    const res = await wall.get<Envelope<RawActivity[]>>('/getActivityWallDataByType', {
      params: { retrieval_type: -1, view_count: 1, activity_type_filter: 34, search_text: '' },
    });
    return res.data;
  },

  // ── launch tile ──
  assignmentDetail: async (assignmentId: number): Promise<RawStudentView> => {
    const res = await v3.get<Envelope<RawStudentView>>('/studentViewCaseStudies', {
      params: { assignment_id: assignmentId },
    });
    return res.data;
  },

  // ── student picks one of several case studies (students_choose) ──
  selectCaseStudy: async (body: {
    assignment_id: number;
    case_study_id: number;
    student_id?: number;
  }): Promise<unknown> => {
    // Params go in the JSON body (undefined student_id is omitted by serialization).
    const res = await v3.post<Envelope<unknown>>('/selectCaseStudy', {
      assignment_id: body.assignment_id,
      case_study_id: body.case_study_id,
      student_id: body.student_id,
    });
    return res.data;
  },

  // ── flow source of truth (polled) ──
  viewGroupDetails: async (assignmentId: number): Promise<RawGroupDetails> => {
    try {
      const res = await v3.get<Envelope<RawGroupDetails>>('/viewGroupDetails', {
        params: { assignment_id: assignmentId },
      });
      return res.data;
    } catch (e) {
      // Two 202 shapes (both data: null; the client throws on any non-200 in-body status):
      //   • "Groups are being formed."                         → group formation screen
      //   • "Case study not yet started. Please wait…"         → Hang Tight (pre-start)
      // Distinguish by the message (the only signal — data is null), and map to a marker
      // the screen can branch on. Anything not clearly "forming" is treated as not-started.
      if (e instanceof ApiError && e.status === 202) {
        const msg = String(e.message ?? '').toLowerCase();
        const forming = msg.includes('groups are being formed') || msg.includes('being formed');
        return forming
          ? { assignment_id: assignmentId, forming: true }
          : { assignment_id: assignmentId, notStarted: true };
      }
      throw e;
    }
  },

  // ── individual phase ──
  createConversation: async (body: {
    group_id: number;
    case_study_id: number;
    role_id: number; // group = the member's role id; solo = sentinel -1
  }): Promise<RawConversationCreated> => {
    const res = await v3.post<Envelope<RawConversationCreated>>(
      '/socraticDialogue',
      { interaction_type: 'create_conversation', ...body },
      AI_TIMEOUT,
    );
    return res.data;
  },
  individualDialogue: async (body: {
    conversation_id: string;
    message: string;
  }): Promise<RawDialogueReply> => {
    const res = await v3.post<Envelope<RawDialogueReply>>(
      '/socraticDialogue',
      { interaction_type: 'individual_dialogue', ...body },
      AI_TIMEOUT,
    );
    return res.data;
  },
  submitIndividual: async (body: { conversation_id: string }): Promise<RawSubmitIndividual> => {
    const res = await v3.post<Envelope<RawSubmitIndividual>>(
      '/socraticDialogue',
      { interaction_type: 'submit_individual_dialogue', ...body },
      AI_TIMEOUT,
    );
    return res.data;
  },
  generateIndividualEvaluation: async (body: {
    student_id: number;
    group_id: number;
  }): Promise<unknown> => {
    const res = await v3.post<Envelope<unknown>>('/generateIndividualEvaluation', body, AI_TIMEOUT);
    return res.data;
  },

  // ── group phase ──
  createGroupConversation: async (body: {
    group_id: number;
    case_study_id: number;
  }): Promise<RawGroupConversationCreated> => {
    const res = await v3.post<Envelope<RawGroupConversationCreated>>(
      '/socraticDialogue',
      { interaction_type: 'create_group_conversation', ...body },
      AI_TIMEOUT,
    );
    return res.data;
  },
  groupDialogue: async (body: {
    group_id: number;
    message: string;
    ai_enabled: boolean;
  }): Promise<RawGroupDialogueReply> => {
    const res = await v3.post<Envelope<RawGroupDialogueReply>>(
      '/socraticDialogue',
      { interaction_type: 'group_dialogue', ...body },
      AI_TIMEOUT,
    );
    return res.data;
  },
  submitGroup: async (body: { group_id: number }): Promise<RawSubmitGroup> => {
    const res = await v3.post<Envelope<RawSubmitGroup>>(
      '/socraticDialogue',
      { interaction_type: 'submit_group_dialogue', ...body },
      AI_TIMEOUT,
    );
    return res.data;
  },
  generateGroupEvaluation: async (body: { group_id: number }): Promise<unknown> => {
    const res = await v3.post<Envelope<unknown>>('/generateGroupEvaluation', body, AI_TIMEOUT);
    return res.data;
  },
  generateReport: async (body: {
    group_id?: number;
    student_id?: number;
    assignment_id?: number;
  }): Promise<unknown> => {
    const res = await v3.post<Envelope<unknown>>('/generateReport', body, AI_TIMEOUT);
    return res.data;
  },
};
