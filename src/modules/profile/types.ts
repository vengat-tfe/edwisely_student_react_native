// Student profile data model (fake — no API yet). Mirrors the prototype's
// STUDENT_PROFILE object 1:1. See data/profile.ts for the sample record.

export interface Identity {
  name: string;
  avatar: string;
  roll: string;
  regNo: string;
  admYear: number;
  program: string;
  branch: string;
  school: string;
  semester: number;
  section: string;
  batch: string;
  status: string;
  mode: string;
}

export interface Language {
  name: string;
  level: string;
}

export interface Personal {
  dob: string;
  gender: string;
  bloodGroup: string;
  nationality: string;
  category: string;
  religion: string;
  motherTongue: string;
  videoResume: string | null;
  languages: Language[];
  hobbies: string;
}

export interface Contact {
  collegeEmail: string;
  personalEmail: string;
  personalEmailVerified: boolean;
  phone: string;
  phoneVerified: boolean;
  altPhone: string;
  current: string;
  permanent: string;
}

export interface Guardian {
  rel: string;
  name: string;
  occupation: string;
  phone: string;
  primary?: boolean;
}

export interface Mentor {
  name: string;
  title: string;
  email: string;
  phone: string;
  avatar: string;
}

export interface SemesterRow {
  sem: string;
  sgpa: number;
  credits: number;
  current?: boolean;
}

export interface Academics {
  cgpa: number;
  creditsEarned: number;
  creditsRequired: number;
  backlogs: number;
  classRank: number;
  classSize: number;
  standing: string;
  honours: string;
  semesters: SemesterRow[];
}

export interface FeeRow {
  term: string;
  amount: number;
  status: string;
  date: string;
}

export interface Fees {
  status: string;
  totalAnnual: number;
  paid: number;
  due: number;
  dueDate: string;
  scholarship: string;
  history: FeeRow[];
}

export interface Hostel {
  resident: boolean;
  block: string;
  room: string;
  type: string;
  warden: string;
  mess: string;
}

export interface IssuedBook {
  title: string;
  due: string;
  overdue: boolean;
}

export interface Library {
  booksOut: number;
  dues: number;
  maxBooks: number;
  issued: IssuedBook[];
}

export interface DocumentRow {
  name: string;
  kind: string;
  verified: boolean;
}

export interface Certification {
  name: string;
  when: string;
  score: string;
  file: string | null;
}

export interface Activity {
  name: string;
  role: string;
  org: string;
  from: string;
  to: string;
  current?: boolean;
  desc: string;
  file: string | null;
}

export interface Award {
  title: string;
  org: string;
  level: string;
  year: string;
  desc: string;
  file: string | null;
  category?: string;
}

export interface Achievements {
  level: number;
  xp: number;
  xpNext: number;
  streak: number;
  badges: number;
  certifications: Certification[];
  activities: Activity[];
  awards: Award[];
}

export interface Education {
  institution: string;
  detail: string;
  meta: string;
  period: string;
  current?: boolean;
  file: string | null;
  // Populated only while editing (split from `period`); folded back on save.
  from?: string;
  to?: string;
}

export interface CertificateRow {
  name: string;
  org: string;
  type: string;
  period: string;
  file: string | null;
}

export interface SkillItem {
  name: string;
  level: string;
}

export interface SkillGroup {
  category: string;
  items: SkillItem[];
}

export interface Placement {
  status: string;
  resumeUploaded: boolean;
  internships: number;
  cgpaMet: boolean;
}

export interface ProfileLinks {
  github: string;
  linkedin: string;
  portfolio: string;
}

export interface Experience {
  role: string;
  org: string;
  location: string;
  from: string;
  to: string;
  bullets: string[];
  file: string | null;
  type?: string;
}

export interface Project {
  name: string;
  tech: string;
  link: string;
  bullets: string[];
  file: string | null;
}

export interface StudentProfile {
  identity: Identity;
  personal: Personal;
  contact: Contact;
  guardians: Guardian[];
  emergency: { name: string; phone: string };
  mentor: Mentor;
  academics: Academics;
  fees: Fees;
  hostel: Hostel;
  library: Library;
  documents: DocumentRow[];
  achievements: Achievements;
  education: Education[];
  certificates: CertificateRow[];
  skillGroups: SkillGroup[];
  placement: Placement;
  summary: string;
  links: ProfileLinks;
  experience: Experience[];
  projects: Project[];
  attendance?: { overall: number };
}

// A résumé entry managed inside the résumé builder (local-only in the prototype).
export interface ResumeEntry {
  id: string;
  name: string;
  template: string;
  status: 'saved' | 'draft';
  updated: string;
}

export type ProfileStackParamList = {
  ProfileHome: undefined;
};
