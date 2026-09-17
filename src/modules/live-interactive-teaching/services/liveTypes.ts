// Backend contracts for the LIVE (Firestore + REST) flow — the real-time "Live Assessment"
// (and now Live Survey too; same Firestore model). Ported from STUDENT_LIVE_ASSESSMENT_FLOW.md
// (iOS) + live_assessment_student_handoff.md (REST). These are the Firestore doc shapes and the
// REST payloads — kept separate from the prototype UI types in ../types.ts.

/* ── REST: validateCode (Lambda) ── */
export interface ValidateCodeResponse {
  valid: boolean;
  message?: string;
  test_id?: number;
  code?: string;
  name?: string; // test title
  description?: string; // faculty-authored session description (LIT-S-006), when provided
  test_type?: number; // 1 = assessment, 2 = survey
  audience_mode?: string; // 'roster' | 'open' | 'hybrid'
  reveal_correct?: string; // 'on-end' | …
  anonymous?: boolean;
  show_leaderboard?: boolean;
  pacing_mode?: string; // 'faculty-paced' | …
  pacing_default_seconds?: number;
  student_id?: number;
  student_name?: string;
  student_rollnumber?: string;
  college_department_section_id?: number;
  section_name?: string;
  department_name?: string;
}

/* ── Firestore: metadata/info (faculty control state) ── */
export interface LiveMetaInfo {
  current_question?: number; // 1-based index of the question shown now; 0 = not started
  status?: string; // 'completed' ends the test; anything else = running
  subject?: string;
  title?: string;
  auto_result?: number; // 1 = reveal correct/wrong live; 0 = attempted/unattempted only
  publish_answer?: number; // 1-based index of the question whose answer faculty just published; -1/0 = none
  reveal_ends_at?: unknown; // Firestore Timestamp — the SHARED instant the current between-questions
  // pause ends. Every device ticks the "next question in Ns" countdown down from this (convert via
  // tsToMillis). Set by the faculty when a question locks; absent on the last question.
}

/* ── Firestore: Questions/{qid} ── */
export interface LiveOption {
  id?: number;
  name?: string; // HTML option text
  option_image?: string; // URL, may be empty
  media?: number;
  is_answer?: number; // 1 = correct option
}

export interface LiveQuestionDoc {
  id?: number;
  order?: number; // sort key
  question_order?: number;
  question_count?: number;
  question_type?: string;
  name?: string; // HTML question text
  math_type?: number;
  question_image?: string;
  media?: number;
  field_type?: number;
  timelimit?: number; // total seconds for THIS question (faculty can raise live)
  results_layout?: number;
  show_correct_answer?: number;
  show_results_in_percentage?: number;
  multiple_answers?: number;
  presentation_notes?: string;
  created_at?: string;
  ques_published_time?: unknown; // Firestore Timestamp — convert via tsToMillis()
  options?: LiveOption[]; // survey parity
  questions_options?: LiveOption[]; // the options shown for an assessment MCQ
}

/* ── Firestore: students/{uid} (participation record) ── */
export type LiveStudentStatus = 'joined' | 'completed' | 'auto_submitted';

export interface LiveStudentDoc {
  department?: string;
  id?: number;
  joined_at?: string;
  last_activity?: string;
  name?: string;
  roll_number?: string;
  section_id?: number;
  status?: LiveStudentStatus;
  total_score?: number;
  total_time_spent?: number;
  reason?: string;
  section_name?: string;
}

/* ── Firestore: Questions/{qid}/students/{uid} (this student's answer) ── */
export interface LiveAnswerDoc {
  answered_at?: unknown; // server Timestamp
  is_correct?: boolean;
  selected_option?: number | null; // option id; null when unanswered / auto-submitted
  time_spent?: number;
  id?: number; // student id
}

/* ── REST: getLiveAssessmentResult (Flask) ── */
export interface LiveResultOption {
  option_id: number;
  name: string;
  is_answer: number;
  selected_option: number;
  response_count: number;
}
export interface LiveResultQuestion {
  question_id: number;
  question_name: string;
  field_type: number;
  options: LiveResultOption[];
  answer_status: number;
  time_spent: number;
  selected_option_id: number;
  total_respondents: number;
}
export interface LiveResultData {
  student_data: {
    total_questions: number;
    right_answered: number;
    wrong_answered: number;
    unattempted_questions: number;
    percentage_scored: number;
    percentile: number;
  };
  questions_info: LiveResultQuestion[];
}
