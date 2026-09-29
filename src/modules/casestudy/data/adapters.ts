// Maps the studentViewCaseStudies?assignment_id detail payload onto the existing
// CaseItem domain type so the screen renders unchanged. The screen is API-only:
// fields the API doesn't provide (difficulty, duration, bloom, the simulated
// facilitator/group script, the report) are left empty and hidden in the UI.
import type {
  RawAssignment,
  RawCaseStudy,
  RawChoiceCaseStudy,
  RawEvaluation,
  RawGroupDetails,
  RawMessage,
  RawStudentView,
} from '../services/caseStudyApi';
import type {
  BriefSection,
  CaseReport,
  CaseItem,
  CaseMember,
  CaseRole,
  ChatMsg,
  ContributionDim,
  RubricRow,
} from '../types';

// Contribution dimension names — ONE rule for both charts (individual "Your contribution" and group
// "Key contributions"): ALWAYS use the API's names, key_contributions.seriesData[].name
// (individual: members[me].evaluations.individual; group: group_evaluation). Only when the API
// sends none — no key_contributions, or series without names — use this static list, paired with
// the values by position. (Today the individual evaluation carries no key_contributions, only
// bare `dimension_scores`, so the individual chart shows these; the group chart shows the API's.)
const CONTRIBUTION_LABELS = [
  'Task Coverage',
  'Case Analysis',
  'Critical Thinking',
  'Concept Application',
];

const slug = (s?: string | null): string =>
  (s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const initials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

const meaningful = (s?: string | null): string =>
  s && s.trim() && !/unknown/i.test(s) ? s.trim() : '';

const sectionOf = (study: RawCaseStudy | null | undefined, keyword: string): RawContentMatch => {
  const sec = study?.content?.find((c) => c.section_title.toLowerCase().includes(keyword));
  // Drop blank / whitespace-only entries: the API sometimes returns an empty objective in the
  // 'discussion' list, which otherwise renders as a bare bullet (target icon, no text) plus dead
  // space in the Objectives card.
  const items = (sec?.content ?? []).filter((s) => typeof s === 'string' && s.trim() !== '');
  return { text: sec ? sec.content.join('\n\n') : '', items };
};
// The section whose title is EXACTLY `title` (case/whitespace-insensitive) — the backend sends fixed
// titles: 'Context', 'Problem Statement', 'Key Facts', 'Discussion Questions'. Blank items dropped.
const itemsTitled = (study: RawCaseStudy | null | undefined, title: string): string[] => {
  const want = title.trim().toLowerCase();
  const sec = study?.content?.find((c) => c.section_title.trim().toLowerCase() === want);
  return (sec?.content ?? [])
    .filter((it) => typeof it === 'string' && it.trim() !== '')
    .map((it) => it.trim());
};
interface RawContentMatch {
  text: string;
  items: string[];
}

// Case-study issues #4 / #5: the KEY FACTS section — what web shows as "Background —" in the Case
// brief. A case study is authored as four fields (faculty createCaseBankEntry / updateCaseBankEntry:
// `context`, `scenario`, `key_facts[]`, `discussion_questions[]`), which the student APIs return as
// titled `content` sections. Mobile read only three (context → "Background", problem statement →
// "The scenario", discussion → Objectives) and never the key facts — so its "Background" showed the
// narrative context while web's showed the facts and figures, reported as "the scenario on web and
// mobile is different".
//
// The student API's exact title for this section isn't documented (titles don't simply mirror the
// field names — `scenario` arrives as "Problem Statement"), so match it by keyword first, and
// otherwise take the one section that is none of the three known ones. Items are joined into a
// single paragraph, exactly as web renders them. '' when there's no such section.
// The Case brief's content sections, rendered one by one under their own headings exactly like
// web's Case brief (CONTEXT / PROBLEM STATEMENT / KEY FACTS …), in the API's section_order. The
// Discussion Questions section is left out here — the brief already lists it as OBJECTIVES. Blank
// items are dropped, and a section with nothing left is skipped.
const briefSectionsOf = (study: RawCaseStudy | null | undefined): BriefSection[] =>
  (study?.content ?? [])
    .slice()
    .sort((a, b) => (a.section_order ?? 0) - (b.section_order ?? 0))
    .filter((sec) => !/discussion/i.test(sec.section_title))
    .map((sec) => ({
      title: (sec.section_title ?? '').trim(),
      items: (sec.content ?? [])
        .filter((it) => typeof it === 'string' && it.trim() !== '')
        .map((it) => it.trim()),
    }))
    .filter((sec) => sec.title !== '' && sec.items.length > 0);

const KNOWN_SECTIONS = ['problem statement', 'context', 'discussion'];
const keyFactsOf = (study: RawCaseStudy | null | undefined): string => {
  const sections = study?.content ?? [];
  const sec =
    sections.find((c) => /key\s*facts?|facts?\b|background/i.test(c.section_title)) ??
    sections.find((c) => !KNOWN_SECTIONS.some((k) => c.section_title.toLowerCase().includes(k)));
  return (sec?.content ?? [])
    .filter((it) => typeof it === 'string' && it.trim() !== '')
    .map((it) => it.trim())
    .join(' ');
};

// assignment_status "completed" → read-only completed UI; else available/pickable.
const completedStatus = (s?: string): boolean => (s ?? '').toLowerCase().includes('completed');
const subjectOf = (a: RawAssignment): string => a.subject_name?.trim() || a.unit_name?.trim() || '';

// Shape A — a single ASSIGNED case (has student_role / members / case_study).
const adaptAssignedCase = (d: RawStudentView): CaseItem => {
  const study = d.case_study;
  const myRoleTitle = d.student_role?.role_title ?? ''; // null/'' in solo mode
  const myRoleId = slug(myRoleTitle);
  const roles: CaseRole[] = (d.members ?? []).map((m) => ({
    id: slug(m.role_title),
    name: m.role_title ?? '',
    persona: m.role_description ?? '',
    tasks: m.role_tasks ?? [],
  }));
  if (myRoleTitle && !roles.some((r) => r.id === myRoleId)) {
    roles.push({
      id: myRoleId,
      name: myRoleTitle,
      persona: d.student_role?.role_description ?? '',
      tasks: d.student_role?.role_tasks ?? [],
    });
  }
  const isGroup = d.assignment.group_size > 1;
  const groupMembers: CaseMember[] = isGroup
    ? (d.members ?? []).map((m) => ({
        name: m.name,
        roleId: slug(m.role_title),
        me: !!myRoleTitle && m.role_title === myRoleTitle,
        av: initials(m.name),
      }))
    : [];
  return {
    id: String(d.assignment.id),
    status: completedStatus(d.assignment_status) ? 'completed' : 'available',
    mode: isGroup ? 'group' : 'solo',
    title: meaningful(study?.title) || d.assignment.title || 'Case study',
    subject: subjectOf(d.assignment),
    difficulty: 0, // not provided by this shape
    durationMins: 0,
    bloom: '',
    tags: study?.topics_covered?.map((t) => t.name) ?? [],
    scenario: sectionOf(study, 'problem statement').text,
    context: sectionOf(study, 'context').text,
    background: keyFactsOf(study),
    briefSections: briefSectionsOf(study),
    keyFacts: itemsTitled(study, 'Key Facts'),
    objectives: sectionOf(study, 'discussion').items,
    myRole: myRoleId,
    roles,
    groupMembers,
    facilitator: [],
    groupScript: [],
    startAt: d.assignment.start_date ?? undefined,
    endAt: d.assignment.expiry_date ?? undefined,
    allocationMode: d.assignment.allocation_mode,
    selectionStartAt: d.assignment.selection_deadline_start ?? undefined,
    selectionEndAt: d.assignment.selection_deadline_end ?? undefined,
    facultyClosed: d.assignment.is_faculty_closed === true,
  };
};

// Shape B — one of several case studies the student CHOOSES from (no role/team yet).
const adaptChoiceCase = (cs: RawChoiceCaseStudy, a: RawAssignment, status: string): CaseItem => ({
  id: String(cs.id),
  status: completedStatus(status) ? 'completed' : 'available',
  mode: a.group_size > 1 ? 'group' : 'solo',
  title: cs.title?.trim() || 'Case study',
  subject: subjectOf(a),
  difficulty: cs.difficulty_level ?? 0,
  durationMins: 0,
  bloom: '',
  tags: cs.topics_covered?.map((t) => t.name) ?? [],
  scenario: sectionOf(cs, 'problem statement').text,
  context: sectionOf(cs, 'context').text,
  background: keyFactsOf(cs),
  briefSections: briefSectionsOf(cs),
  keyFacts: itemsTitled(cs, 'Key Facts'),
  objectives: sectionOf(cs, 'discussion').items,
  myRole: '',
  roles: [],
  groupMembers: [],
  facilitator: [],
  groupScript: [],
  startAt: a.start_date ?? undefined,
  endAt: a.expiry_date ?? undefined,
  allocationMode: a.allocation_mode,
  selectionStartAt: a.selection_deadline_start ?? undefined,
  selectionEndAt: a.selection_deadline_end ?? undefined,
  selected: cs.student_selection?.is_selected === 1,
  availableSlots: cs.selection_info?.available_slots,
  facultyClosed: a.is_faculty_closed === true,
});

/** studentViewCaseStudies → list of pickable cases (one for an assigned case,
 * many for a "student chooses" assignment). */
export const adaptStudentView = (d: RawStudentView): CaseItem[] =>
  Array.isArray(d.case_studies)
    ? d.case_studies.map((cs) => adaptChoiceCase(cs, d.assignment, d.assignment_status))
    : [adaptAssignedCase(d)];

/**
 * viewGroupDetails → a CaseItem the FLOW screens (chat / report / waiting) can render from.
 *
 * studentViewCaseStudies (the `cases` list) is really only needed for the picker. Once a
 * group exists, viewGroupDetails is the source of truth and carries everything the flow
 * screens read (title, mode, roles, team). Resolving the case from it means re-entry never
 * hangs on the `!c` loader guard when studentViewCaseStudies is empty / stale / errored.
 * Build a full CaseItem so `c.scenario` / `c.objectives` (the "View case brief" sheet) still
 * populate when the payload carries `case_study.content`; the brief/picker screens keep using
 * the studentViewCaseStudies case (they only run before a group exists).
 */
export const adaptCaseFromGroupDetails = (gd: RawGroupDetails): CaseItem | null => {
  if (!gd.group_id) return null;
  const study = gd.case_study ?? null;
  const isGroup = !gd.is_solo_mode;
  const me = (gd.members ?? []).find((m) => m.is_current_user) ?? null;
  const roles: CaseRole[] = (gd.members ?? []).map((m) => ({
    id: slug(m.role?.title),
    name: m.role?.title ?? '',
    persona: m.role?.description ?? '',
    tasks: m.role?.tasks ?? [],
  }));
  const groupMembers: CaseMember[] = isGroup
    ? (gd.members ?? []).map((m) => ({
        name: m.name,
        roleId: slug(m.role?.title),
        me: !!m.is_current_user,
        av: initials(m.name),
      }))
    : [];
  return {
    id: study?.id != null ? String(study.id) : String(gd.group_id),
    status: gd.is_case_study_completed ? 'completed' : 'available',
    mode: isGroup ? 'group' : 'solo',
    title: meaningful(study?.title) || 'Case study',
    subject: '',
    difficulty: 0,
    durationMins: 0,
    bloom: '',
    tags: study?.topics_covered?.map((t) => t.name) ?? [],
    scenario: sectionOf(study, 'problem statement').text,
    context: sectionOf(study, 'context').text,
    background: keyFactsOf(study),
    briefSections: briefSectionsOf(study),
    keyFacts: itemsTitled(study, 'Key Facts'),
    objectives: sectionOf(study, 'discussion').items,
    myRole: slug(me?.role?.title),
    roles,
    groupMembers,
    facilitator: [],
    groupScript: [],
    startAt: gd.time_info?.start_time ?? undefined,
    endAt: gd.time_info?.end_time ?? undefined,
  };
};

// ─────────────────────── live chat messages ───────────────────────
// viewGroupDetails messages are the source of truth for both chats. A student
// message authored by the logged-in user renders as 'student' (right-aligned);
// any other student is a 'member'.
export const adaptMessages = (
  messages: RawMessage[] | undefined,
  currentUserName: string,
): ChatMsg[] =>
  // `id` is carried through so the screen can recognise a socket REPLAY of a message the
  // transcript already contains (the server re-emits the last `response` on re-subscribe).
  (messages ?? []).map((m) => {
    const at = messageTime(m.created_at);
    if (m.speaker_type === 'ai') return { from: 'ai', text: m.content, id: m.id, at };
    const isMe = (m.speaker_name ?? '') === currentUserName;
    return isMe
      ? { from: 'student', text: m.content, id: m.id, at }
      : { from: 'member', who: m.speaker_name ?? 'Teammate', text: m.content, id: m.id, at };
  });

// "2026-09-17 10:53:12" → epoch ms. undefined when absent/unparseable, so a bad value just hides
// the timestamp.
//
// #22: message `created_at` is UTC, sent WITHOUT a zone designator — unlike the assignment times
// (start_time / end_time / selection deadlines), which really are local. Parsing it as local put
// every chat timestamp 5h30m behind in IST: a message web showed at 16:23 read 10:53 AM on mobile.
// Treat a zone-less value as UTC ('Z'); a value that already carries a zone is left as-is.
const messageTime = (s?: string | null): number | undefined => {
  if (!s) return undefined;
  const iso = s.trim().replace(' ', 'T');
  const hasZone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(iso);
  const ms = new Date(hasZone ? iso : `${iso}Z`).getTime();
  return Number.isFinite(ms) ? ms : undefined;
};

// ─────────────────────── evaluation → report ───────────────────────
const prettify = (s: string): string =>
  s.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());

// Titles vary between payloads ("Overall Score" vs "overall_score") — match loosely.
const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[\s_]+/g, ' ')
    .trim();

// Drop placeholder "None" entries so empty tiles can be hidden entirely.
const isNone = (s: string): boolean => s.trim().toLowerCase() === 'none';
const clean = (items: string[]): string[] => items.filter((it) => !isNone(it));

const perf = (ev: RawEvaluation, title: string): string[] =>
  clean(ev.performance_summary?.find((p) => norm(p.title) === norm(title))?.content ?? []);

const perfNum = (ev: RawEvaluation, title: string): number => {
  const raw = perf(ev, title)[0];
  const n = raw ? Math.round(parseFloat(raw)) : 0;
  return Number.isFinite(n) ? n : 0;
};

const mapStatus = (s: string): RubricRow['status'] =>
  s === 'Exceeded' ? 'Exceeded' : s === 'Below' || s === 'Not met' ? 'Not met' : 'Met';

const mapRubric = (ev: RawEvaluation): RubricRow[] =>
  (ev.criteria_breakdown ?? []).map((c) => ({
    criterion: prettify(c.name),
    level: Math.min(3, Math.max(1, c.level || 1)),
    status: mapStatus(c.status),
  }));

// key_contributions is member-major: `categories` are the MEMBER names (chart x-axis) and each
// `seriesData` entry is one metric (Participation Frequency / Content Quality / …). So a member's
// contribution row = that member's value across every series → { memberName: [m0, m1, m2, m3] }.
const contributions = (ev: RawEvaluation): Record<string, number[]> => {
  const kc = ev.key_contributions;
  const out: Record<string, number[]> = {};
  (kc?.categories ?? []).forEach((name, i) => {
    // One decimal, like web (48.1 / 3.7) — rounding to whole numbers turned 3.7 into 4.
    out[name] = (kc?.seriesData ?? []).map((s) => Math.round((s.data[i] ?? 0) * 10) / 10);
  });
  return out;
};

// The metric LABELS behind each contribution array above (the series names), aligned index-for-
// index with the value arrays. Falls back to the web-standard dimension names.
const contributionLabels = (ev: RawEvaluation): string[] => {
  const names = (ev.key_contributions?.seriesData ?? []).map((s) => s.name).filter(Boolean);
  return names.length ? names : CONTRIBUTION_LABELS;
};

// IOS_009: the individual "Your contribution" — the 4 labelled dimensions for THIS student.
// Prefer key_contributions (one member → each series' first value); fall back to dimension_scores.
const individualContribution = (ev: RawEvaluation): ContributionDim[] => {
  const labels = contributionLabels(ev);
  // One decimal, like web (and like the group chart) — whole-number rounding hid e.g. 3.7 as 4.
  const kcValues = (ev.key_contributions?.seriesData ?? []).map(
    (s) => Math.round((s.data[0] ?? 0) * 10) / 10,
  );
  if ((ev.key_contributions?.seriesData?.length ?? 0) > 0 && kcValues.length) {
    return labels.map((label, i) => ({ label, value: kcValues[i] ?? 0 }));
  }
  // No key_contributions → `labels` is the static list (contributionLabels found no API names).
  const dims = ev.dimension_scores ?? [];
  return labels.map((label, i) => ({
    label,
    value: Math.round((dims[i] ?? 0) * 10) / 10,
  }));
};

/** Individual report from a member's evaluations.individual block. */
export const adaptIndividualReport = (ev: RawEvaluation): CaseReport => {
  // Performance dimensions come straight from dimension_scores [P, R, RoleFidelity, Cov].
  const dims = ev.dimension_scores?.length
    ? ev.dimension_scores
    : (ev.key_contributions?.seriesData ?? []).map((s) => Math.round(s.data[0] ?? 0));
  // Findings = the completion analysis (Addressed / Missed points) when present.
  // Drop blocks that are entirely "None" (e.g. an empty Addressed Points tile).
  const findings = (
    ev.completion_analysis?.length
      ? ev.completion_analysis.map((f) => ({ head: f.title, items: clean(f.content) }))
      : (ev.key_findings ?? []).map((f) => ({ head: prettify(f.title), items: clean(f.content) }))
  ).filter((f) => f.items.length > 0);
  const contribution = individualContribution(ev);
  // The Content Quality dimension — "Case Analysis" in the static list, "Content Quality" if the API
  // names it that way; either is matched, else it's position 1 (the same slot in both lists).
  const cq = contribution.find((d) => /case\s*analysis|content\s*quality/i.test(d.label));
  return {
    individualScore: perfNum(ev, 'overall_score'),
    dimensions: dims.length ? dims.slice(0, 4) : [0, 0, 0, 0],
    contribution,
    contentQuality: cq?.value ?? contribution[1]?.value ?? 0,
    // The badge shows this dimension under the same name the chart uses (API name, else static).
    contentQualityLabel: cq?.label ?? contribution[1]?.label,
    strengths: perf(ev, 'strengths'),
    improve: perf(ev, 'areas_to_improve'),
    rubric: mapRubric(ev),
    findings,
  };
};

/** Group report from the group_evaluation block. */
export const adaptGroupReport = (ev: RawEvaluation): NonNullable<CaseReport['group']> => ({
  overall: perfNum(ev, 'overall_score'),
  strengths: perf(ev, 'strengths'),
  improve: perf(ev, 'areas_to_improve'),
  rubric: mapRubric(ev),
  contributions: contributions(ev),
  contributionLabels: contributionLabels(ev),
  // IOS_009: group "Key findings" (Solution Highlights / Discussion Quality / Case Completion).
  findings: (ev.key_findings ?? [])
    .map((f) => ({ head: prettify(f.title), items: clean(f.content) }))
    .filter((f) => f.items.length > 0),
});
