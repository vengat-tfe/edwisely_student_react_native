// Résumé builder (1:1 with the prototype): list → template → sections → preview.
// "Download PDF" generates a real PDF via expo-print and shares it (expo-sharing),
// replacing the prototype's mocked download.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import Pdf from 'react-native-pdf';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Skeleton, Touchable } from '@core/components';
import { showConfirm, showToast } from '@core/utils';

import { saveLocalFile } from '../download';
import { Icon } from '../Icons';
import { FONTS, inkOn, ORANGE, serifBold, ST, T, TEAL, type Tone } from '../theme';
import type { ResumeEntry, StudentProfile } from '../types';
import { SolidButton } from './form';

type Step = 'list' | 'template' | 'sections' | 'preview';

interface Template {
  k: string;
  label: string;
  accent: Tone;
  serif: boolean;
}

const TEMPLATES: Template[] = [
  { k: 'classic', label: 'Classic', accent: ORANGE, serif: true },
  { k: 'modern', label: 'Modern', accent: TEAL, serif: true },
  { k: 'compact', label: 'Compact', accent: ORANGE, serif: false },
  {
    k: 'minimal',
    label: 'Minimal',
    accent: { solid: '#3A3742', soft: '#ECEAF0', ink: '#2A2733' },
    serif: false,
  },
  { k: 'twocol', label: 'Two-column', accent: TEAL, serif: true },
  {
    k: 'academic',
    label: 'Academic',
    accent: { solid: '#1A6E5A', soft: '#E0F0EB', ink: '#155A49' },
    serif: true,
  },
];

// Join only the parts that hold a real value — drops '', whitespace and any dash-only
// placeholder ('—', '-', '---', '– –') so the resume preview / PDF never show blank
// lines, stray "·", "— – —", or a "---" timeline for a dateless entry.
const joinR = (parts: (string | undefined)[], sep: string): string =>
  parts.filter((v): v is string => !!v && v.trim() !== '' && !/^[-–—\s]+$/u.test(v)).join(sep);

interface Section {
  k: string;
  label: string;
  items: string[] | null;
}

export const ResumeBuilder = ({
  profile,
  resumes,
  resumesLoading,
  templates,
  onPersist,
  onDelete,
  onClose,
}: {
  profile: StudentProfile;
  resumes: ResumeEntry[];
  /** True while the resume list is loading for the first time — show a skeleton list. */
  resumesLoading?: boolean;
  templates: { id: number; name: string; category?: string; template_key?: string }[];
  /** Save to backend (generate / draft / update); resolves the backend id + PDF url. */
  onPersist: (args: {
    resumeId?: number;
    templateId: number;
    title: string;
    selection: string;
    draft: boolean;
  }) => Promise<{ resumeId?: number; pdfUrl?: string } | undefined>;
  onDelete: (resumeId: number) => Promise<void> | void;
  onClose: () => void;
}): JSX.Element => {
  const P = profile;
  const insets = useSafeAreaInsets();
  // Guard every array — a live profile may omit a whole section, and accessing
  // `.map`/`.flatMap` on an undefined field would throw the moment the builder mounts
  // (the reported freeze-on-open). Fall back to empty so the builder always opens.
  const flatSkills = (P.skillGroups ?? []).flatMap((g) => g.items ?? []);
  const SECTIONS: Section[] = [
    { k: 'contact', label: 'Contact (email, phone, links)', items: null },
    { k: 'summary', label: 'Summary', items: null },
    { k: 'skills', label: 'Skills', items: flatSkills.map((s) => s.name) },
    {
      k: 'experience',
      label: 'Experience',
      items: (P.experience ?? []).map((e) => `${e.role} · ${e.org}`),
    },
    { k: 'projects', label: 'Projects', items: (P.projects ?? []).map((p) => p.name) },
    { k: 'education', label: 'Education', items: (P.education ?? []).map((e) => e.institution) },
    {
      k: 'certs',
      label: 'Certifications',
      items: (P.achievements?.certifications ?? []).map((c) => c.name),
    },
    {
      k: 'achievements',
      label: 'Achievements',
      items: (P.achievements?.awards ?? []).map((a) => a.title),
    },
  ];

  const [tpl, setTpl] = useState('classic');
  const [on, setOn] = useState<Set<string>>(() => new Set(SECTIONS.map((s) => s.k)));
  const [pick, setPick] = useState<Record<string, boolean[]>>(() => {
    const o: Record<string, boolean[]> = {};
    SECTIONS.forEach((s) => {
      if (s.items) o[s.k] = s.items.map(() => true);
    });
    return o;
  });
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [step, setStep] = useState<Step>(resumes.length ? 'list' : 'template');
  const [done, setDone] = useState(false);
  const [name, setName] = useState('');
  const [resumeId, setResumeId] = useState<number | null>(null);
  // The template the current `resumeId` was last saved under. If the user switches to a
  // different template and saves, we fork a NEW resume instead of overwriting the existing
  // one — so each template keeps its own saved version. (BG_052)
  const [savedTpl, setSavedTpl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // New-resume flow: on reaching preview we auto-generate the backend PDF (which also
  // creates the row as a DRAFT) and show it. `autoFlow` gates this so opening an EXISTING
  // resume keeps the in-app preview and never re-flips its saved/draft status.
  // Init TRUE when the builder opens straight on the template step (no saved resumes yet) —
  // that's the new-resume flow, but startNew() (which sets autoFlow) is skipped in that case.
  const [autoFlow, setAutoFlow] = useState(!resumes.length);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pvLoading, setPvLoading] = useState(false);
  const [pvFailed, setPvFailed] = useState(false);
  // Bumping this re-runs the preview generation (used by the manual Retry button).
  const [retryTick, setRetryTick] = useState(0);
  // The backend row created just to render the preview PDF. It is PROVISIONAL until the
  // user explicitly taps Save draft / Save resume — abandoning the preview deletes it, so
  // nothing is auto-saved to Drafts. A ref (not state) so back/close handlers read the
  // latest id without stale closures.
  const provisionalRef = useRef<number | null>(null);
  // Whether the current preview is EDITING an existing resume (vs creating a new one), and
  // that resume's original status. Editing regenerates the PDF but PRESERVES the status
  // (a saved resume stays saved) and is never provisional (never deleted on abandon).
  const editRef = useRef<{ editing: boolean; status: 'saved' | 'draft' }>({
    editing: false,
    status: 'draft',
  });
  // Delete the provisional preview row (if any) — used when abandoning without saving.
  const discardProvisional = (): void => {
    if (provisionalRef.current != null) {
      void onDelete(provisionalRef.current);
      provisionalRef.current = null;
    }
  };
  const closeBuilder = (): void => {
    discardProvisional();
    onClose();
  };
  // ⚠️ PLATFORM: Android hardware back closes the overlay (parity with the native
  // Modal's onRequestClose). iOS has no hardware back, so this is a no-op there.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeBuilder();
      return true;
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose]);

  const T2 = TEMPLATES.find((t) => t.k === tpl) ?? TEMPLATES[0]!;
  const AC = T2.accent;
  // Only offer the templates the BACKEND actually ships (it builds the PDF) — don't show
  // styles it can't generate. Falls back to all while the template list is still loading.
  const matchesBackend = (key: string): boolean => {
    const k = key.toLowerCase();
    const lc = (s?: string): string => (s ?? '').toLowerCase();
    return templates.some(
      (t) =>
        lc(t.category) === k ||
        lc(t.template_key).includes(k) ||
        lc(t.name).includes(k) ||
        lc(t.name).replace(/[\s_]/g, '').includes(k),
    );
  };
  const matchedTemplates = TEMPLATES.filter((t) => matchesBackend(t.k));
  const shownTemplates = matchedTemplates.length ? matchedTemplates : TEMPLATES;
  const has = (k: string): boolean => on.has(k);
  const setSectionOn = (k: string, v: boolean): void =>
    setOn((s) => {
      const n = new Set(s);
      if (v) n.add(k);
      else n.delete(k);
      return n;
    });
  const toggleSection = (k: string): void => {
    const turningOn = !on.has(k);
    setSectionOn(k, turningOn);
    // Turning a section on with no items selected → include all of them (so it's never
    // "on" with nothing inside). (BG_045)
    const sec = SECTIONS.find((x) => x.k === k);
    if (turningOn && sec?.items && !(pick[k] ?? []).some(Boolean)) {
      setPick((prev) => ({ ...prev, [k]: (sec.items ?? []).map(() => true) }));
    }
  };
  // Toggling items keeps the parent section in sync: any item on → section on; the last
  // item off → section off. (BG_045)
  const toggleItem = (k: string, i: number): void => {
    const arr = [...(pick[k] ?? [])];
    arr[i] = !arr[i];
    setPick((prev) => ({ ...prev, [k]: arr }));
    setSectionOn(k, arr.some(Boolean));
  };
  const setAll = (k: string, v: boolean): void => {
    setPick((prev) => ({ ...prev, [k]: (prev[k] ?? []).map(() => v) }));
    setSectionOn(k, v);
  };
  const selCount = (k: string): number => {
    const a = pick[k];
    return a ? a.filter(Boolean).length : 0;
  };
  const keep = <X,>(k: string, arr: X[]): X[] => {
    const a = pick[k];
    return arr.filter((_, i) => !a || !!a[i]);
  };

  const startNew = (): void => {
    discardProvisional();
    editRef.current = { editing: false, status: 'draft' };
    setResumeId(null);
    setSavedTpl(null);
    setTpl('classic');
    setName(''); // name is mandatory — the user types it at the preview step before saving
    setOn(new Set(SECTIONS.map((s) => s.k)));
    setAutoFlow(true);
    setPdfUrl(null);
    setPvFailed(false);
    setStep('template');
  };
  const openExisting = (r: ResumeEntry): void => {
    setResumeId(r.resumeId ?? null);
    setName(r.name);
    // editing an existing resume: also load the backend template PDF at preview, but
    // preserve its saved/draft status and never treat it as provisional (don't delete it).
    editRef.current = { editing: true, status: r.status };
    setAutoFlow(true);
    setPdfUrl(null);
    setPvFailed(false);
    const t = TEMPLATES.find((x) => x.label === r.template);
    if (t) setTpl(t.k);
    // Remember this resume's template so re-saving with the same template updates it, but
    // switching templates forks a new version. (BG_052)
    setSavedTpl(t ? t.k : null);
    // Restore the saved selection (which sections + items were included).
    const sel = r.selection;
    if (sel) {
      const onKeys = new Set<string>();
      if (sel.include_contact) onKeys.add('contact');
      if (sel.include_summary) onKeys.add('summary');
      if (sel.include_skills) onKeys.add('skills');
      if (sel.include_experience) onKeys.add('experience');
      if (sel.include_projects) onKeys.add('projects');
      if (sel.include_education) onKeys.add('education');
      if (sel.include_certifications) onKeys.add('certs');
      if (sel.include_achievements) onKeys.add('achievements');
      setOn(onKeys);
      // ids present → checked; empty skill_ids means "all" per the API rule.
      const picks = <T extends { id?: number }>(
        ids: number[] | undefined,
        arr: T[],
        allWhenEmpty: boolean,
      ): boolean[] =>
        arr.map((x) => (!ids || ids.length === 0 ? allWhenEmpty : ids.includes(x.id ?? -1)));
      setPick({
        skills: picks(sel.skill_ids, flatSkills, true),
        experience: picks(sel.experience_ids, P.experience, false),
        projects: picks(sel.project_ids, P.projects, false),
        education: picks(sel.education_ids, P.education, false),
        certs: picks(sel.certification_ids, P.achievements.certifications, false),
        achievements: picks(sel.achievement_ids, P.achievements.awards, false),
      });
    }
    // Land on the toggle (sections) step with the last-saved selection restored, so the user
    // can adjust what's included and then see those edits reflected in the preview.
    setStep('sections');
  };
  const removeResume = (r: ResumeEntry): void => {
    if (r.resumeId == null) return;
    const id = r.resumeId;
    // Confirm before deleting — avoids accidental loss. (BG_056)
    showConfirm({
      title: 'Delete resume',
      message: `Delete "${r.name}"? This can't be undone.`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      destructive: true,
      onConfirm: () => void onDelete(id),
    });
  };

  // A change to the template or selection makes any prior "Downloaded ✓" stale → reset
  // the download state so it reflects the current choice. (BG_050)
  useEffect(() => {
    setDone(false);
  }, [tpl, on, pick]);

  // Documented `selection` schema (RESUME_API_HANDOFF.md): flat include_* flags plus
  // *_ids per section. The pick[] booleans line up with each P array (same order), so
  // map the selected rows back to their backend ids.
  // Rule: skill_ids/language_ids [] = include ALL; every other *_ids [] = skip section.
  const selIds = <T extends { id?: number }>(key: string, arr: T[]): number[] =>
    arr
      .filter((_, i) => pick[key]?.[i])
      .map((x) => x.id)
      .filter((v): v is number => v != null);
  const buildSelection = (): string =>
    JSON.stringify({
      include_contact: has('contact'),
      include_summary: has('summary'),
      include_education: has('education'),
      education_ids: selIds('education', P.education),
      include_experience: has('experience'),
      experience_ids: selIds('experience', P.experience),
      include_skills: has('skills'),
      skill_ids: selIds('skills', flatSkills),
      include_languages: false,
      language_ids: [],
      include_certifications: has('certs'),
      certification_ids: selIds('certs', P.achievements.certifications),
      include_achievements: has('achievements'),
      achievement_ids: selIds('achievements', P.achievements.awards),
      include_projects: has('projects'),
      project_ids: selIds('projects', P.projects),
      include_activities: false,
      activity_ids: [],
    });
  // Map the chosen local template (key like 'classic'/'minimal') to a real backend
  // template by category / template_key / name. The backend only ships a couple of
  // templates, so styles without a backend match fall back to the first one.
  const resolveTemplateId = (): number => {
    const k = tpl.toLowerCase();
    const lc = (s?: string): string => (s ?? '').toLowerCase();
    const m = templates.find(
      (t) =>
        lc(t.category) === k ||
        lc(t.template_key).includes(k) ||
        lc(t.name).includes(k) ||
        lc(t.name).replace(/[\s_]/g, '').includes(k),
    );
    return m?.id ?? templates[0]?.id ?? 1;
  };

  // Send the existing id to UPDATE the same resume — UNLESS the template changed since it
  // was last saved, in which case omit the id so the backend creates a NEW version and the
  // previous template's resume is preserved. (BG_052)
  const persistId = (): number | undefined => {
    const forkNew = resumeId != null && savedTpl != null && savedTpl !== tpl;
    return forkNew ? undefined : (resumeId ?? undefined);
  };

  // New-resume flow: reaching the preview auto-generates the backend PDF for the chosen
  // template (Classic/Minimal). generateResume also creates the row as a DRAFT, so the
  // resume "goes to draft" automatically; Save then promotes it to Saved. Only regenerates
  // when the template/selection changed. Existing resumes (autoFlow=false) keep the in-app
  // preview and are never re-generated (so their saved/draft status is untouched).
  useEffect(() => {
    if (step !== 'preview' || !autoFlow) return;
    // Regenerate on EVERY preview entry (and manual retry) — always call the backend so the
    // template PDF is freshly built for the current data/selection.
    let cancelled = false;
    void (async () => {
      setPvLoading(true);
      setPvFailed(false);
      let rid = persistId();
      let url: string | undefined;
      // The backend PDF step is flaky (sometimes returns 200 with no pdf_url, or a transient
      // 500) — retry a few times, REUSING the row we just created (rid) so we never spawn
      // duplicate drafts. First success with a pdf_url wins.
      for (let attempt = 0; attempt < 3 && !url && !cancelled; attempt++) {
        try {
          const res = await onPersist({
            resumeId: rid,
            templateId: resolveTemplateId(),
            title: name.trim() || `${T2.label} resume`,
            selection: buildSelection(),
            // new → draft; editing → keep the resume's original status (don't un-save it).
            draft: editRef.current.editing ? editRef.current.status === 'draft' : true,
          });
          rid = res?.resumeId ?? rid;
          url = res?.pdfUrl;
        } catch {
          // keep retrying; a transient failure often succeeds on the next attempt
        }
        if (!url && attempt < 2) await new Promise((r) => setTimeout(r, 1000));
      }
      if (cancelled) return;
      if (rid != null) setResumeId(rid);
      // Only a NEW resume's preview row is provisional (deleted on abandon). An existing
      // resume being edited must never be deleted.
      if (!editRef.current.editing) provisionalRef.current = rid ?? provisionalRef.current;
      setSavedTpl(tpl);
      // Download the generated PDF to a LOCAL file and render that — react-native-pdf renders
      // a local file far more reliably than a remote S3 URL (some URLs fail to load remotely).
      // Unique filename per generation so a template switch never shows a stale cached PDF.
      let localUri: string | null = null;
      if (url) {
        for (let attempt = 0; attempt < 2 && !localUri && !cancelled; attempt++) {
          try {
            const dest = `${FileSystem.cacheDirectory}resume-preview-${tpl}-${Date.now()}.pdf`;
            const dl = await FileSystem.downloadAsync(url, dest);
            if (!cancelled && dl.status === 200) localUri = dl.uri;
          } catch {
            // retry once — a transient download hiccup shouldn't kill the preview
          }
          if (!localUri && attempt < 1) await new Promise((r) => setTimeout(r, 700));
        }
      }
      if (cancelled) return;
      setPdfUrl(localUri);
      setPvFailed(!localUri);
      setPvLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, autoFlow, tpl, on, pick, retryTick]);

  // Manual "Retry" — re-run the preview generation on demand.
  const retryPreview = (): void => {
    setPvFailed(false);
    setRetryTick((t) => t + 1);
  };

  const persist = async (status: 'saved' | 'draft'): Promise<void> => {
    if (saving) return;
    // a resume must be named before it can be saved.
    if (!name.trim()) {
      showToast('Please name your resume first');
      return;
    }
    setSaving(true);
    try {
      const res = await onPersist({
        resumeId: persistId(),
        templateId: resolveTemplateId(),
        title: name.trim(),
        selection: buildSelection(),
        draft: status === 'draft',
      });
      if (res?.resumeId != null) setResumeId(res.resumeId);
      setSavedTpl(tpl);
      // explicitly saved now (draft or final) — no longer provisional, so don't delete it.
      provisionalRef.current = null;
      // after a successful save, return to the resume list (toast carries the
      // confirmation since the inline preview message is left behind on navigation).
      showToast(status === 'draft' ? 'Saved to drafts' : 'Resume saved');
      setStep('list');
    } catch {
      // failure already surfaced via the global error popup
    } finally {
      setSaving(false);
    }
  };

  // Per the API doc the backend builds the real templated PDF and returns its S3 url.
  // Generate (or reuse) that PDF and open it; fall back to a local render only if the
  // backend didn't return a url.
  const download = async (): Promise<void> => {
    if (saving) return;
    setSaving(true);
    try {
      // Regenerate on the backend so the PDF reflects the current template/selection,
      // then open the returned S3 url (the real templated PDF).
      const res = await onPersist({
        resumeId: persistId(),
        templateId: resolveTemplateId(),
        title: name.trim() || 'My Resume',
        selection: buildSelection(),
        draft: true,
      });
      if (res?.resumeId != null) setResumeId(res.resumeId);
      setSavedTpl(tpl);
      setDone(true);
      // A nice filename for the saved PDF.
      const fileName = `${(name.trim() || 'My Resume').replace(/[^\w.-]+/g, '_')}.pdf`;
      // Use the REAL backend PDF for the chosen template; only render locally if the
      // backend didn't return one.
      let uri: string;
      if (res?.pdfUrl) {
        const dl = await FileSystem.downloadAsync(res.pdfUrl, FileSystem.cacheDirectory + fileName);
        uri = dl.uri;
      } else {
        const printed = await Print.printToFileAsync({
          html: buildHtml(P, T2, has, keep, selCount),
        });
        uri = printed.uri;
      }
      // Save to a real device location (Android: chosen folder / Downloads via SAF;
      // iOS: Save to Files). Shared with the document preview so downloads behave the
      // same everywhere — never a browser redirect. (BG_046)
      const saveRes = await saveLocalFile(uri, fileName, 'application/pdf');
      // Confirmed Android save only; iOS ('shared') hands off to the share sheet.
      if (saveRes === 'saved') showToast('Saved to your device');
      else if (saveRes === false) showToast('Download was cancelled');
    } catch {
      showToast('Could not download the PDF');
    } finally {
      setSaving(false);
    }
  };

  const back = (): void =>
    setStep(step === 'preview' ? 'sections' : step === 'sections' ? 'template' : 'template');
  const headSub =
    step === 'list'
      ? 'Your resumes'
      : step === 'template'
        ? 'Step 1 · pick a template'
        : step === 'sections'
          ? 'Step 2 · choose what to include'
          : 'Step 3 · preview · ' + T2.label;

  const dots = ['template', 'sections', 'preview'];

  return (
    // Absolute-fill JS overlay (the project's mandated pattern, same as <DialogHost/>)
    // instead of a root RN <Modal> — a root Modal renders inconsistently above
    // react-native-screens. Rendered as the last child of the full-screen ProfileScreen
    // root, so it covers the whole screen.
    <View style={styles.overlayRoot}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            {/* header */}
            <View style={styles.head}>
              {step !== 'template' && step !== 'list' ? (
                <Touchable accessibilityLabel="Back" onPress={back} style={styles.hBtn}>
                  <Icon.chevronLeft size={15} color={T.muted} />
                </Touchable>
              ) : null}
              {step === 'template' && resumes.length > 0 ? (
                <Touchable
                  accessibilityLabel="Back"
                  onPress={() => {
                    discardProvisional();
                    setStep('list');
                  }}
                  style={styles.hBtn}
                >
                  <Icon.chevronLeft size={15} color={T.muted} />
                </Touchable>
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={[styles.hTitle, serifBold(T.ink)]}>
                  {step === 'list' ? 'My resumes' : 'Build resume'}
                </Text>
                <Text style={styles.hSub}>{headSub}</Text>
              </View>
              <Touchable accessibilityLabel="Close" onPress={closeBuilder} style={styles.hBtn}>
                <Icon.x size={15} color={T.muted} />
              </Touchable>
            </View>

            {/* step dots */}
            {step !== 'list' ? (
              <View style={styles.dots}>
                {dots.map((sName, i) => {
                  const active = dots.indexOf(step) >= i;
                  return (
                    <View
                      key={sName}
                      style={[styles.dot, { backgroundColor: active ? AC.solid : T.surfaceAlt }]}
                    />
                  );
                })}
              </View>
            ) : null}

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.bodyPad}
              keyboardShouldPersistTaps="handled"
            >
              {step === 'list' ? (
                <View style={{ gap: 12 }}>
                  <Touchable
                    accessibilityLabel="Create a new resume"
                    onPress={startNew}
                    style={styles.bigDashed}
                  >
                    <Icon.plus size={15} color={ORANGE.solid} />
                    <Text style={styles.bigDashedText}>Create a new resume</Text>
                  </Touchable>
                  {(['saved', 'draft'] as const).map((group) => {
                    const items = resumes.filter((r) => r.status === group);
                    if (!items.length) return null;
                    return (
                      <View key={group}>
                        <Text style={styles.groupLabel}>
                          {group === 'saved' ? 'Saved resumes' : 'Drafts'}
                        </Text>
                        <View style={{ gap: 9 }}>
                          {items.map((r) => (
                            <View key={r.id} style={styles.resumeRow}>
                              <View
                                style={[
                                  styles.resumeIcon,
                                  { backgroundColor: group === 'saved' ? TEAL.soft : T.surfaceAlt },
                                ]}
                              >
                                <Icon.docs
                                  size={17}
                                  color={group === 'saved' ? TEAL.solid : T.mutedSoft}
                                />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.resumeName} numberOfLines={1}>
                                  {r.name}
                                </Text>
                                <Text style={styles.resumeMeta} numberOfLines={1}>
                                  {r.template} · {r.updated}
                                  {r.status === 'draft' ? ' · draft' : ''}
                                </Text>
                              </View>
                              <Touchable
                                accessibilityLabel="Open"
                                onPress={() => openExisting(r)}
                                style={styles.rowBtn}
                              >
                                <Icon.edit size={14} color={T.muted} />
                              </Touchable>
                              <Touchable
                                accessibilityLabel="Delete"
                                onPress={() => removeResume(r)}
                                style={styles.rowBtn}
                              >
                                <Icon.x size={14} color={ST.danger} />
                              </Touchable>
                            </View>
                          ))}
                        </View>
                      </View>
                    );
                  })}
                  {resumesLoading && resumes.length === 0 ? (
                    <ResumeListSkeleton />
                  ) : resumes.length === 0 ? (
                    <Text style={styles.emptyText}>
                      No resumes yet. Create your first one above.
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {step === 'template' ? (
                <>
                  <Text style={styles.help}>
                    Swipe through templates — your resume re-styles to match. You can change this
                    anytime.
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 12 }}
                  >
                    {shownTemplates.map((t) => {
                      const sel = tpl === t.k;
                      return (
                        <Touchable
                          key={t.k}
                          accessibilityLabel={t.label}
                          onPress={() => setTpl(t.k)}
                          style={[styles.tplCard, { borderColor: sel ? t.accent.solid : T.line }]}
                        >
                          <View style={styles.tplThumb}>
                            <View
                              style={[
                                styles.tplBar,
                                { backgroundColor: t.accent.solid, width: '55%' },
                              ]}
                            />
                            <View style={[styles.tplLine, { width: '80%' }]} />
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <View
                                key={n}
                                style={[
                                  styles.tplLine,
                                  {
                                    width: `${95 - (n % 3) * 12}%`,
                                    backgroundColor: n % 3 === 1 ? t.accent.soft : T.surfaceAlt,
                                  },
                                ]}
                              />
                            ))}
                          </View>
                          <View style={styles.tplFoot}>
                            <View
                              style={[
                                styles.tplRadio,
                                sel
                                  ? { backgroundColor: t.accent.solid, borderColor: t.accent.solid }
                                  : null,
                              ]}
                            >
                              {sel ? <Icon.check size={10} color={inkOn(t.accent.solid)} /> : null}
                            </View>
                            <Text style={[styles.tplLabel, sel ? { color: t.accent.ink } : null]}>
                              {t.label}
                            </Text>
                          </View>
                        </Touchable>
                      );
                    })}
                  </ScrollView>
                  <Text style={styles.tplCount}>{shownTemplates.length} templates</Text>
                </>
              ) : null}

              {step === 'sections' ? (
                <View style={{ gap: 10 }}>
                  <Text style={styles.help}>
                    Toggle whole sections, or expand one to pick exactly which items appear.
                  </Text>
                  {SECTIONS.map((sec) => {
                    const son = has(sec.k);
                    const exp = open[sec.k];
                    return (
                      <View
                        key={sec.k}
                        style={[styles.secCard, { borderColor: son ? `${AC.solid}55` : T.line }]}
                      >
                        <View style={styles.secRow}>
                          <Touchable
                            accessibilityLabel={`Toggle ${sec.label}`}
                            onPress={() => toggleSection(sec.k)}
                            style={[
                              styles.secCheck,
                              son ? { backgroundColor: AC.solid, borderColor: AC.solid } : null,
                            ]}
                          >
                            {son ? <Icon.check size={13} color={inkOn(AC.solid)} /> : null}
                          </Touchable>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.secTitle}>{sec.label}</Text>
                            {sec.items ? (
                              <Text style={styles.secMeta}>
                                {son
                                  ? `${selCount(sec.k)} of ${sec.items.length} included`
                                  : 'Hidden'}
                              </Text>
                            ) : null}
                          </View>
                          {sec.items && son ? (
                            <Touchable
                              accessibilityLabel="Customize"
                              onPress={() => setOpen((o) => ({ ...o, [sec.k]: !exp }))}
                              style={styles.customBtn}
                            >
                              <Text style={[styles.customText, { color: AC.ink }]}>
                                {exp ? 'Done' : 'Customize'}
                              </Text>
                              <Icon.chevronDown size={13} color={AC.solid} />
                            </Touchable>
                          ) : null}
                        </View>
                        {sec.items && son && exp ? (
                          <View style={styles.secExpand}>
                            <View style={styles.allNoneRow}>
                              <Touchable
                                accessibilityLabel="Select all"
                                onPress={() => setAll(sec.k, true)}
                                style={styles.allNoneBtn}
                              >
                                <Text style={[styles.allNoneText, { color: AC.ink }]}>All</Text>
                              </Touchable>
                              <Touchable
                                accessibilityLabel="Select none"
                                onPress={() => setAll(sec.k, false)}
                                style={styles.allNoneBtn}
                              >
                                <Text style={[styles.allNoneText, { color: T.muted }]}>None</Text>
                              </Touchable>
                            </View>
                            <View style={{ gap: 7 }}>
                              {sec.items.map((it, i) => {
                                const ion = pick[sec.k]?.[i];
                                return (
                                  <Touchable
                                    key={`${it}-${i}`}
                                    accessibilityLabel={it}
                                    onPress={() => toggleItem(sec.k, i)}
                                    style={[
                                      styles.itemRow,
                                      {
                                        borderColor: ion ? AC.solid : T.line,
                                        opacity: ion ? 1 : 0.55,
                                      },
                                    ]}
                                  >
                                    <View
                                      style={[
                                        styles.itemCheck,
                                        ion
                                          ? { backgroundColor: AC.solid, borderColor: AC.solid }
                                          : null,
                                      ]}
                                    >
                                      {ion ? (
                                        <Icon.check size={11} color={inkOn(AC.solid)} />
                                      ) : null}
                                    </View>
                                    <Text style={styles.itemText}>{it}</Text>
                                  </Touchable>
                                );
                              })}
                            </View>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {step === 'preview' ? (
                <>
                  {/* New-resume flow: show the backend-generated template PDF. */}
                  {autoFlow && pvLoading ? (
                    <View style={styles.pdfCenter}>
                      <ActivityIndicator color={AC.solid} />
                      <Text style={styles.pdfMsg}>Generating your {T2.label} resume…</Text>
                    </View>
                  ) : null}
                  {autoFlow && !pvLoading && pdfUrl && !pvFailed ? (
                    <View style={styles.pdfWrap}>
                      <Pdf
                        source={{ uri: pdfUrl, cache: true }}
                        style={styles.pdf}
                        onError={() => setPvFailed(true)}
                      />
                    </View>
                  ) : null}
                  {/* Existing resume, or a graceful fallback if the PDF couldn't load. */}
                  {!autoFlow || (!pvLoading && (!pdfUrl || pvFailed)) ? (
                    <>
                      {autoFlow && pvFailed ? (
                        <View style={styles.retryRow}>
                          <Text
                            style={[styles.pdfMsg, { flex: 1, marginBottom: 0, textAlign: 'left' }]}
                          >
                            Couldn’t generate the template PDF — showing a quick preview.
                          </Text>
                          <Touchable
                            accessibilityLabel="Retry generating the PDF"
                            onPress={retryPreview}
                            style={[styles.retryBtn, { borderColor: AC.solid }]}
                          >
                            <Text style={[styles.retryText, { color: AC.ink }]}>Retry</Text>
                          </Touchable>
                        </View>
                      ) : null}
                      <View style={styles.preview}>
                        <View style={[styles.pvHead, { borderBottomColor: AC.solid }]}>
                          <Text
                            style={[
                              styles.pvName,
                              T2.serif ? [{ fontFamily: FONTS.serif }, serifBold('#1A1622')] : null,
                            ]}
                          >
                            {P.identity.name}
                          </Text>
                          {has('contact') ? (
                            <Text style={styles.pvContact}>
                              {joinR([P.contact.collegeEmail, P.contact.phone], ' · ')}
                            </Text>
                          ) : null}
                          {has('contact') && joinR([P.links.github, P.links.linkedin], ' · ') ? (
                            <Text style={[styles.pvLinks, { color: AC.ink }]}>
                              {joinR([P.links.github, P.links.linkedin], ' · ')}
                            </Text>
                          ) : null}
                        </View>
                        {has('summary') && joinR([P.summary], '') ? (
                          <PvBlock title="Summary" ink={AC.ink}>
                            <Text style={styles.pvBody}>{P.summary}</Text>
                          </PvBlock>
                        ) : null}
                        {has('skills') && selCount('skills') > 0 ? (
                          <PvBlock title="Skills" ink={AC.ink}>
                            <View style={styles.pvChips}>
                              {keep('skills', flatSkills).map((s, i) => (
                                <Text key={i} style={[styles.pvChip, { backgroundColor: AC.soft }]}>
                                  {s.name}
                                </Text>
                              ))}
                            </View>
                          </PvBlock>
                        ) : null}
                        {has('experience') && selCount('experience') > 0 ? (
                          <PvBlock title="Experience" ink={AC.ink}>
                            {keep('experience', P.experience).map((e, i) => (
                              <View key={i} style={{ marginBottom: 6 }}>
                                <Text style={styles.pvItemTitle} numberOfLines={2}>
                                  {joinR([e.role, e.org], ' · ')}
                                </Text>
                                {joinR([joinR([e.from, e.to], ' – '), e.location], ' · ') ? (
                                  <Text style={styles.pvItemMeta}>
                                    {joinR([joinR([e.from, e.to], ' – '), e.location], ' · ')}
                                  </Text>
                                ) : null}
                                {(e.bullets ?? []).map((b, bi) => (
                                  <Text key={bi} style={styles.pvBullet}>
                                    • {b}
                                  </Text>
                                ))}
                              </View>
                            ))}
                          </PvBlock>
                        ) : null}
                        {has('projects') && selCount('projects') > 0 ? (
                          <PvBlock title="Projects" ink={AC.ink}>
                            {keep('projects', P.projects).map((pr, i) => (
                              <View key={i} style={{ marginBottom: 6 }}>
                                <Text style={styles.pvItemTitle} numberOfLines={2}>
                                  {pr.name}
                                  {pr.tech && pr.tech !== '—' ? (
                                    <Text style={styles.pvItemMeta}> · {pr.tech}</Text>
                                  ) : null}
                                </Text>
                                {(pr.bullets ?? []).map((b, bi) => (
                                  <Text key={bi} style={styles.pvBullet}>
                                    • {b}
                                  </Text>
                                ))}
                              </View>
                            ))}
                          </PvBlock>
                        ) : null}
                        {has('education') && selCount('education') > 0 ? (
                          <PvBlock title="Education" ink={AC.ink}>
                            {keep('education', P.education).map((e, i) => (
                              <View key={i} style={{ marginBottom: 4 }}>
                                <Text style={styles.pvItemTitle} numberOfLines={2}>
                                  {e.institution}
                                </Text>
                                {joinR([e.detail, e.meta, e.period], ' · ') ? (
                                  <Text style={styles.pvItemMeta}>
                                    {joinR([e.detail, e.meta, e.period], ' · ')}
                                  </Text>
                                ) : null}
                              </View>
                            ))}
                          </PvBlock>
                        ) : null}
                        {has('certs') && selCount('certs') > 0 ? (
                          <PvBlock title="Certifications" ink={AC.ink}>
                            {keep('certs', P.achievements.certifications).map((c, i) => (
                              <Text key={i} style={styles.pvBullet}>
                                • {joinR([c.name, c.score, c.when], ' — ')}
                              </Text>
                            ))}
                          </PvBlock>
                        ) : null}
                        {has('achievements') && selCount('achievements') > 0 ? (
                          <PvBlock title="Achievements" ink={AC.ink}>
                            {keep('achievements', P.achievements.awards).map((a, i) => (
                              <Text key={i} style={styles.pvBullet}>
                                • {joinR([a.title, a.org, a.year], ' — ')}
                              </Text>
                            ))}
                          </PvBlock>
                        ) : null}
                      </View>
                    </>
                  ) : null}
                </>
              ) : null}
            </ScrollView>

            {/* footer — hidden on the list step (the "Create a new resume" card covers it) */}
            {step !== 'list' ? (
              <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
                {step === 'template' ? (
                  <SolidButton
                    label="Choose what to include"
                    tone={AC}
                    onPress={() => setStep('sections')}
                    trailingIcon={Icon.arrowRight}
                    height={46}
                    fontSize={14.5}
                  />
                ) : null}
                {step === 'sections' ? (
                  <SolidButton
                    label="Preview resume"
                    tone={AC}
                    disabled={on.size === 0}
                    onPress={() => setStep('preview')}
                    trailingIcon={Icon.arrowRight}
                    height={46}
                    fontSize={14.5}
                  />
                ) : null}
                {step === 'preview' ? (
                  <View style={{ gap: 9 }}>
                    {!name.trim() ? (
                      <Text style={styles.nameReq}>Name your resume to save (required)</Text>
                    ) : null}
                    <View style={styles.saveRowBox}>
                      <TextInput
                        value={name}
                        onChangeText={setName}
                        placeholder="Name this resume (e.g. SDE Internship)"
                        placeholderTextColor={T.mutedSoft}
                        style={styles.nameInput}
                      />
                      <Touchable
                        accessibilityLabel="Save draft"
                        onPress={() => void persist('draft')}
                        disabled={!name.trim()}
                        style={[styles.draftBtnSm, !name.trim() ? { opacity: 0.5 } : null]}
                      >
                        <Text style={styles.draftText}>Save draft</Text>
                      </Touchable>
                      <Touchable
                        accessibilityLabel="Save"
                        onPress={() => void persist('saved')}
                        disabled={!name.trim()}
                        style={[
                          styles.saveBtnSm,
                          { backgroundColor: AC.solid },
                          !name.trim() ? { opacity: 0.5 } : null,
                        ]}
                      >
                        <Icon.check size={13} color={inkOn(AC.solid)} />
                        <Text style={[styles.saveBtnSmText, { color: inkOn(AC.solid) }]}>
                          {saving ? 'Saving…' : 'Save'}
                        </Text>
                      </Touchable>
                    </View>
                    <SolidButton
                      label={done ? 'Downloaded ✓' : 'Download PDF'}
                      tone={AC}
                      onPress={() => void download()}
                      leadingIcon={Icon.arrowDown}
                      height={46}
                      fontSize={14.5}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

const PvBlock = ({
  title,
  ink,
  children,
}: {
  title: string;
  ink: string;
  children: ReactNode;
}): JSX.Element => (
  <View style={{ marginTop: 4 }}>
    <Text style={[styles.pvBlockTitle, { color: ink }]}>{title}</Text>
    {children}
  </View>
);

// Placeholder rows shaped like resume list items, shown while the list loads.
const ResumeListSkeleton = (): JSX.Element => (
  <View style={{ gap: 9 }}>
    <Skeleton width={90} height={11} radius={4} color={T.surfaceAlt} style={{ marginBottom: 2 }} />
    {[0, 1, 2].map((i) => (
      <View key={i} style={styles.resumeRow}>
        <Skeleton width={38} height={38} radius={10} color={T.surfaceAlt} />
        <View style={{ flex: 1, gap: 7 }}>
          <Skeleton width={`${62 - i * 8}%`} height={13} radius={4} color={T.surfaceAlt} />
          <Skeleton width={`${42 - i * 6}%`} height={10} radius={3} color={T.surfaceAlt} />
        </View>
      </View>
    ))}
  </View>
);

// Printed-PDF HTML, styled PER TEMPLATE so each downloaded resume looks distinct
// (the backend returns the same PDF for every template). Differences: font (serif/sans),
// accent colour, header treatment, section-heading style, and a sidebar layout for
// two-column. (BG_053 / BG_055)
const buildHtml = (
  P: StudentProfile,
  tpl: Template,
  has: (k: string) => boolean,
  keep: <X>(k: string, arr: X[]) => X[],
  selCount: (k: string) => number,
): string => {
  const flatSkills = (P.skillGroups ?? []).flatMap((g) => g.items ?? []);
  const esc = (s: string): string =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const ac = tpl.accent.solid;
  const acInk = tpl.accent.ink;
  const k = tpl.k;
  const font = tpl.serif ? 'Georgia, "Times New Roman", serif' : 'Helvetica, Arial, sans-serif';

  // ── section content (inner HTML, no heading) ──
  const cSummary = (): string =>
    `<div style="font-size:12px;line-height:1.5">${esc(P.summary)}</div>`;
  const cSkills = (): string =>
    `<div style="font-size:12px;line-height:1.6">${keep('skills', flatSkills)
      .map((s) => esc(s.name))
      .join(', ')}</div>`;
  const cExp = (): string =>
    keep('experience', P.experience)
      .map((e) => {
        const meta = joinR([joinR([e.from, e.to], ' – '), e.location], ' · ');
        return `<div style="margin-bottom:7px"><div style="font-weight:700">${esc(joinR([e.role, e.org], ' · '))}</div>${meta ? `<div style="font-size:11px;color:#6B6478">${esc(meta)}</div>` : ''}${(e.bullets ?? []).map((b) => `<div style="font-size:12px;margin-left:8px">• ${esc(b)}</div>`).join('')}</div>`;
      })
      .join('');
  const cProj = (): string =>
    keep('projects', P.projects)
      .map(
        (p) =>
          `<div style="margin-bottom:7px"><div style="font-weight:700">${esc(p.name)}${p.tech && p.tech !== '—' ? ` <span style="font-weight:400;font-size:11px;color:#6B6478">· ${esc(p.tech)}</span>` : ''}</div>${(p.bullets ?? []).map((b) => `<div style="font-size:12px;margin-left:8px">• ${esc(b)}</div>`).join('')}</div>`,
      )
      .join('');
  const cEdu = (): string =>
    keep('education', P.education)
      .map((e) => {
        const meta = joinR([e.detail, e.meta, e.period], ' · ');
        return `<div style="margin-bottom:5px"><div style="font-weight:700">${esc(e.institution)}</div>${meta ? `<div style="font-size:11px;color:#6B6478">${esc(meta)}</div>` : ''}</div>`;
      })
      .join('');
  const cCerts = (): string =>
    keep('certs', P.achievements.certifications)
      .map(
        (c) =>
          `<div style="font-size:12px;margin-bottom:2px">• ${esc(joinR([c.name, c.score, c.when], ' — '))}</div>`,
      )
      .join('');
  const cAchv = (): string =>
    keep('achievements', P.achievements.awards)
      .map(
        (a) =>
          `<div style="font-size:12px;margin-bottom:2px">• ${esc(joinR([a.title, a.org, a.year], ' — '))}</div>`,
      )
      .join('');

  // ── per-template section heading ──
  const sh = (t: string): string => {
    if (k === 'modern')
      return `<h3 style="color:${ac};font-size:12px;letter-spacing:.5px;margin:14px 0 5px;border-left:3px solid ${ac};padding-left:7px;text-transform:uppercase">${t}</h3>`;
    if (k === 'minimal')
      return `<h3 style="color:#444;font-size:11px;letter-spacing:2px;font-weight:600;margin:16px 0 6px;text-transform:uppercase">${t}</h3>`;
    if (k === 'academic')
      return `<h3 style="color:${acInk};font-size:13px;text-align:center;font-variant:small-caps;letter-spacing:1px;margin:14px 0 5px;border-bottom:1px solid ${ac}33;padding-bottom:2px">${t}</h3>`;
    if (k === 'compact')
      return `<h3 style="color:${ac};font-size:11px;letter-spacing:.5px;margin:9px 0 3px;text-transform:uppercase">${t}</h3>`;
    return `<h3 style="color:${ac};font-size:12px;text-transform:uppercase;letter-spacing:.5px;margin:13px 0 4px;border-bottom:2px solid ${ac};padding-bottom:2px">${t}</h3>`;
  };
  const sec = (key: string, t: string, content: () => string): string =>
    has(key) && (key === 'summary' ? !!joinR([P.summary], '') : selCount(key) > 0)
      ? sh(t) + content()
      : '';

  // ── per-template header ──
  const name = esc(P.identity.name);
  const showContact = has('contact');
  const contact = showContact ? esc(joinR([P.contact.collegeEmail, P.contact.phone], ' · ')) : '';
  const links = showContact ? joinR([P.links.github, P.links.linkedin], ' · ') : '';
  const linksHtml = links ? esc(links) : '';
  let header: string;
  if (k === 'modern') {
    header = `<div style="background:${ac};color:#fff;padding:20px 24px;margin:-28px -28px 16px"><h1 style="margin:0;font-size:26px">${name}</h1><div style="font-size:12px;opacity:.92;margin-top:3px">${contact}${linksHtml ? ` · ${linksHtml}` : ''}</div></div>`;
  } else if (k === 'compact') {
    header = `<div style="border-bottom:1.5px solid ${ac};padding-bottom:6px;margin-bottom:8px"><h1 style="margin:0;font-size:20px">${name}</h1><div style="font-size:11px;color:#6B6478">${contact}${linksHtml ? ` · ${linksHtml}` : ''}</div></div>`;
  } else if (k === 'minimal') {
    header = `<div style="margin-bottom:20px"><h1 style="margin:0;font-size:28px;font-weight:400;letter-spacing:1px">${name}</h1><div style="font-size:11px;color:#888;margin-top:6px">${contact}${linksHtml ? ` · ${linksHtml}` : ''}</div></div>`;
  } else if (k === 'academic') {
    header = `<div style="text-align:center;border-bottom:3px double ${ac};padding-bottom:10px;margin-bottom:14px"><h1 style="margin:0;font-size:25px">${name}</h1><div style="font-size:12px;color:#6B6478;margin-top:4px">${contact}</div>${linksHtml ? `<div style="font-size:11px;color:${ac}">${linksHtml}</div>` : ''}</div>`;
  } else {
    header = `<div style="text-align:center;border-bottom:2px solid ${ac};padding-bottom:10px;margin-bottom:14px"><h1 style="margin:0;font-size:26px">${name}</h1><div style="font-size:12px;color:#6B6478;margin-top:4px">${contact}</div>${linksHtml ? `<div style="font-size:11px;color:${ac}">${linksHtml}</div>` : ''}</div>`;
  }

  // ── body layout ──
  let body: string;
  if (k === 'twocol') {
    const left =
      sec('skills', 'Skills', cSkills) +
      sec('education', 'Education', cEdu) +
      sec('certs', 'Certifications', cCerts);
    const right =
      sec('summary', 'Summary', cSummary) +
      sec('experience', 'Experience', cExp) +
      sec('projects', 'Projects', cProj) +
      sec('achievements', 'Achievements', cAchv);
    body = `<table style="width:100%;border-collapse:collapse"><tr><td style="width:34%;vertical-align:top;padding-right:18px">${left}</td><td style="vertical-align:top">${right}</td></tr></table>`;
  } else {
    body =
      sec('summary', 'Summary', cSummary) +
      sec('skills', 'Skills', cSkills) +
      sec('experience', 'Experience', cExp) +
      sec('projects', 'Projects', cProj) +
      sec('education', 'Education', cEdu) +
      sec('certs', 'Certifications', cCerts) +
      sec('achievements', 'Achievements', cAchv);
  }

  return `<html><head><meta name="viewport" content="width=device-width"/></head><body style="font-family:${font};padding:28px;color:#2B2833;max-width:760px;margin:0 auto">${header}${body}</body></html>`;
};

const styles = StyleSheet.create({
  // No `elevation` — an Android elevation layer over react-native-screens dims
  // unevenly. Paint order (last sibling) puts it above the screen.
  overlayRoot: { ...StyleSheet.absoluteFillObject, zIndex: 100 },
  fill: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(18,16,14,0.45)', justifyContent: 'flex-end' },
  sheet: {
    height: '90%',
    backgroundColor: T.bg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  hBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hTitle: { fontSize: 16, fontFamily: FONTS.serif, color: T.ink },
  hSub: { fontSize: 12, color: T.muted, marginTop: 1 },
  dots: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
  dot: { flex: 1, height: 4, borderRadius: 2 },
  bodyPad: { padding: 16, paddingBottom: 24 },
  help: { fontSize: 12.5, color: T.muted, lineHeight: 18, marginBottom: 13 },
  bigDashed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: `${ORANGE.solid}66`,
    backgroundColor: ORANGE.soft,
    borderRadius: 13,
    paddingVertical: 13,
  },
  bigDashedText: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: ORANGE.ink },
  groupLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 4,
  },
  resumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    padding: 12,
  },
  resumeIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumeName: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  resumeMeta: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono, marginTop: 2 },
  rowBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { fontSize: 12.5, color: T.mutedSoft, textAlign: 'center', paddingVertical: 10 },
  tplCard: {
    width: 150,
    borderWidth: 2,
    borderRadius: 14,
    padding: 10,
    backgroundColor: T.surface,
  },
  tplThumb: {
    height: 150,
    borderRadius: 9,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.line,
    padding: 10,
    gap: 5,
  },
  tplBar: { height: 8, borderRadius: 3 },
  tplLine: { height: 3, borderRadius: 2, backgroundColor: T.surfaceAlt },
  tplFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 },
  tplRadio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tplLabel: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  tplCount: {
    fontSize: 11,
    color: T.mutedSoft,
    fontFamily: FONTS.mono,
    textAlign: 'center',
    marginTop: 10,
  },
  secCard: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 13, overflow: 'hidden' },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 12 },
  secCheck: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  secMeta: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono },
  customBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  customText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold },
  secExpand: {
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    padding: 12,
    backgroundColor: T.surfaceAlt,
  },
  allNoneRow: { flexDirection: 'row', gap: 8, marginBottom: 9 },
  allNoneBtn: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  allNoneText: { fontSize: 11, fontFamily: FONTS.sansSemibold },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    backgroundColor: T.surface,
  },
  itemCheck: {
    width: 19,
    height: 19,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemText: { fontSize: 13, fontFamily: FONTS.sansMedium, color: T.ink },
  preview: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 18,
    gap: 13,
  },
  pdfWrap: {
    height: 480,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: '#fff',
  },
  pdf: { flex: 1, backgroundColor: '#fff' },
  pdfCenter: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 80 },
  pdfMsg: { fontSize: 12.5, color: T.muted, textAlign: 'center', marginBottom: 8 },
  nameReq: { fontSize: 11.5, color: ST.danger, fontFamily: FONTS.sansMedium },
  retryRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  retryBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: T.surface,
  },
  retryText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  pvHead: { borderBottomWidth: 2, paddingBottom: 10 },
  pvName: { fontSize: 20, fontFamily: FONTS.sansBold, color: '#1A1622' },
  pvContact: { fontSize: 11.5, color: '#6B6478', fontFamily: FONTS.mono, marginTop: 3 },
  pvLinks: { fontSize: 11, fontFamily: FONTS.mono, marginTop: 2 },
  pvBlockTitle: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  pvBody: { fontSize: 12, color: '#33303B', lineHeight: 18 },
  pvChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  pvChip: {
    fontSize: 10.5,
    color: '#33303B',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 5,
  },
  pvItemTitle: { fontSize: 13, fontFamily: FONTS.sansBold, color: '#1A1622' },
  pvItemMeta: { fontSize: 10.5, color: '#6B6478', fontFamily: FONTS.mono },
  pvBullet: { fontSize: 11.5, color: '#33303B', lineHeight: 17 },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  savedMsg: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: ST.successSoft,
    borderRadius: 9,
    paddingVertical: 7,
  },
  savedText: { fontSize: 12, fontFamily: FONTS.sansBold, color: ST.success },
  saveRowBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingLeft: 11,
    paddingRight: 4,
    paddingVertical: 4,
    backgroundColor: T.surface,
  },
  // minWidth:0 lets the input actually shrink in the row (RN flex children default to
  // min-width:auto) — otherwise long text pushes past the box instead of scrolling within it.
  nameInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontFamily: FONTS.sans,
    color: T.ink,
    padding: 0,
  },
  draftBtnSm: {
    height: 36,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnSm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 8,
  },
  saveBtnSmText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  draftText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.muted },
});
