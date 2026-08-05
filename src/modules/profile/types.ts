// Student profile data model (fake — no API yet). Mirrors the prototype's
// STUDENT_PROFILE object 1:1. See data/profile.ts for the sample record.

export interface Identity {
  name: string;
  avatar: string;
  /** Real profile-pic URL (from getProfile.profile_pic); avatar initials are the fallback. */
  photo?: string | null;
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
  // additional_details (editable)
  academicYear?: string;
  currentSemester?: string;
  branchCode?: string;
}

export interface Language {
  /** Student-language row id (for remove); master_id identifies the language for add/update. */
  id?: number;
  masterId?: number;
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
  careerObjective?: string;
}

export interface Contact {
  collegeEmail: string;
  personalEmail: string;
  personalEmailVerified: boolean;
  phone: string;
  phoneVerified: boolean;
  altPhone: string;
  altPhoneVerified?: boolean;
  current: string;
  permanent: string;
}

export interface Guardian {
  rel: string;
  name: string;
  email?: string;
  occupation: string;
  designation?: string;
  income?: string;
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
  points?: number | null;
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
  /** Raw admission `hosteller_status` (e.g. "Day Scholar"/"Hosteller") + boarding place. */
  status?: string;
  boardingPlace?: string;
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
  id?: number;
  name: string;
  kind: string;
  verified: boolean;
  /** File URL — drives the view (preview) + download actions. */
  file: string | null;
}

/** A freshly-picked local file (from the picker) staged for upload on save. */
export interface PickedFile {
  uri: string;
  name: string;
  type: string;
}

export interface Certification {
  /** Backend row id (present once loaded) — drives update vs add vs delete on save. */
  id?: number;
  name: string;
  /** Issuing organisation (backend `issuing_organization`). */
  issuer: string;
  when: string;
  score: string;
  file: string | null;
  /** Existing attachment ids, preserved on update. */
  fileIds?: number[];
  newFile?: PickedFile;
}

export interface Activity {
  id?: number;
  name: string;
  role: string;
  org: string;
  from: string;
  to: string;
  current?: boolean;
  desc: string;
  file: string | null;
  fileIds?: number[];
  newFile?: PickedFile;
}

export interface Award {
  id?: number;
  title: string;
  org: string;
  level: string;
  year: string;
  desc: string;
  file: string | null;
  category?: string;
  fileIds?: number[];
  newFile?: PickedFile;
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
  id?: number;
  institution: string;
  /** Degree, e.g. "B.Tech" / "MSC Computer" (shown + edited). */
  detail: string;
  /** Grade / CGPA, shown as "CGPA <meta>" (edited as a number). */
  meta: string;
  period: string;
  current?: boolean;
  file: string | null;
  fileIds?: number[];
  newFile?: PickedFile;
  /** Backend `field` (field of study). Not shown in the UI; carried through so an
   *  update doesn't wipe this required column. */
  field?: string;
  /** Not shown in the edit form; carried through so updates don't wipe it. */
  description?: string;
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
  id?: number;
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
  id?: number;
  role: string;
  org: string;
  location: string;
  from: string;
  to: string;
  bullets: string[];
  file: string | null;
  fileIds?: number[];
  newFile?: PickedFile;
  type?: string;
}

export interface Project {
  id?: number;
  name: string;
  tech: string;
  link: string;
  bullets: string[];
  file: string | null;
  fileIds?: number[];
  newFile?: PickedFile;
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
  attendance?: { overall: number | null };
}

// Saved résumé selection (resume_data) — which sections/items were included.
export interface ResumeSelection {
  include_contact?: boolean;
  include_summary?: boolean;
  include_skills?: boolean;
  skill_ids?: number[];
  include_experience?: boolean;
  experience_ids?: number[];
  include_projects?: boolean;
  project_ids?: number[];
  include_education?: boolean;
  education_ids?: number[];
  include_certifications?: boolean;
  certification_ids?: number[];
  include_achievements?: boolean;
  achievement_ids?: number[];
  include_languages?: boolean;
  language_ids?: number[];
  include_activities?: boolean;
  activity_ids?: number[];
}

// A résumé entry managed inside the résumé builder.
export interface ResumeEntry {
  id: string;
  /** Backend resume id (for update/delete); absent for an unsaved local entry. */
  resumeId?: number;
  templateId?: number;
  name: string;
  template: string;
  status: 'saved' | 'draft';
  updated: string;
  /** Saved selection, restored when reopening the résumé. */
  selection?: ResumeSelection;
}

// ── Résumé Manager API ──
export interface ApiResumeTemplate {
  id: number;
  category?: string;
  name: string;
  template_key?: string;
  preview_pdf_url?: string;
  num_columns?: number;
  has_photo?: number;
}
export interface ApiStudentResume {
  id: number;
  template_id: number;
  title: string;
  resume_data?: unknown;
  status: string; // draft | generating | ready
  pdf_url?: string;
  created_at?: string;
  updated_at?: string;
}

export type ProfileStackParamList = {
  ProfileHome: undefined;
};

// ───────────────────────── Profile API (real backend) ─────────────────────────
// GET/POST on https://studenthackathon.edwisely.com/user/*. Envelope is
// { status, message, ... } — getProfile puts the record under `student_profile`.
// Spec: PROFILE_API_HANDOFF.md. Fields are optional/loose (the handoff documents
// scalar shapes); the mapper falls back to the fake base for anything missing.

export interface ApiAdmissionDetails {
  registration_number?: string | null;
  dob?: string | null;
  age?: number | null;
  gender?: string | null;
  blood_group?: string | null;
  mother_tongue?: string | null;
  citizenship?: string | null;
  present_address?: string | null;
  permanent_address?: string | null;
  hosteller_status?: string | number | null; // 1 / "Day Scholar" / "Hosteller"
  boarding_place?: string | null;
  mother_name?: string | null;
  mother_email?: string | null;
  mother_mobile?: string | null;
  mother_occupation?: string | null;
  mother_designation_office_name?: string | null;
  mother_yearly_income?: string | null;
  father_name?: string | null;
  father_email?: string | null;
  father_mobile?: string | null;
  father_occupation?: string | null;
  father_designation_office_name?: string | null;
  father_yearly_income?: string | null;
  guardian_name?: string | null;
  guardian_email?: string | null;
  guardian_mobile?: string | null;
  guardian_occupation?: string | null;
  guardian_designation_office_name?: string | null;
  guardian_yearly_income?: string | null;
  language?: string | null;
}

export interface ApiAdditionalDetails {
  section?: string | null;
  academic_year?: string | number | null;
  current_semester?: string | null;
  branch?: string | null;
  linkedin_url?: string | null;
  github_url?: string | null;
  additional_professional_links?: string | null;
  career_objective?: string | null;
  hobbies_and_interests?: string | null;
  emergency_contact_number?: string | null;
  emergency_contact_name?: string | null;
  personal_email?: string | null;
  alternate_mobile?: string | null;
  personal_email_is_verified?: number | boolean | null;
  alternate_mobile_is_verified?: number | boolean | null;
}

export interface ApiStudentProfile {
  id?: number;
  name?: string;
  roll_number?: string;
  email?: string;
  profile_pic?: string;
  gender?: string;
  mobile_number?: string;
  summary?: string;
  course_title?: string;
  semester_id?: number;
  attendance_percentage?: number;
  section?: string | null;
  batch?: string | null;
  mode?: string | null;
  active_status?: number | null;
  total_points?: number | null;
  // Some flags come back as 0/1 ints rather than booleans.
  mobile_verified?: boolean | number;
  email_verified?: boolean | number;
  department_details?: { id?: number; name?: string; full_name?: string };
  college?: { id?: number; college_full_name?: string; college_short_name?: string };
  video_resume?: { resume_video?: string | null; video_thumb?: string | null };
  // getProfile embeds these arrays directly (same shapes as the list endpoints).
  skills?: ApiSkill[];
  languages?: ApiLanguage[];
  education?: ApiEducation[];
  experience?: ApiExperience[];
  certificate?: ApiExperience[]; // backend returns these experience-shaped
  project?: ApiProject[];
  admission_details?: ApiAdmissionDetails;
  additional_details?: ApiAdditionalDetails;
}

export interface GetProfileResponse {
  status: number;
  message: string;
  student_profile?: ApiStudentProfile;
}

// ── List endpoints (each returns { status, data: [...] }) ──
export interface ApiFile {
  id: number;
  file_url: string;
  thumb_url?: string;
  file_type?: string;
}
export interface ApiListEnvelope<T> {
  status: number;
  message?: string;
  data: T;
}
export interface ApiEducation {
  id: number;
  institute: string;
  degree: string;
  field: string;
  grade: string;
  from_year?: string;
  to_year?: string;
  description?: string;
  files?: ApiFile[];
}
export interface ApiExperience {
  id: number;
  title: string;
  type?: string;
  company?: string;
  from_year?: string;
  to_year?: string;
  is_current?: number;
  location?: string;
  description?: string;
  files?: ApiFile[];
}
export interface ApiProject {
  id: number;
  title: string;
  description?: string;
  tech_stack?: string | null;
  link?: string | null;
  from_year?: string;
  to_year?: string;
  company?: string;
  location?: string;
  is_owner?: number;
  team?: { id: number; name: string; roll_number?: string; profile_pic?: string }[];
  files?: ApiFile[];
}
export interface ApiSkill {
  id: number;
  master_id?: number;
  name: string;
  category?: string;
  level?: string;
}
export interface ApiLanguage {
  id: number;
  master_id?: number;
  name: string;
  short_name?: string;
  read?: number;
  write?: number;
  listening?: number;
  speaking?: number;
}
export interface ApiCertification {
  id: number;
  title: string;
  issuing_organization?: string;
  issue_date?: string;
  score?: string;
  description?: string;
  files?: ApiFile[];
}
export interface ApiAchievement {
  id: number;
  type?: string;
  title: string;
  organization_name?: string;
  level?: string;
  year?: string;
  optional_type?: string | null;
  description?: string;
  files?: ApiFile[];
}
export interface ApiActivity {
  id: number;
  title: string;
  role?: string;
  organization?: string;
  from_date?: string;
  to_date?: string | null;
  is_current?: number;
  description?: string;
  files?: ApiFile[];
}
export interface ApiDocument {
  id: number;
  status: string; // pending | awaiting_approval | verified | rejected
  remarks: string | null;
  file_url: string;
  thumb_url?: string;
}
export interface ApiStats {
  level: number;
  current_xp: number;
  next_level_xp: number;
  day_streak: number;
  badges: number;
}
export interface ApiAcademicSnapshot {
  cgpa: number;
  attendance_percentage: number;
  current_semester: number;
  academic_year: string;
  credits_completed: number;
  credits_total: number;
  backlogs: number;
  rank: number;
  class_strength: number;
}

// Newer GET /user/v3/academicSnapshot — adds per-semester SGPA for the chart.
export interface ApiSemesterSgpa {
  semester_id: number;
  display_name: string;
  sgpa: number;
}
export interface ApiAcademicSnapshotV2 {
  cgpa: number | null;
  total_credits: number;
  total_credits_earned: number;
  backlog_count: number;
  semester_wise_sgpa: ApiSemesterSgpa[];
}
