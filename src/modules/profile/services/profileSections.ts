// Per-section save: diff the edited profile against the originally-loaded one and
// fire the add / update / delete endpoints for each list section. These hit their
// OWN endpoints (addEducation, addExperience, …) — NOT the broken updateProfile —
// so they persist independently. Each tab saves only its own sections.
//
// Limitations (flagged to the user, not silently dropped):
//  - New file attachments picked during an edit are NOT uploaded here (text only);
//    existing attachments are preserved via `old_attachment_id`.
//  - Skills: a NEW skill is added as a custom skill (no category sent); an existing
//    skill only updates its level; rename of an existing skill isn't supported.
//  - Languages: the single UI level maps to 4 uniform sub-scores (LANG_SCORE); a
//    language must be chosen from the master list (listAllLanguages) so its
//    language_id can be resolved — a free-text entry can't be added.
import { showToast } from '@core/utils';

import { profileApi } from './profileApi';
import {
  profileWriteApi,
  type AchievementInput,
  type ActivityInput,
  type CertificationInput,
  type EducationInput,
  type ExperienceInput,
  type ProjectInput,
} from './profileWriteApi';
import type {
  Activity,
  Award,
  Certification,
  Education,
  Experience,
  Language,
  PickedFile,
  Project,
  SkillGroup,
  SkillItem,
} from '../types';

// A freshly-picked attachment, if any, as the upload list for add/update endpoints.
const filesOf = (item: { newFile?: PickedFile }): PickedFile[] =>
  item.newFile ? [item.newFile] : [];

// ── generic diff by backend id ──
interface WithId {
  id?: number;
}
interface Diff<T> {
  added: T[];
  updated: T[];
  removed: number[];
}
const diffById = <T extends WithId>(orig: T[], next: T[]): Diff<T> => {
  const origById = new Map<number, T>();
  orig.forEach((o) => {
    if (o.id != null) origById.set(o.id, o);
  });
  const nextIds = new Set<number>();
  next.forEach((n) => {
    if (n.id != null) nextIds.add(n.id);
  });
  const added = next.filter((n) => n.id == null);
  const updated = next.filter(
    (n) =>
      n.id != null &&
      origById.has(n.id) &&
      JSON.stringify(origById.get(n.id)) !== JSON.stringify(n),
  );
  const removed = [...origById.keys()].filter((id) => !nextIds.has(id));
  return { added, updated, removed };
};

// Run every write for a section concurrently; the first rejection bubbles up (and
// the global error popup shows it). Empty diff → no calls.
const runAll = (calls: Promise<unknown>[]): Promise<unknown> =>
  calls.length ? Promise.all(calls) : Promise.resolve();

// The backend rejects empty required fields ("<field> is missing"). `ne` returns the
// first non-empty value, falling back to '—' so a required field is never blank. Forms
// that lack an input for a required field (education description, project dates, …) rely
// on this; user-facing fields are also guarded by validation in the screen.
const ne = (...vals: (string | undefined)[]): string =>
  vals.map((v) => (v ?? '').trim()).find(Boolean) || '—';

// ── field mappers: UI item → API input ──
const eduInput = (e: Education): EducationInput => {
  // save() folds from/to back into `period` and drops them, so parse period here.
  let from = e.from ?? '';
  let to = e.to ?? '';
  if (!from && !to && e.period) {
    const [f, t] = e.period.split(' – ').map((s) => s.trim());
    from = f || '';
    to = t || '';
  }
  const ongoing = to === 'Present' || !!e.current;
  return {
    institute: ne(e.institution),
    degree: ne(e.detail),
    // `field` is a hidden passthrough (not in the UI) — preserve the existing value so
    // the update doesn't blank this required column; fall back to degree if absent.
    field: ne(e.field, e.detail),
    grade: ne(e.meta),
    from_date: ne(from),
    // is_present=1 → ongoing (omit `to`); is_present=0 → `to` required.
    is_present: ongoing ? 1 : 0,
    to: ongoing ? undefined : ne(to),
    description: ne(e.description, e.detail, e.institution),
  };
};
const expInput = (e: Experience): ExperienceInput => {
  const ongoing = e.to === 'Present';
  return {
    title: ne(e.role),
    experience_type: e.type || 'Internship',
    company: ne(e.org),
    location: ne(e.location),
    // Highlights only — never fall back to the role/title (that auto-filled the
    // Highlights with the name); '—' keeps the required column non-empty. (BG_024)
    description: ne(e.bullets.filter(Boolean).join('\n')),
    from_date: ne(e.from),
    to: ongoing ? '' : ne(e.to), // empty only when is_current=1
    is_current: ongoing ? 1 : 0,
  };
};
const projInput = (p: Project): ProjectInput => ({
  title: ne(p.name),
  // Highlights only — never fall back to the project name. (BG_024)
  description: ne(p.bullets.filter(Boolean).join('\n')),
  tech_stack: (p.tech ?? '').trim(),
  link: (p.link ?? '').trim(),
  // The project form has no date inputs; company / location are unused legacy fields.
  from_date: ne(undefined),
  to: ne(undefined),
  company: '',
  location: '',
  team: '[]',
});
const awardInput = (a: Award): AchievementInput => ({
  type: a.category || 'Other',
  title: ne(a.title),
  year: ne(a.year),
  organization_name: ne(a.org),
  level: a.level || '',
  description: ne(a.desc, a.title),
});
const certInput = (c: Certification): CertificationInput => ({
  title: ne(c.name),
  issuing_organization: ne(c.issuer),
  issue_date: ne(c.when),
  score: ne(c.score),
  description: ne(c.score, c.name),
});
const actInput = (a: Activity): ActivityInput => {
  const ongoing = a.to === 'Present' || !!a.current;
  return {
    title: ne(a.name),
    role: ne(a.role),
    organization: ne(a.org),
    from_date: ne(a.from),
    to: ongoing ? '' : ne(a.to),
    is_current: ongoing ? 1 : 0,
    description: ne(a.desc, a.name),
  };
};

// ── per-section savers ──
export const saveEducation = (orig: Education[], next: Education[]): Promise<unknown> => {
  const { added, updated, removed } = diffById(orig, next);
  return runAll([
    ...added.map((e) => profileWriteApi.addEducation(eduInput(e), filesOf(e))),
    ...updated.map((e) =>
      profileWriteApi.updateEducation(e.id!, eduInput(e), e.fileIds ?? [], filesOf(e)),
    ),
    ...removed.map((id) => profileWriteApi.deleteEducation(id)),
  ]);
};
export const saveExperience = (orig: Experience[], next: Experience[]): Promise<unknown> => {
  const { added, updated, removed } = diffById(orig, next);
  return runAll([
    ...added.map((e) => profileWriteApi.addExperience(expInput(e), filesOf(e))),
    ...updated.map((e) =>
      profileWriteApi.updateExperience(e.id!, expInput(e), e.fileIds ?? [], filesOf(e)),
    ),
    ...removed.map((id) => profileWriteApi.deleteExperience(id)),
  ]);
};
export const saveProjects = (orig: Project[], next: Project[]): Promise<unknown> => {
  const { added, updated, removed } = diffById(orig, next);
  return runAll([
    ...added.map((p) => profileWriteApi.addProject(projInput(p), filesOf(p))),
    ...updated.map((p) =>
      profileWriteApi.updateProject(p.id!, projInput(p), p.fileIds ?? [], filesOf(p)),
    ),
    ...removed.map((id) => profileWriteApi.deleteProject(id)),
  ]);
};
export const saveAwards = (orig: Award[], next: Award[]): Promise<unknown> => {
  const { added, updated, removed } = diffById(orig, next);
  return runAll([
    ...added.map((a) => profileWriteApi.addAchievement(awardInput(a), filesOf(a))),
    ...updated.map((a) =>
      profileWriteApi.updateAchievement(a.id!, awardInput(a), a.fileIds ?? [], filesOf(a)),
    ),
    ...removed.map((id) => profileWriteApi.deleteAchievement(id)),
  ]);
};
export const saveCertifications = (
  orig: Certification[],
  next: Certification[],
): Promise<unknown> => {
  const { added, updated, removed } = diffById(orig, next);
  return runAll([
    ...added.map((c) => profileWriteApi.addCertification(certInput(c), filesOf(c))),
    ...updated.map((c) =>
      profileWriteApi.updateCertification(c.id!, certInput(c), c.fileIds ?? [], filesOf(c)),
    ),
    ...removed.map((id) => profileWriteApi.deleteCertification(id)),
  ]);
};
export const saveActivities = (orig: Activity[], next: Activity[]): Promise<unknown> => {
  const { added, updated, removed } = diffById(orig, next);
  return runAll([
    ...added.map((a) => profileWriteApi.addActivity(actInput(a), filesOf(a))),
    ...updated.map((a) =>
      profileWriteApi.updateActivity(a.id!, actInput(a), a.fileIds ?? [], filesOf(a)),
    ),
    ...removed.map((id) => profileWriteApi.deleteActivity(id)),
  ]);
};

// Languages: the UI has a single coarse level; the API wants 4 sub-scores (0–5).
// LANG_SCORE is the inverse of langLevel() in profileApi so a value round-trips.
const LANG_SCORE: Record<string, number> = { Native: 5, Fluent: 4, Conversational: 3, Basic: 2 };
const langScores = (
  level: string,
): { read: number; write: number; speaking: number; listening: number } => {
  const n = LANG_SCORE[level] ?? 3;
  return { read: n, write: n, speaking: n, listening: n };
};
export const saveLanguages = async (orig: Language[], next: Language[]): Promise<unknown> => {
  const cleaned = next.filter((l) => (l.name || '').trim());
  const { added, updated, removed } = diffById(orig, cleaned);
  if (!added.length && !updated.length && !removed.length) return undefined;
  // Resolve a chosen language name → master language_id.
  const masters = await profileApi.listAllLanguages();
  const masterId = (name: string): number | undefined =>
    masters.find((m) => m.name.toLowerCase() === (name || '').toLowerCase())?.id;
  const origById = new Map(orig.filter((o) => o.id != null).map((o) => [o.id, o] as const));
  const calls: Promise<unknown>[] = [];
  const skipped: string[] = [];
  for (const l of added) {
    const mid = masterId(l.name) ?? l.masterId;
    if (mid == null) {
      skipped.push(l.name);
      continue;
    }
    calls.push(profileWriteApi.addStudentLanguage({ language_id: mid, ...langScores(l.level) }));
  }
  for (const l of updated) {
    const mid = masterId(l.name) ?? l.masterId;
    if (mid == null) continue;
    const prev = l.id != null ? origById.get(l.id) : undefined;
    // updateStudentLanguage is keyed by the master language_id, so it can only change
    // the proficiency. A CHANGED language (e.g. Tamil → Telugu) has no record under the
    // new id — so remove the old record and add the new language instead.
    const nameChanged = !!prev && (prev.name || '').toLowerCase() !== (l.name || '').toLowerCase();
    if (nameChanged && l.id != null) {
      calls.push(profileWriteApi.removeStudentLanguage(l.id));
      calls.push(profileWriteApi.addStudentLanguage({ language_id: mid, ...langScores(l.level) }));
    } else {
      calls.push(
        profileWriteApi.updateStudentLanguage({ language_id: mid, ...langScores(l.level) }),
      );
    }
  }
  removed.forEach((id) => calls.push(profileWriteApi.removeStudentLanguage(id)));
  // Persist everything resolvable first, then flag any free-text entry we couldn't add
  // (a master-list pick is required to resolve a language_id).
  await runAll(calls);
  if (skipped.length)
    throw new Error(`Pick these from the language list to add them: ${skipped.join(', ')}`);
  return undefined;
};

// Skills are grouped by category in the UI; flatten to a single id-keyed list, keeping each
// item's group category (needed so a NEW custom skill is filed under its category, not "Other").
type FlatSkill = SkillItem & { category: string };
const flatSkills = (groups: SkillGroup[]): FlatSkill[] =>
  groups.flatMap((g) => g.items.map((item) => ({ ...item, category: g.category })));
export const saveSkills = async (orig: SkillGroup[], next: SkillGroup[]): Promise<unknown> => {
  const origItems = flatSkills(orig);
  const nextItems = flatSkills(next).filter((s) => (s.name || '').trim());
  const { added, updated, removed } = diffById(origItems, nextItems);
  const calls: Promise<unknown>[] = [];
  if (added.length) {
    // A new skill that matches the master list is added instantly by skill_id;
    // anything else is a custom skill (added with its category) the backend queues for review.
    const masters = await profileApi.listAllSkills();
    const matchId = (name: string): number | undefined =>
      masters.find((m) => m.name.toLowerCase() === name.toLowerCase())?.id;
    const master = added
      .map((s) => ({ skill_id: matchId(s.name), level: s.level }))
      .filter((s): s is { skill_id: number; level: string } => s.skill_id != null);
    const custom = added.filter((s) => matchId(s.name) == null);
    if (master.length) calls.push(profileWriteApi.addStudentSkills(master));
    if (custom.length) {
      calls.push(
        profileWriteApi.addCustomSkill(
          custom.map((s) => ({ name: s.name, level: s.level, category: s.category || 'Other' })),
        ),
      );
      // Custom skills don't appear until an admin approves them — tell the user.
      showToast(
        `Submitted for review: ${custom.map((s) => s.name).join(', ')} — appears once approved`,
      );
    }
  }
  if (updated.length)
    calls.push(
      profileWriteApi.updateStudentSkills(updated.map((s) => ({ id: s.id!, level: s.level }))),
    );
  if (removed.length) calls.push(profileWriteApi.removeStudentSkills(removed));
  return runAll(calls);
};
