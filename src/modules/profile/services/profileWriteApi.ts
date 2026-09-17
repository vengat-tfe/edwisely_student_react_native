// Student Profile WRITE endpoints (add / update / delete / upload / OTP / résumé).
// Host studenthackathon.edwisely.com/user/* — same @core/api client (Bearer auto,
// in-body error → global popup). Spec: PROFILE_API_HANDOFF.md.
//
// Two multipart helpers:
//  - `form()` builds a multipart STRING for text-only fields (proven in authApi).
//  - `fileForm()` builds an RN FormData for requests that include file uploads.
// Every endpoint is multipart/form-data POST unless noted (otpVerify is GET).
import { api } from '@core/api';

// RN file part for uploads (from expo-document-picker / image-picker).
export interface FilePart {
  uri: string;
  name: string;
  type: string;
}

const BOUNDARY = '----EdwiselyProfileWriteBoundary7MA4YWxkTrZu0gW';
const FORM_HEADERS = { 'Content-Type': `multipart/form-data; boundary=${BOUNDARY}` };

// Text-only multipart body (no files).
// A raw newline inside a value corrupts this backend's line-based multipart parse
// (a description with a line break → phantom field → 500). Collapse CR/LF to a space.
const oneLine = (v: string): string => v.replace(/\r\n|\r|\n/g, ' ');
const form = (fields: object): string =>
  `${Object.entries(fields)
    .filter(([, v]) => v != null)
    .map(
      ([k, v]) =>
        `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${oneLine(String(v))}\r\n`,
    )
    .join('')}--${BOUNDARY}--\r\n`;

const postForm = <T = unknown>(url: string, fields: object) =>
  api.post<T>(url, form(fields), { headers: FORM_HEADERS });

// Multipart with files — RN FormData (axios fills the boundary).
const fileForm = (fields: object, files: { field: string; file: FilePart }[]): FormData => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => {
    if (v != null) fd.append(k, String(v));
  });
  files.forEach(({ field, file }) => fd.append(field, file as unknown as Blob));
  return fd;
};

const postFiles = <T = unknown>(
  url: string,
  fields: object,
  files: { field: string; file: FilePart }[],
) => api.post<T>(url, fileForm(fields, files));

// `old_attachment_id` / `team` / `skills` etc. are sent as literal JSON-ish list strings.
const list = (ids: (number | string)[]): string => `[${ids.join(',')}]`;

export const profileWriteApi = {
  // ── Profile ──
  updateProfilePic: (file: FilePart) =>
    postFiles('/user/v2/updateProfilePic', {}, [{ field: 'profile_pic', file }]),
  updateMobile: (mobile: string) => postForm('/user/v2/updateMobile', { mobile }),
  verifyMobileOtp: (mobile: string, otp: string) =>
    api.get('/user/v2/otpVerify', { params: { mobile, otp } }),
  updateEmail: (email: string) => postForm('/user/v2/updateEmail', { email }),
  // Personal-email OTP flow (V3) — replaces the old link-based updateEmail verification.
  sendPersonalEmailOtp: (email: string) => postForm('/user/v3/sendPersonalEmailOtp', { email }),
  verifyPersonalEmailOtp: (otp: string) =>
    api.get('/user/v3/verifyPersonalEmailOtp', { params: { otp } }),
  // Alternate-mobile OTP flow (V3) — verify the alternate number.
  updateAltMobile: (mobile: string) => postForm('/user/v3/updateAltMobile', { mobile }),
  verifyAltMobileOtp: (otp: string) => api.get('/user/v3/verifyAltMobileOtp', { params: { otp } }),
  addVideoResume: (file: FilePart) =>
    postFiles('/user/v2/addVideoResume', {}, [{ field: 'resume_video', file }]),
  deleteVideoResume: () => postForm('/user/v2/deleteVideoResume', {}),

  // ── Education (v3) ──
  addEducation: (f: EducationInput, files: FilePart[] = []) =>
    postFiles(
      '/user/v3/addEducation',
      f,
      files.map((file) => ({ field: 'attachments', file })),
    ),
  updateEducation: (id: number, f: EducationInput, keep: number[], files: FilePart[] = []) =>
    postFiles(
      '/user/v3/updateEducation',
      { education_id: id, ...f, old_attachment_id: list(keep) },
      files.map((file) => ({ field: 'new_attachments', file })),
    ),
  deleteEducation: (id: number) => postForm('/user/v3/deleteEducation', { education_id: id }),

  // ── Experience (v3) ──
  addExperience: (f: ExperienceInput, files: FilePart[] = []) =>
    postFiles(
      '/user/v3/addExperience',
      f,
      files.map((file) => ({ field: 'attachments', file })),
    ),
  updateExperience: (id: number, f: ExperienceInput, keep: number[], files: FilePart[] = []) =>
    postFiles(
      '/user/v3/updateExperience',
      { experience_id: id, ...f, old_attachment_id: list(keep) },
      files.map((file) => ({ field: 'new_attachments', file })),
    ),
  deleteExperience: (id: number) => postForm('/user/v3/deleteExperience', { experience_id: id }),

  // ── Projects (v5) ──
  addProject: (f: ProjectInput, files: FilePart[] = []) =>
    postFiles(
      '/user/v5/addProject',
      f,
      files.map((file) => ({ field: 'attachments', file })),
    ),
  updateProject: (id: number, f: ProjectInput, keep: number[], files: FilePart[] = []) =>
    postFiles(
      '/user/v5/updateProject',
      { project_id: id, ...f, old_attachment_id: list(keep) },
      files.map((file) => ({ field: 'new_attachments', file })),
    ),
  deleteProject: (id: number) => postForm('/user/v5/deleteProject', { project_id: id }),

  // ── Skills (v2) ──
  addStudentSkills: (skills: { skill_id: number; level: string }[]) =>
    postForm('/user/v2/addStudentSkills', { skills: JSON.stringify(skills) }),
  // Custom skill carries its category (V3) — without it the backend files it under "Other".
  addCustomSkill: (custom: { name: string; level: string; category: string }[]) =>
    postForm('/user/v2/addStudentSkills', { custom_skill: JSON.stringify(custom) }),
  updateStudentSkills: (skills: { id: number; level: string }[]) =>
    postForm('/user/v2/updateStudentSkills', { skills: JSON.stringify(skills) }),
  // Backend expects a JSON array of ids (e.g. [3527,3528]) — same shape as add/update and the
  // web client. A bare id string errored, failing the whole skills save even when the add/update
  // calls succeeded.
  removeStudentSkills: (ids: (number | string)[]) =>
    postForm('/user/v2/removeStudentSkills', { skills: JSON.stringify(ids.map(Number)) }),

  // ── Languages (v2) ──
  addStudentLanguage: (f: LanguageInput) => postForm('/user/v2/addStudentLanguage', f),
  updateStudentLanguage: (f: LanguageInput) => postForm('/user/v2/updateStudentLanguage', f),
  removeStudentLanguage: (id: number | string) =>
    postForm('/user/v2/removeStudentLanguage', { languages: String(id) }),

  // ── Achievements (v3) ──
  addAchievement: (f: AchievementInput, files: FilePart[] = []) =>
    postFiles(
      '/user/v3/addAchievement',
      f,
      files.map((file) => ({ field: 'attachments', file })),
    ),
  updateAchievement: (id: number, f: AchievementInput, keep: number[], files: FilePart[] = []) =>
    postFiles(
      '/user/v3/updateAchievement',
      { achievement_id: id, ...f, old_attachment_id: list(keep) },
      files.map((file) => ({ field: 'new_attachments', file })),
    ),
  deleteAchievement: (id: number) => postForm('/user/v3/deleteAchievement', { achievement_id: id }),

  // ── Certifications (v3) ──
  addCertification: (f: CertificationInput, files: FilePart[] = []) =>
    postFiles(
      '/user/v3/addCertification',
      f,
      files.map((file) => ({ field: 'attachments', file })),
    ),
  updateCertification: (
    id: number,
    f: CertificationInput,
    keep: number[],
    files: FilePart[] = [],
  ) =>
    postFiles(
      '/user/v3/updateCertification',
      { certification_id: id, ...f, old_attachment_id: list(keep) },
      files.map((file) => ({ field: 'new_attachments', file })),
    ),
  deleteCertification: (id: number) =>
    postForm('/user/v3/deleteCertification', { certification_id: id }),

  // ── Activities & Clubs (v3) ──
  addActivity: (f: ActivityInput, files: FilePart[] = []) =>
    postFiles(
      '/user/v3/addActivityAndClub',
      f,
      files.map((file) => ({ field: 'attachments', file })),
    ),
  updateActivity: (id: number, f: ActivityInput, keep: number[], files: FilePart[] = []) =>
    postFiles(
      '/user/v3/updateActivityAndClub',
      { activity_id: id, ...f, old_attachment_id: list(keep) },
      files.map((file) => ({ field: 'new_attachments', file })),
    ),
  deleteActivity: (id: number) => postForm('/user/v3/deleteActivityAndClub', { activity_id: id }),

  // ── Documents (v3) ──
  uploadDocument: (file: FilePart) =>
    postFiles('/user/v3/uploadDocument', {}, [{ field: 'file', file }]),
  deleteDocument: (id: number) => postForm('/user/v3/deleteDocument', { document_id: id }),

  // ── Résumé Manager (v3) ──
  // generateResume always creates a record with status "draft" (and builds the PDF).
  // "saved" is set separately via updateResumeStatus (no saveDraftResume anymore).
  generateResume: (f: ResumeInput) => postForm('/user/v3/generateResume', f),
  updateResume: (id: number, f: ResumeInput) =>
    postForm('/user/v3/updateResume', { resume_id: id, ...f }),
  // status: 'draft' | 'saved' — no PDF regeneration. resume_id=0 targets the latest.
  updateResumeStatus: (id: number, status: 'draft' | 'saved') =>
    postForm('/user/v3/updateResumeStatus', { resume_id: id, status }),
  deleteResume: (id: number) => postForm('/user/v3/deleteResume', { resume_id: id }),
};

// ── Write input shapes (granular API fields) ──
export interface EducationInput {
  institute: string;
  degree: string;
  field: string;
  grade: string;
  from_date: string;
  // is_present=1 → ongoing, `to` omitted; is_present=0 → `to` required.
  to?: string;
  is_present: 0 | 1;
  description: string;
}
export interface ExperienceInput {
  title: string;
  experience_type: string;
  company?: string;
  location: string;
  description: string;
  from_date: string;
  to: string; // "" when is_current=1
  is_current: 0 | 1;
}
export interface ProjectInput {
  title: string;
  description: string;
  tech_stack: string;
  link: string;
  from_date: string;
  to: string;
  company: string;
  location: string;
  team: string; // literal list e.g. [2,3]
}
export interface LanguageInput {
  language_id: number | string;
  read: number;
  write: number;
  speaking: number;
  listening: number;
}
export interface AchievementInput {
  type: string;
  title: string;
  year: string;
  organization_name?: string;
  level?: string;
  optional_type?: string;
  description?: string;
}
export interface CertificationInput {
  title: string;
  issuing_organization: string;
  issue_date: string;
  score: string;
  description: string;
}
export interface ActivityInput {
  title: string;
  role: string;
  organization: string;
  from_date: string;
  to: string;
  is_current: 0 | 1;
  description: string;
}
export interface ResumeInput {
  template_id: number | string;
  title?: string;
  selection: string; // JSON string
}
