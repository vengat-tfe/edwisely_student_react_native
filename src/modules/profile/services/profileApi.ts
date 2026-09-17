// Student Profile endpoints (host studenthackathon.edwisely.com/user/*, Bearer auto,
// in-body error → global popup). Spec: PROFILE_API_HANDOFF.md.
//
// READS: getProfile composes /user/v3/getProfile + every list endpoint + stats +
// academic snapshot in parallel (Promise.allSettled → a failing section falls back to
// the fake base, never breaks the whole load), mapping all of it onto StudentProfile.
// WRITES: saveProfile → POST /user/v3/updateProfile (multipart) for the editable
// Basic-tab scalar fields. Per-section add/edit/delete (education/experience/…),
// profile-pic, OTP and résumé generation need the per-section edit UI and land next.
import { api } from '@core/api';

import { EMPTY_PROFILE } from '../data/profile';
import type {
  Activity,
  ApiAcademicSnapshotV2,
  ApiAchievement,
  ApiActivity,
  ApiCertification,
  ApiDocument,
  ApiEducation,
  ApiExperience,
  ApiLanguage,
  ApiListEnvelope,
  ApiProject,
  ApiResumeTemplate,
  ApiSkill,
  ApiStats,
  ApiStudentResume,
  Award,
  Certification,
  DocumentRow,
  Education,
  Experience,
  GetProfileResponse,
  Guardian,
  Language,
  Project,
  SemesterRow,
  SkillGroup,
  StudentProfile,
} from '../types';

// Blank/dash base — anything the API doesn't return shows "—"/empty (no sample data).
const BASE: StudentProfile = EMPTY_PROFILE;
const pick = <T>(apiVal: T | null | undefined, fallback: T): T =>
  apiVal != null && apiVal !== '' ? apiVal : fallback;
// Some backend strings come wrapped in literal quotes (e.g. "\"hyderabad\"") — strip them.
const clean = (v?: string | null): string | undefined =>
  typeof v === 'string' ? v.replace(/^"+|"+$/g, '').trim() : undefined;
const initialsOf = (name?: string): string =>
  (name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();
const settledValue = <T>(r: PromiseSettledResult<T>): T | undefined =>
  r.status === 'fulfilled' ? r.value : undefined;
// hosteller_status comes back as 1/0 or "Hosteller"/"Day Scholar" depending on endpoint.
const isHosteller = (v: unknown): boolean =>
  v === 1 || v === '1' || String(v ?? '').toLowerCase() === 'hosteller';
const fileUrl = (files?: { file_url: string }[]): string | null => files?.[0]?.file_url ?? null;
const fileIds = (files?: { id: number }[]): number[] => (files ?? []).map((f) => f.id);
const span = (from?: string, to?: string, current?: boolean): string =>
  `${from ?? ''}${from || to || current ? ' – ' : ''}${current ? 'Present' : (to ?? '')}`.trim();

// ── multipart/form-data (the documented contract for all writes) ──
const BOUNDARY = '----EdwiselyProfileBoundary7MA4YWxkTrZu0gW';
const FORM_HEADERS = { 'Content-Type': `multipart/form-data; boundary=${BOUNDARY}` };
// This backend's multipart parser is line-based, so a raw newline inside a value
// corrupts the body (a "summary" with a line break got split into a phantom field →
// 500 "Failure"). Collapse CR/LF in every value to a space before encoding.
const oneLine = (v: string): string => v.replace(/\r\n|\r|\n/g, ' ');
const form = (fields: Record<string, string | undefined>): string =>
  `${Object.entries(fields)
    .filter(([, v]) => v != null)
    .map(
      ([k, v]) =>
        `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${oneLine(String(v))}\r\n`,
    )
    .join('')}--${BOUNDARY}--\r\n`;

// ── mappers: API list item → UI type ──
const mapEducation = (e: ApiEducation): Education => {
  const current = !e.to_year && !!e.from_year;
  return {
    id: e.id,
    institution: e.institute,
    detail: e.degree,
    // grade only (the backend `field` is NOT shown — carried through `field` below so an
    // update doesn't wipe it). Previously this joined field · grade → the "12 · 12" bug.
    meta: e.grade ?? '',
    field: e.field ?? '',
    period: span(e.from_year, e.to_year, current),
    current,
    file: fileUrl(e.files),
    fileIds: fileIds(e.files),
    description: e.description ?? '',
  };
};
const mapExperience = (e: ApiExperience): Experience => ({
  id: e.id,
  role: e.title,
  org: e.company ?? '',
  location: e.location ?? '',
  from: e.from_year ?? '',
  to: e.is_current ? 'Present' : (e.to_year ?? ''),
  // description is one text field; split lines back into bullets/highlights. The lone
  // '—' placeholder (sent when there are no highlights) maps to no bullets. (BG_024)
  bullets: e.description ? e.description.split('\n').filter((b) => b && b !== '—') : [],
  file: fileUrl(e.files),
  fileIds: fileIds(e.files),
  type: e.type,
});
const mapProject = (p: ApiProject): Project => ({
  id: p.id,
  name: p.title,
  tech: p.tech_stack ?? '',
  link: p.link ?? '',
  bullets: p.description ? p.description.split('\n').filter((b) => b && b !== '—') : [],
  file: fileUrl(p.files),
  fileIds: fileIds(p.files),
});
// Language proficiency is 4 sub-scores (0–5) in the API but a single coarse level in
// the UI. These two must round-trip: LANG_SCORE (level→score) is the inverse of this.
const langLevel = (l: ApiLanguage): string => {
  const avg = ((l.read ?? 0) + (l.write ?? 0) + (l.listening ?? 0) + (l.speaking ?? 0)) / 4;
  return avg >= 4.5 ? 'Native' : avg >= 3.5 ? 'Fluent' : avg >= 2.5 ? 'Conversational' : 'Basic';
};
const mapSkills = (skills: ApiSkill[]): SkillGroup[] => {
  const byCat = new Map<string, { id?: number; name: string; level: string }[]>();
  for (const s of skills) {
    const cat = s.category || 'Skills';
    const arr = byCat.get(cat) ?? [];
    arr.push({ id: s.id, name: s.name, level: s.level || 'Intermediate' });
    byCat.set(cat, arr);
  }
  return [...byCat.entries()].map(([category, items]) => ({ category, items }));
};
const mapCertification = (c: ApiCertification): Certification => ({
  id: c.id,
  name: c.title,
  issuer: c.issuing_organization ?? '',
  when: c.issue_date ?? '',
  score: c.score ?? '',
  file: fileUrl(c.files),
  fileIds: fileIds(c.files),
});
const mapAward = (a: ApiAchievement): Award => ({
  id: a.id,
  title: a.title,
  org: a.organization_name ?? '',
  level: a.level ?? '',
  year: a.year ?? '',
  desc: a.description ?? '',
  file: fileUrl(a.files),
  category: a.type,
  fileIds: fileIds(a.files),
});
const mapActivity = (a: ApiActivity): Activity => ({
  id: a.id,
  name: a.title,
  role: a.role ?? '',
  org: a.organization ?? '',
  from: a.from_date ?? '',
  to: a.is_current ? 'Present' : (a.to_date ?? ''),
  current: Boolean(a.is_current),
  desc: a.description ?? '',
  file: fileUrl(a.files),
  fileIds: fileIds(a.files),
});
const mapDocument = (d: ApiDocument): DocumentRow => {
  const base = d.file_url.split('/').pop()?.split('?')[0] ?? `Document ${d.id}`;
  const ext = base.includes('.') ? base.split('.').pop()!.toUpperCase() : 'FILE';
  return {
    id: d.id,
    name: base,
    kind: ext === 'PDF' ? 'PDF' : 'Image',
    verified: d.status === 'verified',
    file: d.file_url,
  };
};

const mapGuardians = (res: GetProfileResponse): Guardian[] => {
  const adm = res.student_profile?.admission_details ?? {};
  const s = (v?: string | null): string => (v ?? '').toString();
  // Always return the three slots (Father / Mother / Guardian) even when empty, so they
  // stay visible AND editable on mobile — matching web, which shows the empty slots (as
  // "—") rather than hiding them. (Previously an empty-name filter dropped blank slots,
  // so an account with no guardian data had nothing to edit.)
  return [
    {
      rel: 'Father',
      name: s(adm.father_name),
      email: s(adm.father_email),
      occupation: s(adm.father_occupation),
      designation: s(adm.father_designation_office_name),
      income: s(adm.father_yearly_income),
      phone: s(adm.father_mobile),
    },
    {
      rel: 'Mother',
      name: s(adm.mother_name),
      email: s(adm.mother_email),
      occupation: s(adm.mother_occupation),
      designation: s(adm.mother_designation_office_name),
      income: s(adm.mother_yearly_income),
      phone: s(adm.mother_mobile),
    },
    {
      rel: 'Guardian',
      name: s(adm.guardian_name),
      email: s(adm.guardian_email),
      occupation: s(adm.guardian_occupation),
      designation: s(adm.guardian_designation_office_name),
      income: s(adm.guardian_yearly_income),
      phone: s(adm.guardian_mobile),
    },
  ].map((g, i) => ({ ...g, primary: i === 0 }));
};

const listData = <T>(r?: ApiListEnvelope<T[]>): T[] | undefined =>
  Array.isArray(r?.data) ? r.data : undefined;

export const profileApi = {
  // REAL — composes the whole profile from getProfile + all list/stats endpoints.
  getProfile: async (): Promise<StudentProfile> => {
    const [profileR, eduR, expR, projR, skillR, langR, certR, achR, actR, docR, statsR, snap2R] =
      await Promise.allSettled([
        api.get<GetProfileResponse>('/user/v3/getProfile'),
        api.post<ApiListEnvelope<ApiEducation[]>>('/user/v3/listAddedEducation'),
        api.post<ApiListEnvelope<ApiExperience[]>>('/user/v3/listAddedExperience'),
        api.post<ApiListEnvelope<ApiProject[]>>('/user/v5/listProject'),
        api.post<ApiListEnvelope<ApiSkill[]>>('/user/v2/listAddedSkills'),
        api.post<ApiListEnvelope<ApiLanguage[]>>('/user/v2/listAddedLanguages'),
        api.post<ApiListEnvelope<ApiCertification[]>>('/user/v3/listCertifications'),
        api.post<ApiListEnvelope<ApiAchievement[]>>('/user/v3/listAchievements'),
        api.post<ApiListEnvelope<ApiActivity[]>>('/user/v3/listActivitiesAndClubs'),
        api.get<ApiListEnvelope<ApiDocument[]>>('/user/v3/listDocuments'),
        api.get<{ data?: ApiStats }>('/user/v3/getStudentStats'),
        // Real academic data (rank/attendance/current_semester not yet provided here).
        api.get<{ data?: ApiAcademicSnapshotV2 }>('/user/v3/academicSnapshot'),
      ]);

    const profile = settledValue(profileR);
    const sp = profile?.student_profile;
    const adm = sp?.admission_details ?? {};
    const add = sp?.additional_details ?? {};

    // The dedicated list endpoints are the SOURCE OF TRUTH — they reflect add/update/
    // delete immediately. getProfile's embedded arrays are a STALE snapshot (they keep
    // showing deleted rows), so use them only as a fallback when a list call fails.
    const nz = <T>(arr: T[] | undefined): T[] | undefined => (arr && arr.length ? arr : undefined);
    const edu = listData(settledValue(eduR)) ?? nz(sp?.education);
    const exp = listData(settledValue(expR)) ?? nz(sp?.experience);
    const proj = listData(settledValue(projR)) ?? nz(sp?.project);
    const skills = listData(settledValue(skillR)) ?? nz(sp?.skills);
    const langs = listData(settledValue(langR)) ?? nz(sp?.languages);
    // certificate: embedded is experience-shaped (differs from listCertifications),
    // so use the documented list endpoint for the proper {issuing_organization, score} shape.
    const certs = listData(settledValue(certR));
    const awards = listData(settledValue(achR));
    const acts = listData(settledValue(actR));
    const docs = listData(settledValue(docR));
    const stats = settledValue(statsR)?.data;
    // academicSnapshot is the real source. rank / attendance / current_semester are not
    // provided by it yet, so those stay empty until the backend adds them.
    const snap = settledValue(snap2R)?.data;
    const semesters: SemesterRow[] = (snap?.semester_wise_sgpa ?? []).map((s) => ({
      sem: `Sem ${s.semester_id}`,
      sgpa: s.sgpa,
      credits: 0,
      current: false,
    }));
    const guardians = mapGuardians(profile ?? { status: 0, message: '' });

    return {
      ...BASE,
      identity: {
        ...BASE.identity,
        name: pick(sp?.name, BASE.identity.name),
        avatar: initialsOf(sp?.name),
        photo: pick(sp?.profile_pic, BASE.identity.photo ?? null),
        roll: pick(sp?.roll_number, BASE.identity.roll),
        regNo: pick(adm.registration_number, BASE.identity.regNo),
        program: pick(sp?.course_title, BASE.identity.program),
        branch: pick(
          sp?.department_details?.full_name ?? sp?.department_details?.name,
          BASE.identity.branch,
        ),
        school: pick(
          sp?.college?.college_full_name ?? sp?.college?.college_short_name,
          BASE.identity.school,
        ),
        // additional_details.section is the source web reads — the top-level field can
        // lag behind it (e.g. "Edwisely-SectionA" vs the current "Edwisely-S").
        section: pick(add.section, pick(sp?.section, BASE.identity.section)),
        batch: pick(sp?.batch, BASE.identity.batch),
        mode: pick(sp?.mode, BASE.identity.mode), // hidden in UI until backend provides it
        status:
          sp?.active_status != null
            ? sp.active_status === 1
              ? 'Active'
              : 'Inactive'
            : BASE.identity.status,
        // semester comes from getProfile (semester_id / current_semester), not the snapshot.
        semester: sp?.semester_id ?? (Number(add.current_semester) || BASE.identity.semester),
        academicYear: add.academic_year != null ? String(add.academic_year) : undefined,
        currentSemester: pick(add.current_semester, undefined),
        branchCode: pick(add.branch, undefined),
      },
      personal: {
        ...BASE.personal,
        dob: pick(adm.dob, BASE.personal.dob),
        gender: pick(sp?.gender, BASE.personal.gender),
        bloodGroup: pick(adm.blood_group, BASE.personal.bloodGroup),
        nationality: pick(adm.citizenship, BASE.personal.nationality),
        motherTongue: pick(adm.mother_tongue, BASE.personal.motherTongue),
        hobbies: pick(add.hobbies_and_interests, BASE.personal.hobbies),
        careerObjective: pick(add.career_objective, undefined),
        videoResume: pick(sp?.video_resume?.resume_video, BASE.personal.videoResume),
        languages:
          langs && langs.length
            ? langs.map(
                (l): Language => ({
                  id: l.id,
                  masterId: l.master_id,
                  name: l.name,
                  level: langLevel(l),
                }),
              )
            : BASE.personal.languages,
      },
      contact: {
        ...BASE.contact,
        collegeEmail: pick(sp?.email, BASE.contact.collegeEmail),
        personalEmail: pick(add.personal_email, BASE.contact.personalEmail),
        personalEmailVerified:
          add.personal_email_is_verified != null
            ? Boolean(add.personal_email_is_verified)
            : BASE.contact.personalEmailVerified,
        phone: pick(sp?.mobile_number, BASE.contact.phone),
        phoneVerified:
          sp?.mobile_verified != null ? Boolean(sp.mobile_verified) : BASE.contact.phoneVerified,
        altPhone: pick(add.alternate_mobile, BASE.contact.altPhone),
        altPhoneVerified:
          add.alternate_mobile_is_verified != null
            ? Boolean(add.alternate_mobile_is_verified)
            : BASE.contact.altPhoneVerified,
        current: pick(clean(adm.present_address), BASE.contact.current),
        permanent: pick(clean(adm.permanent_address), BASE.contact.permanent),
      },
      guardians: guardians.length ? guardians : BASE.guardians,
      emergency: {
        name: pick(add.emergency_contact_name, BASE.emergency.name),
        phone: pick(add.emergency_contact_number, BASE.emergency.phone),
      },
      summary: pick(sp?.summary, BASE.summary),
      links: {
        github: pick(add.github_url, BASE.links.github),
        linkedin: pick(add.linkedin_url, BASE.links.linkedin),
        portfolio: pick(add.additional_professional_links, BASE.links.portfolio),
      },
      hostel: {
        ...BASE.hostel,
        resident: isHosteller(adm.hosteller_status),
        // Map backend int/string → the UI's 'Hosteller'/'Day Scholar' label.
        status:
          adm.hosteller_status == null || adm.hosteller_status === ''
            ? undefined
            : isHosteller(adm.hosteller_status)
              ? 'Hosteller'
              : 'Day Scholar',
        boardingPlace: pick(adm.boarding_place, undefined),
      },
      education: edu ? edu.map(mapEducation) : BASE.education,
      experience: exp ? exp.map(mapExperience) : BASE.experience,
      projects: proj ? proj.map(mapProject) : BASE.projects,
      skillGroups: skills ? mapSkills(skills) : BASE.skillGroups,
      documents: docs ? docs.map(mapDocument) : BASE.documents,
      achievements: {
        ...BASE.achievements,
        level: stats?.level ?? BASE.achievements.level,
        xp: stats?.current_xp ?? BASE.achievements.xp,
        xpNext: stats?.next_level_xp ?? BASE.achievements.xpNext,
        streak: stats?.day_streak ?? BASE.achievements.streak,
        badges: stats?.badges ?? BASE.achievements.badges,
        certifications: certs ? certs.map(mapCertification) : BASE.achievements.certifications,
        activities: acts ? acts.map(mapActivity) : BASE.achievements.activities,
        awards: awards ? awards.map(mapAward) : BASE.achievements.awards,
      },
      academics: {
        ...BASE.academics,
        // All from academicSnapshot. rank/classSize have no source yet → stay at base (0).
        cgpa: snap?.cgpa ?? BASE.academics.cgpa,
        creditsEarned: snap?.total_credits_earned ?? BASE.academics.creditsEarned,
        creditsRequired: snap?.total_credits ?? BASE.academics.creditsRequired,
        backlogs: snap?.backlog_count ?? BASE.academics.backlogs,
        classRank: BASE.academics.classRank,
        classSize: BASE.academics.classSize,
        points: sp?.total_points ?? BASE.academics.points ?? null, // shown in the header
        semesters: semesters.length ? semesters : BASE.academics.semesters,
      },
      // attendance_percentage comes from getProfile. Keep null distinct from 0 so the
      // UI can show "0%" for a real zero but "—" when the value is genuinely absent.
      attendance: { overall: sp?.attendance_percentage ?? null },
    };
  },

  // REAL — POST /user/v3/updateProfile (multipart). Sends the editable Basic-tab
  // scalar fields. Returns the input (the UI already holds the saved state).
  saveProfile: async (input: StudentProfile): Promise<StudentProfile> => {
    const g = (rel: string): Guardian | undefined =>
      input.guardians.find((x) => x.rel.toLowerCase() === rel);
    const mother = g('mother');
    const father = g('father');
    const guardian = g('guardian');
    // Phone columns are varchar(10) on the backend — send plain digits (last 10), never
    // the display-formatted "+91 98765 43210" which gets truncated to 10 chars and corrupts.
    const phone10 = (v?: string): string | undefined => {
      if (v == null) return undefined;
      const d = v.replace(/\D/g, '');
      return d.length > 10 ? d.slice(-10) : d;
    };
    const body = form({
      name: input.identity.name,
      gender: input.personal.gender,
      summary: input.summary,
      dob: input.personal.dob,
      blood_group: input.personal.bloodGroup,
      mother_tongue: input.personal.motherTongue,
      citizenship: input.personal.nationality,
      present_address: input.contact.current,
      permanent_address: input.contact.permanent,
      mother_name: mother?.name,
      mother_email: mother?.email,
      mother_mobile: phone10(mother?.phone),
      mother_occupation: mother?.occupation,
      mother_designation_office_name: mother?.designation,
      mother_yearly_income: mother?.income,
      father_name: father?.name,
      father_email: father?.email,
      father_mobile: phone10(father?.phone),
      father_occupation: father?.occupation,
      father_designation_office_name: father?.designation,
      father_yearly_income: father?.income,
      guardian_name: guardian?.name,
      guardian_email: guardian?.email,
      guardian_mobile: phone10(guardian?.phone),
      guardian_occupation: guardian?.occupation,
      guardian_designation_office_name: guardian?.designation,
      guardian_yearly_income: guardian?.income,
      section: input.identity.section,
      academic_year: input.identity.academicYear,
      current_semester: input.identity.currentSemester,
      branch: input.identity.branchCode,
      // Backend stores an int flag (1 = hosteller, 0 = day scholar).
      hosteller_status: input.hostel.status
        ? input.hostel.status === 'Hosteller'
          ? '1'
          : '0'
        : undefined,
      boarding_place: input.hostel.boardingPlace,
      linkedin_url: input.links.linkedin,
      github_url: input.links.github,
      additional_professional_links: input.links.portfolio,
      career_objective: input.personal.careerObjective,
      hobbies_and_interests: input.personal.hobbies,
      personal_email: input.contact.personalEmail,
      alternate_mobile: phone10(input.contact.altPhone),
      emergency_contact_name: input.emergency.name,
      emergency_contact_number: phone10(input.emergency.phone),
    });
    await api.post('/user/v3/updateProfile', body, { headers: FORM_HEADERS });
    return input;
  },

  // Master language list for the picker (id + name). Used by the Languages writer to
  // resolve a chosen language name → language_id.
  listAllLanguages: async (): Promise<{ id: number; name: string }[]> => {
    const r = await api.post<ApiListEnvelope<{ id: number; name: string }[]>>(
      '/user/v2/listAllLanguages',
    );
    return Array.isArray(r?.data) ? r.data : [];
  },
  // Master skill list (id + name). A typed skill matching one of these is added
  // instantly by skill_id; anything else becomes a custom skill (admin moderation).
  // Master skill list — each entry carries its `category` (e.g. "Tools & Technologies").
  listAllSkills: async (): Promise<{ id: number; name: string; category?: string }[]> => {
    const r =
      await api.post<ApiListEnvelope<{ id: number; name: string; category?: string }[]>>(
        '/user/v2/listAllSkills',
      );
    return Array.isArray(r?.data) ? r.data : [];
  },

  // ── Résumé Manager reads ──
  listResumeTemplates: async (): Promise<ApiResumeTemplate[]> => {
    const r = await api.get<ApiListEnvelope<ApiResumeTemplate[]>>('/user/v3/listResumeTemplates');
    return Array.isArray(r?.data) ? r.data : [];
  },
  listStudentResumes: async (): Promise<ApiStudentResume[]> => {
    const r = await api.get<ApiListEnvelope<ApiStudentResume[]>>('/user/v3/listStudentResumes');
    return Array.isArray(r?.data) ? r.data : [];
  },
};
