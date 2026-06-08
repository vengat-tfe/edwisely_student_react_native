// Case Study data model (fake — no API yet). Mirrors the prototype's CASE_STUDY.

export type CasePhase =
  | 'select'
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

export interface FindingBlock {
  head: string;
  items: string[];
}

export interface CaseReport {
  individualScore: number;
  dimensions: number[]; // [participation, reasoning, roleFidelity, coverage]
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
  objectives: string[];
  myRole: string;
  roles: CaseRole[];
  facilitator: string[];
  groupMembers: CaseMember[];
  groupScript: GroupScriptLine[];
  report?: CaseReport;
  result?: { individualScore: number; groupScore: number };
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
}

export type CaseStudyStackParamList = {
  CaseStudy: undefined;
};
