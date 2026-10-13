// Case Study data model (fake — no API yet). Mirrors the prototype's CASE_STUDY.

export type CasePhase =
  | 'select'
  | 'hangtight' // pre-start: solo (or group after formation) waiting for start_time
  | 'groupforming' // pre-start: group 202 "Groups are being formed"
  | 'brief'
  | 'individual'
  | 'group'
  | 'ireport'
  | 'greport'
  | 'soloreport';

export interface CaseRole {
  id: string;
  name: string;
  persona: string;
  tasks: string[];
}

export interface CaseMember {
  name: string;
  roleId: string;
  me?: boolean;
  av?: string;
}

export interface RubricRow {
  criterion: string;
  level: number; // 1..3
  status: 'Exceeded' | 'Met' | 'Not met';
}

/** One titled content section of a case study, as shown in the Case brief. */
export interface BriefSection {
  title: string;
  items: string[];
}

export interface FindingBlock {
  head: string;
  items: string[];
}

/** One labelled contribution dimension (web "Your contribution" / "Key contributions"). */
export interface ContributionDim {
  label: string;
  value: number;
}

export interface CaseReport {
  individualScore: number;
  dimensions: number[]; // [participation, reasoning, roleFidelity, coverage]
  // IOS_009: labelled contribution dimensions from key_contributions (Participation Frequency /
  // Content Quality / Role Effectiveness / Collaboration Skills) — the web "Your contribution".
  contribution?: ContributionDim[];
  contentQuality?: number; // the hero badge value (the Content Quality dimension)
  contentQualityLabel?: string; // …and its name, as the chart shows it (API name, else static)
  strengths: string[];
  improve: string[];
  rubric: RubricRow[];
  findings?: FindingBlock[];
  group?: {
    overall: number;
    strengths: string[];
    improve: string[];
    rubric: RubricRow[];
    contributions: Record<string, number[]>;
    // IOS_009: category labels for the per-member contribution arrays above, and the group
    // "Key findings" blocks (Solution Highlights / Discussion Quality / Case Completion).
    contributionLabels: string[];
    findings?: FindingBlock[];
  };
}

export interface GroupScriptLine {
  who: string; // 'ai' | member name
  text: string;
}

export interface CaseItem {
  id: string;
  status: 'available' | 'completed';
  mode: 'solo' | 'group';
  title: string;
  subject: string;
  difficulty: number; // 1..5
  durationMins: number;
  bloom: string;
  tags: string[];
  scenario: string;
  context: string;
  // Key facts (the facts-and-figures section), joined into one paragraph — shown as "Background —"
  // in the Case brief, matching web. Optional so the fake prototype dataset needn't carry it.
  background?: string;
  // Every content section except Discussion Questions, in order, for the Case brief drawer (matches
  // web: CONTEXT / PROBLEM STATEMENT / KEY FACTS each under its own heading). Optional so the fake
  // prototype dataset needn't carry it.
  briefSections?: BriefSection[];
  // The 'Key Facts' section as separate points — the picker's details sheet lists them as bullets.
  keyFacts?: string[];
  objectives: string[];
  myRole: string;
  roles: CaseRole[];
  facilitator: string[];
  groupMembers: CaseMember[];
  groupScript: GroupScriptLine[];
  report?: CaseReport;
  result?: { individualScore: number; groupScore: number };
  startAt?: string; // assignment start_date (drives the "Starts in" timer)
  endAt?: string; // assignment expiry_date (drives the "Closes in" timer)
  allocationMode?: string; // 'students_choose' → picker; else faculty-allotted
  selectionStartAt?: string; // selection_deadline_start (picker info banner)
  selectionEndAt?: string; // selection_deadline_end
  selected?: boolean; // student_selection.is_selected === 1 (chooser highlight)
  availableSlots?: number; // selection_info.available_slots (0 → full, non-selectable)
  facultyClosed?: boolean; // assignment.is_faculty_closed — faculty closed the assessment early
}

export interface CaseStudyData {
  title: string;
  course: string;
  from: string;
  selectClosesAt: string;
  aiCredits: { individual: number; group: number };
  caseSecs: number;
  cases: CaseItem[];
}

/** A chat message in either phase. */
export interface ChatMsg {
  from: 'ai' | 'student' | 'member';
  text: string;
  who?: string; // member name
  role?: string; // member role label
  // Server message id — carried by BOTH the REST transcript (RawMessage.id) and the socket
  // `response` payload. Needed because the server REPLAYS the last response when a socket
  // (re)subscribes, so the same message can arrive from two sources; the id is what lets the
  // screen recognise it and not render it twice.
  id?: number | null;
  // #22 / #31: when the message was sent (epoch ms) — rendered beside group-chat bubbles, matching
  // web. From the transcript's `created_at`; live (realtime / optimistic) messages use arrival time.
  at?: number;
}

export type CaseStudyStackParamList = {
  CaseStudyList: undefined;
  CaseStudy: {
    assignmentId: number;
    // Selection window + start time from the Activity Wall. Non-null only for the
    // 'student_choose' picker; drive the API gating + pre-start screens. Optional so
    // legacy entry points (e.g. CaseStudyList) fall back to the always-both behavior.
    selectionStart?: string | null;
    selectionEnd?: string | null;
    startTime?: string | null;
    endTime?: string | null;
  };
};
