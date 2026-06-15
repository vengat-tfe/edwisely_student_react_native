// Course data model (fake — no API yet). Mirrors the prototype's data objects 1:1.
import type { ComponentType } from 'react';

import type { IconProps } from './Icons';

export type IconCmp = ComponentType<IconProps>;

export interface Course {
  code: string;
  name: string;
  progress: number;
  next: string;
  grade: string;
  faculty: string;
  rank: number;
  hours: string;
}

export type ReasonKey = 'trajectory' | 'cumulative' | 'idle';
export interface SwocFocus {
  topic: string;
  unit: string;
  reason: ReasonKey;
  signal: string;
}
export interface Attendance {
  pct: number;
  present: number;
  total: number;
}

export interface TopicResource {
  title: string;
  kind: string;
  mins?: number;
  by: string;
  icon: IconCmp;
}

export type QuizStatus = 'active' | 'completed';
export interface Quiz {
  id: string;
  code: string;
  title: string;
  scope: string;
  qCount: number;
  status: QuizStatus;
  score?: number;
  correct?: number;
  total?: number;
  when: string;
}

export interface Instructor {
  name: string;
  role: string;
  office: string;
}
export interface ScheduleDay {
  day: string;
  time: string;
  room: string;
  mode: string;
}
export interface Announcement {
  title: string;
  when: string;
  body: string;
}
export interface ResumePoint {
  topic: string;
  unit: string;
  card: number;
  cards: number;
}
export interface NextClass {
  when: string;
  topic: string;
  ready: number;
}
export interface Outcome {
  code: string;
  text: string;
  attainment: number;
}
export interface TopicItem {
  name: string;
  cards: number;
  done: boolean;
  current?: boolean;
  mastery: number;
}
export interface Material {
  title: string;
  kind: string;
  icon: IconCmp;
  by: string;
  when?: string;
  mins?: number;
  done?: boolean;
  new?: boolean;
}
export interface Unit {
  name: string;
  pct: number;
  current?: boolean;
  topics: TopicItem[];
  materials?: Material[];
}
export interface Spotlight {
  kind: string;
  title: string;
  desc: string;
  icon: IconCmp;
  by: string;
}
export type TaskKind = 'pending' | 'upcoming' | 'completed';
export type TaskStatusKey = 'todo' | 'submitted' | 'graded';
export interface Task {
  type: string;
  title: string;
  kind: TaskKind;
  start: string;
  end: string;
  status: TaskStatusKey;
  score?: string;
}
export interface PracticeItem {
  title: string;
  kind: string;
  items: number;
  accuracy: number | null;
  weak?: boolean;
}
export interface Grade {
  name: string;
  score: number;
  max: number;
  weight: string;
}

export interface CourseDetail {
  instructor: Instructor;
  scheduleDays: ScheduleDay[];
  credits: number;
  announcement: Announcement;
  resume: ResumePoint;
  nextClass: NextClass;
  outcomes: Outcome[];
  units: Unit[];
  spotlight: Spotlight[];
  materials: Material[];
  tasks: Task[];
  practice: PracticeItem[];
  grades: Grade[];
}

export type DeckCardKind = 'concept' | 'visual' | 'mcq';
export interface DeckCard {
  kind: DeckCardKind;
  kicker: string;
  title: string;
  body: string;
  bullets?: string[] | null;
  callout?: string;
  code?: string;
  options?: string[];
  answer?: number;
  explain?: string;
}

export type CourseStackParamList = {
  CoursesList: undefined;
  CourseDetail: { code: string };
};

// ───────────────────────── Course Page API (real backend) ─────────────────────────
// Student course-page Lambda. Envelope: { status, message, data }. The @core/api
// client throws an ApiError on an in-body error status, so services return `.data`.
// Spec: FRONTEND_HANDOFF.md (getCourseOverview).

export interface ApiEnvelope<T> {
  status: number;
  message: string;
  data: T;
}

export interface CoTopic {
  topic_id: number;
  topic_name: string;
  topic_code: string;
  topic_type: string; // GGrandTopic | GTopic | GSubTopic
}
export interface CoSyllabusName {
  syllabus_name: string;
  completion: number | null;
  topics: CoTopic[];
}
export interface CoUnit {
  unit_id: number;
  unit_name: string;
  course_completion: number | null;
  syllabus_names: CoSyllabusName[];
}
export interface CoWhereLeft {
  unit_id: number | null;
  unit_name?: string;
  syllabus_name?: string;
  deck_id: number | null;
  card_id: number | null;
  card_number?: number;
  total_cards?: number;
  last_opened_at: string | null;
}
export interface CoFaculty {
  faculty_id?: number;
  faculty_name?: string;
  email?: string;
  role_name?: string;
  department_name?: string;
  department_full_name?: string;
  department_id?: number;
}
export interface CoOutcomeTopic extends CoTopic {
  relevance_score: number | null;
  reason: string | null;
}
export interface CoOutcome {
  id: number;
  title: string;
  unit_id: number;
  unit_name: string;
  topics: CoOutcomeTopic[];
}
export interface CoStats {
  avg_mastery: number;
  topics_mastered: number;
  total_topics: number;
  rank: number;
  time_spent_in_sec: number;
  time_spent: string;
}
export interface CourseOverview {
  syllabus: { syllabus: CoUnit[] };
  where_u_left: CoWhereLeft;
  faculty_details: CoFaculty; // {} when no college_account_id
  course_outcomes: CoOutcome[];
  stats: CoStats;
  due_soon: unknown[];
  upcoming_classes: unknown[];
  classes_schedule: unknown[];
  where_you_are_slipping: unknown[];
  strongest_topics: unknown[];
  weakest_topics: unknown[];
  spotlight: unknown[];
}

/** The (subject_mapping, section, account) triple every Course-page endpoint needs. */
export interface SubjectRef {
  csmId: number;
  sectionId: number;
  accountId?: number;
}

// ───── getStudyContent ─────
export interface CoCard {
  id: number;
  title: string;
  card_name: string;
  card_code: string;
  card_url: string;
  html: string;
  order: number | null;
  active_status: number | string;
  is_simulation: number; // 0 = card, 1 = simulation
}
export interface CoStudyTopic {
  topic_id: number;
  topic_type: string;
  topic_code: string;
  topic_name: string;
  cards: CoCard[];
}
export interface CoStudySyllabus {
  syllabus_name: string;
  topics: CoStudyTopic[];
  simulations: CoStudyTopic[];
}
export interface CoStudyUnit {
  unit_id: number;
  unit_name: string;
  syllabuses: CoStudySyllabus[];
}
export interface CoMaterialTag {
  topic_code: string;
  topic_name: string;
  topic_id: number;
  topic_type: string;
  syllabus_name: string;
}
export interface CoMaterial {
  id: number;
  name: string;
  file_url: string;
  file_type: string;
  unit_id: number | null;
  type: 'unit_level' | 'subject_level';
  readtime?: number;
  topics_tagged?: CoMaterialTag[];
  subject_content_category_id?: number;
  faculty_name?: string;
  subject_name?: string;
  csm_id?: number;
  faculty_id?: number;
}
export interface StudyContent {
  units: CoStudyUnit[];
  materials: CoMaterial[];
}

// ───── getPracticeTestsInfo ─────
export interface CoPracticeTest {
  id: number;
  name: string;
  description: string;
  topic_id: number;
  topic_code: string;
  test_type: string;
  start_time: string;
  end_time: string;
  created_at: string;
  submission_type: string;
  total_questions: number;
  correct_questions: number | null;
  wrong_questions: number | null;
  unattempted_questions: number | null;
  performance: number | null;
  time_spent: number | null;
  tab_switch: number;
}
export interface PracticeTestsInfo {
  in_progress: CoPracticeTest[];
  completed: CoPracticeTest[];
  recommendations: unknown[];
}

// ───── trackCardProgress (POST) ─────
export interface TrackCardInput {
  college_subject_mapping_id: number;
  deck_id: number;
  topic_concept_summary_id: number;
  time_spent_in_sec?: number;
}
