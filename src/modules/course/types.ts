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
