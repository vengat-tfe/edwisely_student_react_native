// Student profile — 1:1 with the prototype's ProfileScreen. Orange/plum hero,
// 6 tabs (Basic/Education/Work/Skills/Achievements/Admin), view↔edit with live
// validation, OTP re-verify, document preview and the resume builder.
//
// Full-bleed layout (own safe-area handling + scroll body) to match the sibling
// prototype modules (dashboard/challenges), which do not use <Screen> for their
// edge-to-edge hero.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ComponentType,
  type ReactNode,
} from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import { Skeleton, Touchable } from '@core/components';
import { useFeature } from '@core/hooks';
import { ensureOnline, showAlert, showToast } from '@core/utils';
import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import {
  AddBtn,
  Avatar,
  Bar,
  DocChip,
  DocPreview,
  EInput,
  EditItem,
  ELabel,
  MFile,
  MMonthYear,
  MSelect,
  MVerifyPill,
  OtpVerify,
  PCard,
  ProfileBodySkeleton,
  PRow,
  ResumeBuilder,
  Ring,
  VideoModal,
} from '../components';
import {
  useAddVideoResume,
  useDeleteResume,
  useAllLanguages,
  useAllSkills,
  useDeleteVideoResume,
  useGenerateResume,
  useUpdateResumeStatus,
  useProfile,
  useResumes,
  useResumeTemplates,
  useSaveProfile,
  useSaveSections,
  useSendPersonalEmailOtp,
  useUpdateAltMobile,
  useUpdateMobile,
  useUpdateProfilePic,
  useUpdateResume,
  useUploadDocument,
  useVerifyAltMobileOtp,
  useVerifyMobileOtp,
  useVerifyPersonalEmailOtp,
} from '../hooks/useProfile';
import { AnchorContext, useAnchor, type AnchorRegistry } from '../anchor';
import { Icon, type IconProps } from '../Icons';
import {
  FONTS,
  HERO_GRADIENT,
  inkOn,
  inr,
  lvlColor,
  ORANGE,
  SKILL_LEVEL,
  ST,
  T,
  TEAL,
} from '../theme';
import type {
  Activity,
  ApiResumeTemplate,
  ApiStudentResume,
  ResumeEntry,
  StudentProfile,
} from '../types';
import {
  MVAL,
  dateRangeError,
  futureDateError,
  mDigits10,
  mFmtPhone,
  mGrade,
  GRADE_MAXLEN,
} from '../validation';

type TabKey = 'basic' | 'education' | 'work' | 'skills' | 'awards' | 'admin';
// Remembers the last-viewed profile tab across navigation within the session, so
// returning from the Dashboard reopens the same section instead of resetting to Basic.
let lastProfileTab: TabKey = 'basic';
const TABS: { k: TabKey; label: string; icon: ComponentType<IconProps> }[] = [
  { k: 'basic', label: 'Basic', icon: Icon.user },
  { k: 'education', label: 'Education', icon: Icon.book },
  { k: 'work', label: 'Work', icon: Icon.briefcase },
  { k: 'skills', label: 'Skills', icon: Icon.zap },
  { k: 'awards', label: 'Achievements', icon: Icon.trophy },
  { k: 'admin', label: 'Admin', icon: Icon.grid },
];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const LANG_LEVELS = ['Native', 'Fluent', 'Conversational', 'Basic'];
const MAX_S = 10;
// True only for a value that holds REAL content — not empty and not a dashes-only
// placeholder ('—', '— – —', '- - -') that the backend sends for required-but-empty
// fields. Use this everywhere a value is shown so the view never renders bare dashes.
const isReal = (v?: string): boolean => {
  const s = (v ?? '').trim();
  return s.length > 0 && !/^[—–\-·.\s]+$/.test(s);
};
// Join only the parts that hold a real value — skips '', '—', and any dashes-only string,
// so the view never shows "· —" or "— – —".
const joinReal = (parts: (string | undefined)[], sep: string): string =>
  parts.filter(isReal).join(sep);
// "2026-06-25 07:00:19" → "25 Jun 2026 · 7:00 AM" for the resume list (BG_047).
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const fmtWhen = (s?: string): string => {
  const m = String(s ?? '').match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return '';
  const [, y, mo, d, hh, mm] = m;
  const h = Number(hh);
  const h12 = ((h + 11) % 12) + 1;
  return `${Number(d)} ${MONTHS_SHORT[Number(mo) - 1]} ${y} · ${h12}:${mm} ${h >= 12 ? 'PM' : 'AM'}`;
};
// A clean filename from a URL/path (matches DocChip's docName) — for duplicate detection.
const docBaseName = (s: string): string => {
  const base = (s.split('?')[0] ?? s).split('/').pop() || s;
  try {
    return decodeURIComponent(base).trim().toLowerCase();
  } catch {
    return base.trim().toLowerCase();
  }
};
// Normalise a filename for duplicate comparison: lower-case + strip the long trailing
// digit run the backend appends on upload (Marksheet.pdf → Marksheet20260625070019.pdf),
// so a freshly-picked file still matches its already-saved copy. (BG_033/034/039)
const normFileName = (raw: string): string => {
  const s = raw.trim().toLowerCase();
  const dot = s.lastIndexOf('.');
  const stem = dot > 0 ? s.slice(0, dot) : s;
  const ext = dot > 0 ? s.slice(dot) : '';
  const stripped = stem.replace(/[\s_-]*\d{6,}$/, '');
  // Never reduce a name to just its extension — a server name that's all digits
  // (e.g. 20260626070019.pdf) must NOT collapse to ".pdf" and match every other file.
  return (stripped || stem) + ext;
};
// EVERY document-bearing entry across the whole profile (all tabs/sections). Duplicate
// detection runs globally — the same file can't be attached twice anywhere, e.g. an
// Education marksheet that's also attached to an Award. (BG_033/034/039)
type DocEntry = { base: string; file: string | null | undefined; newFile?: { name?: string } };
const allDocEntries = (D: StudentProfile): DocEntry[] => {
  const out: DocEntry[] = [];
  (D.education ?? []).forEach((e, i) => out.push({ base: `education.${i}`, ...e }));
  (D.experience ?? []).forEach((e, i) => out.push({ base: `experience.${i}`, ...e }));
  (D.projects ?? []).forEach((p, i) => out.push({ base: `projects.${i}`, ...p }));
  (D.achievements?.awards ?? []).forEach((a, i) =>
    out.push({ base: `achievements.awards.${i}`, ...a }),
  );
  (D.achievements?.certifications ?? []).forEach((c, i) =>
    out.push({ base: `achievements.certifications.${i}`, ...c }),
  );
  (D.achievements?.activities ?? []).forEach((a, i) =>
    out.push({ base: `achievements.activities.${i}`, ...a }),
  );
  return out;
};
// Build a "is this filename already attached anywhere in the profile" checker — warns when
// re-attaching the same document across ANY section (the file is still attached so Save can
// block it). (BG_033/034, common)
const makeDupCheck =
  (D: StudentProfile) =>
  (name: string, base: string): boolean => {
    const target = normFileName(name);
    if (!target) return false;
    return allDocEntries(D).some((e) => {
      if (e.base === base) return false;
      const raw = e.newFile?.name ? e.newFile.name : e.file ? docBaseName(e.file) : '';
      return !!raw && normFileName(raw) === target;
    });
  };
// Scan the WHOLE profile for the same document attached in more than one place. Returns the
// offending (display) filename, or null. Blocks Save so a duplicate is never persisted —
// including an old (DB) attachment + a newly-uploaded copy of the same file. (BG_033/034/039)
const findDuplicateDoc = (D: StudentProfile): string | null => {
  const seen = new Map<string, { name: string; isNew: boolean }>(); // norm name → entry
  let dup: string | null = null;
  for (const e of allDocEntries(D)) {
    if (dup) break;
    const isNew = !!e.newFile?.name;
    const raw = isNew ? e.newFile!.name! : e.file ? docBaseName(e.file) : '';
    if (!raw) continue;
    const key = normFileName(raw);
    if (!key) continue;
    const prev = seen.get(key);
    // Only flag when at least one side was added/replaced THIS session — two files that
    // were already saved before (and accepted by the backend) must not block the save.
    if (prev) {
      if (isNew || prev.isNew) dup = isNew ? raw : prev.name;
    } else {
      seen.set(key, { name: raw, isNew });
    }
  }
  return dup;
};
// Fields that need institution approval before they take effect.
const APPROVAL = new Set([
  'guardians.0.name',
  'guardians.0.phone',
  'guardians.0.occupation',
  'guardians.1.name',
  'guardians.1.phone',
  'guardians.1.occupation',
]);

// ── deep get/set on a path like "education.0.from" (clone-on-write) ──
type Obj = Record<string, unknown>;
const clone = (o: StudentProfile): StudentProfile =>
  JSON.parse(JSON.stringify(o)) as StudentProfile;
const getPath = (root: unknown, path: string): unknown => {
  let o: unknown = root;
  for (const k of path.split('.')) {
    if (o == null) return o;
    o = Array.isArray(o) ? o[+k] : (o as Obj)[k];
  }
  return o;
};
const setPath = (root: StudentProfile, path: string, val: unknown): StudentProfile => {
  const n = clone(root);
  const ks = path.split('.');
  let o: unknown = n;
  for (let i = 0; i < ks.length - 1; i++) {
    const k = ks[i]!;
    o = Array.isArray(o) ? o[+k] : (o as Obj)[k];
  }
  const last = ks[ks.length - 1]!;
  if (Array.isArray(o)) o[+last] = val;
  else (o as Obj)[last] = val;
  return n;
};

// MFile handlers for a list item at `base` (e.g. "education.0"). Removing OR replacing
// the attachment also clears the item's kept-attachment ids (`fileIds`) so the write's
// `old_attachment_id` no longer preserves the old file — otherwise a removed/replaced
// document reappears after refetch (BG_14, BG_15).
const fileFieldHandlers = (
  set: (path: string, val: unknown) => void,
  base: string,
  D: StudentProfile,
): {
  onChange: (v: string | null) => void;
  onPick: (f: { uri: string; name: string; type: string } | null) => void;
  error: string | null;
} => {
  // Inline duplicate error (replaces the old toast + save-time alert): shown on a field only when
  // THIS field holds a newly-picked file whose name matches a document attached elsewhere. Matches
  // the Save-block rule — two pre-existing/legacy copies don't flag, so old accounts aren't stuck.
  const item = getPath(D, base) as { newFile?: { name?: string } } | undefined;
  const newName = item?.newFile?.name;
  const error =
    newName && makeDupCheck(D)(newName, base)
      ? 'This document is already attached elsewhere — remove or replace it.'
      : null;
  return {
    error,
    onChange: (v) => {
      set(`${base}.file`, v);
      if (v === null) set(`${base}.fileIds`, []);
    },
    onPick: (f) => {
      set(`${base}.newFile`, f ?? undefined);
      if (f) set(`${base}.fileIds`, []);
    },
  };
};

const heroHex = (bx: number, by: number, w: number, h: number): string =>
  [
    [bx + 0.25 * w, by + 0.04 * h],
    [bx + 0.75 * w, by + 0.04 * h],
    [bx + w, by + 0.5 * h],
    [bx + 0.75 * w, by + 0.96 * h],
    [bx + 0.25 * w, by + 0.96 * h],
    [bx, by + 0.5 * h],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');

const HeroBg = ({ width, height }: { width: number; height: number }): JSX.Element | null => {
  if (width <= 0 || height <= 0) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Defs>
        <LinearGradient
          id="prof-hero"
          x1="0"
          y1="0"
          x2={width}
          y2={height}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={HERO_GRADIENT[0]} />
          <Stop offset="1" stopColor={HERO_GRADIENT[1]} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#prof-hero)" />
      <Polygon points={heroHex(width - 110, -50, 170, 170)} fill="rgba(255,255,255,0.10)" />
    </Svg>
  );
};

export const ProfileScreen = (): JSX.Element => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const attendanceOn = useFeature('attendance');
  const { data, isFetching, refetch } = useProfile();
  const { data: allLangs } = useAllLanguages();
  const languageOptions = useMemo<string[]>(
    () => (allLangs ?? []).map((l: { id: number; name: string }) => l.name),
    [allLangs],
  );
  // Master skills → the distinct category list + skill names grouped by category, for the
  // Skills editor's Category dropdown and its category-filtered Skill dropdown.
  const { data: allSkills } = useAllSkills();
  const { skillCategories, skillsByCategory } = useMemo(() => {
    const byCat: Record<string, string[]> = {};
    (allSkills ?? []).forEach((s: { id: number; name: string; category?: string }) => {
      const cat = (s.category || 'Other').trim();
      (byCat[cat] ??= []).push(s.name);
    });
    return { skillCategories: Object.keys(byCat).sort(), skillsByCategory: byCat };
  }, [allSkills]);
  const session = useAppSelector(selectAuthProfile); // name + roll available pre-fetch
  const saveMut = useSaveProfile();
  const mobileMut = useUpdateMobile();
  const otpMut = useVerifyMobileOtp();
  const emailOtpMut = useSendPersonalEmailOtp();
  const verifyEmailOtpMut = useVerifyPersonalEmailOtp();
  const altMobileMut = useUpdateAltMobile();
  const verifyAltOtpMut = useVerifyAltMobileOtp();
  const sectionsMut = useSaveSections();
  const uploadDocMut = useUploadDocument();
  const addVideoMut = useAddVideoResume();
  const delVideoMut = useDeleteVideoResume();
  const picMut = useUpdateProfilePic();
  const { data: resumesRaw, isLoading: resumesLoading } = useResumes();
  const { data: templatesRaw } = useResumeTemplates();
  const genMut = useGenerateResume();
  const updResMut = useUpdateResume();
  const resStatusMut = useUpdateResumeStatus();
  const delResMut = useDeleteResume();

  const [P, setP] = useState<StudentProfile | null>(null);
  const [orig, setOrig] = useState<StudentProfile | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<StudentProfile | null>(null);
  // Sync the displayed profile from the query on first load AND on every refetch (e.g.
  // after a profile-pic / write invalidation) — but never while editing, so we don't
  // clobber the in-progress draft. CRITICAL: only sync when the query data OBJECT is new.
  // Previously this also ran when `editing` flipped to false, overwriting the optimistic
  // save with the STALE cached profile until the refetch landed — so a just-saved item
  // (e.g. a new activity) briefly vanished and only reappeared on a later refetch. (BG_035)
  const lastSynced = useRef<StudentProfile | null>(null);
  useEffect(() => {
    if (data && !editing && data !== lastSynced.current) {
      lastSynced.current = data;
      setP(data);
      setOrig(data);
    }
  }, [data, editing]);
  const [triedSave, setTriedSave] = useState(false);
  const [tab, setTab] = useState<TabKey>(lastProfileTab);
  // Persist the active tab so it's restored when the screen remounts (BG_10).
  useEffect(() => {
    lastProfileTab = tab;
  }, [tab]);
  // opening a different section should start at the top, not inherit the
  // previous section's scroll offset.
  const contentScrollRef = useRef<ComponentRef<typeof KeyboardAwareScrollView>>(null);
  useEffect(() => {
    contentScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [tab]);
  // Scroll-to-first-error: fields register their node here (keyed by validation path) and
  // `scrollBodyRef` is the node measured against.
  const fieldRefs = useRef<Record<string, View | null>>({});
  const scrollBodyRef = useRef<View>(null);
  const anchorRegistry = useMemo<AnchorRegistry>(
    () => ({ set: (key, node) => (fieldRefs.current[key] = node) }),
    [],
  );
  const [resume, setResume] = useState(false);
  const [doc, setDoc] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  // Video resume uploads IMMEDIATELY on pick (the picker's cache URI is only valid right
  // after picking — deferring the upload to Save made the backend reject it). Save is
  // disabled while it uploads; backing out without Save deletes the just-added video.
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoAddedThisSession, setVideoAddedThisSession] = useState(false);
  // a newly picked profile photo is held here (shown in the draft) and only
  // UPLOADED on Save. Cancel discards it and the old photo stays.
  const [stagedPhoto, setStagedPhoto] = useState<{
    uri: string;
    name: string;
    type: string;
  } | null>(null);
  const [otp, setOtp] = useState<{
    field: 'personalEmail' | 'phone' | 'altPhone';
    channel: 'sms' | 'email';
    target: string;
  } | null>(null);
  // Resumes + templates come from the backend; the builder writes back via callbacks.
  const resumeTemplates = useMemo<
    { id: number; name: string; category?: string; template_key?: string }[]
  >(
    () =>
      ((templatesRaw ?? []) as ApiResumeTemplate[]).map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        template_key: t.template_key,
      })),
    [templatesRaw],
  );
  const resumes = useMemo<ResumeEntry[]>(
    () =>
      ((resumesRaw ?? []) as ApiStudentResume[]).map((r) => ({
        id: String(r.id),
        resumeId: r.id,
        templateId: r.template_id,
        name: r.title || 'Untitled resume',
        template: resumeTemplates.find((t) => t.id === r.template_id)?.name ?? 'Classic',
        status: r.status === 'draft' ? 'draft' : 'saved',
        updated: fmtWhen(r.updated_at ?? r.created_at) || 'just now',
        selection: (r.resume_data as ResumeEntry['selection']) ?? undefined,
      })),
    [resumesRaw, resumeTemplates],
  );
  const persistResume = async (args: {
    resumeId?: number;
    templateId: number;
    title: string;
    selection: string;
    draft: boolean;
  }): Promise<{ resumeId?: number; pdfUrl?: string } | undefined> => {
    const input = {
      template_id: String(args.templateId),
      title: args.title,
      selection: args.selection,
    };
    const dataOf = (res: unknown): { resume_id?: number; pdf_url?: string } =>
      (res as { data?: { resume_id?: number; pdf_url?: string } })?.data ?? {};
    // generate/update always produce a "draft" + PDF; the status endpoint flips draft↔saved.
    let rid: number | undefined;
    let pdfUrl: string | undefined;
    if (args.resumeId != null) {
      const d = dataOf(await updResMut.mutateAsync({ id: args.resumeId, ...input }));
      rid = args.resumeId;
      pdfUrl = d.pdf_url;
    } else {
      const d = dataOf(await genMut.mutateAsync(input));
      rid = d.resume_id;
      pdfUrl = d.pdf_url;
    }
    if (rid != null)
      await resStatusMut.mutateAsync({ id: rid, status: args.draft ? 'draft' : 'saved' });
    return { resumeId: rid, pdfUrl };
  };
  const deleteResume = async (rid: number): Promise<void> => {
    await delResMut.mutateAsync(rid);
  };
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });

  const onBack = (): void => {
    // Backing out while editing discards a video added but not saved this session.
    if (editing && videoAddedThisSession) void delVideoMut.mutateAsync(undefined).catch(() => {});
    const parent = navigation.getParent();
    if (parent) parent.goBack();
    else navigation.goBack();
  };

  // Open a profile link (GitHub/LinkedIn/Portfolio) in the in-app WebView — the same
  // 'WebView' root route the login screen uses for Terms/Privacy. Prefixes https:// when
  // the stored value omits a scheme, and blocks + alerts when offline.
  const openWeb = (title: string, url: string): void => {
    const trimmed = (url ?? '').trim();
    if (!trimmed) return;
    if (!ensureOnline()) return;
    const full = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const root = navigation.getParent() as
      | { navigate: (name: string, params: { title: string; url: string }) => void }
      | undefined;
    root?.navigate('WebView', { title, url: full });
  };

  const set = (path: string, val: unknown): void =>
    setDraft((d) => (d ? setPath(d, path, val) : d));
  const addItem = (path: string, blank: unknown): void =>
    setDraft((d) => {
      if (!d) return d;
      const n = clone(d);
      (getPath(n, path) as unknown[]).push(JSON.parse(JSON.stringify(blank)));
      return n;
    });
  const rmItem = (path: string, i: number): void =>
    setDraft((d) => {
      if (!d) return d;
      const n = clone(d);
      (getPath(n, path) as unknown[]).splice(i, 1);
      return n;
    });

  const startEdit = (): void => {
    if (!P) return;
    // "—" is the read placeholder for empty API values; clear it so edit inputs are
    // blank and don't fail validators (e.g. a dash isn't a valid URL).
    const d = JSON.parse(JSON.stringify(P).replace(/"—"/g, '""')) as StudentProfile;
    d.contact.phone = mDigits10(P.contact.phone);
    d.guardians = d.guardians.map((g) => ({ ...g, phone: g.phone ? mDigits10(g.phone) : '' }));
    d.education = d.education.map((e) => {
      const parts = String(e.period || '')
        .split('–')
        .map((s) => s.trim());
      return {
        ...e,
        from: e.from != null ? e.from : parts[0] || '',
        to: e.to != null ? e.to : parts[1] || (e.current ? 'Present' : ''),
      };
    });
    setDraft(d);
    setTriedSave(false);
    setVideoAddedThisSession(false);
    setVideoUploading(false);
    setStagedPhoto(null);
    setEditing(true);
  };

  // ── live validation across editable fields (parity with prototype) ──
  const errs = useMemo<Record<string, string>>(() => {
    const e: Record<string, string> = {};
    if (!editing || !draft) return e;
    const add = (k: string, msg: string | null): void => {
      if (msg) e[k] = msg;
    };
    // Per-section editing: only validate the tab being edited so other tabs (which may
    // be empty after a backend wipe) never block this tab's save.
    if (tab === 'basic') {
      // A verified email/phone is read-only — the user can't change it, so never flag it
      // (a locked field showing a validation error the user can't fix is confusing).
      if (!draft.contact.personalEmailVerified)
        add('contact.personalEmail', MVAL.emailOpt(draft.contact.personalEmail));
      // Primary phone is read-only in the form (see Contact card) — no validation needed.
      add('contact.altPhone', MVAL.phoneOpt(draft.contact.altPhone));
      draft.guardians.forEach((g, i) => {
        // Guardians are OPTIONAL — never require a name (empty slots must save fine).
        // Only validate the format of a phone/email the user actually typed.
        add(`guardians.${i}.phone`, MVAL.phoneOpt(g.phone));
        add(`guardians.${i}.email`, MVAL.emailOpt(g.email ?? ''));
      });
      // a chosen language must have a proficiency level (no silent default).
      draft.personal.languages.forEach((l, i) => {
        if ((l.name || '').trim() && !(l.level || '').trim())
          add(`personal.languages.${i}.level`, 'Required');
      });
    }
    if (tab === 'education') {
      draft.education.forEach((ed, i) => {
        add(`education.${i}.institution`, MVAL.required(ed.institution));
        add(`education.${i}.detail`, MVAL.required(ed.detail));
        add(`education.${i}.meta`, MVAL.required(ed.meta) ?? MVAL.gradeOpt(ed.meta));
        add(`education.${i}.from`, MVAL.required(ed.from) ?? futureDateError(ed.from));
        add(
          `education.${i}.to`,
          MVAL.required(ed.to) ?? futureDateError(ed.to) ?? dateRangeError(ed.from, ed.to),
        );
      });
    }
    if (tab === 'work') {
      // Links are edited on the Work tab (Summary card), so validate them here — under
      // 'basic' they blocked the Basic save ("fix N issues") with the offending fields
      // on another tab, so nothing could be highlighted/fixed. (BG_057)
      (Object.keys(draft.links) as (keyof typeof draft.links)[]).forEach((k) =>
        add('links.' + k, MVAL.url(draft.links[k])),
      );
      draft.experience.forEach((ex, i) => {
        add(`experience.${i}.role`, MVAL.required(ex.role));
        add(`experience.${i}.location`, MVAL.required(ex.location));
        add(`experience.${i}.type`, MVAL.required(ex.type));
        add(`experience.${i}.from`, MVAL.required(ex.from) ?? futureDateError(ex.from));
        add(
          `experience.${i}.to`,
          MVAL.required(ex.to) ?? futureDateError(ex.to) ?? dateRangeError(ex.from, ex.to),
        );
        // Highlights are mandatory — need at least one non-empty highlight.
        if (!ex.bullets.some((b) => b.trim()))
          add(`experience.${i}.bullets`, 'Add at least one highlight');
      });
      draft.projects.forEach((p, i) => {
        add(`projects.${i}.name`, MVAL.required(p.name));
        add(`projects.${i}.link`, MVAL.url(p.link));
        if (!p.bullets.some((b) => b.trim()))
          add(`projects.${i}.bullets`, 'Add at least one highlight');
      });
    }
    if (tab === 'skills') {
      // a skill name may appear only once across all skill groups.
      const seenSkill = new Set<string>();
      draft.skillGroups.forEach((grp, gi) => {
        add(`skillGroups.${gi}.category`, MVAL.required(grp.category));
        grp.items.forEach((sk, si) => {
          add(`skillGroups.${gi}.items.${si}.name`, MVAL.required(sk.name));
          const nm = (sk.name || '').trim().toLowerCase();
          if (nm) {
            if (seenSkill.has(nm)) add(`skillGroups.${gi}.items.${si}.name`, 'Duplicate skill');
            else seenSkill.add(nm);
          }
        });
      });
    }
    if (tab === 'awards') {
      draft.achievements.awards.forEach((a, i) => {
        add(`awards.${i}.title`, MVAL.required(a.title));
        add(`awards.${i}.org`, MVAL.required(a.org));
        add(`awards.${i}.level`, MVAL.required(a.level));
        add(`awards.${i}.category`, MVAL.required(a.category));
        add(`awards.${i}.year`, MVAL.year(a.year));
      });
      draft.achievements.certifications.forEach((c, i) => {
        add(`certs.${i}.name`, MVAL.required(c.name));
        add(`certs.${i}.issuer`, MVAL.required(c.issuer));
        add(`certs.${i}.when`, MVAL.required(c.when) ?? futureDateError(c.when));
      });
      draft.achievements.activities.forEach((a, i) => {
        add(`act.${i}.name`, MVAL.required(a.name));
        add(`act.${i}.role`, MVAL.required(a.role));
        add(`act.${i}.org`, MVAL.required(a.org));
        add(`act.${i}.desc`, MVAL.required(a.desc));
        add(`achievements.activities.${i}.from`, MVAL.required(a.from) ?? futureDateError(a.from));
        add(
          `achievements.activities.${i}.to`,
          MVAL.required(a.to) ?? futureDateError(a.to) ?? dateRangeError(a.from, a.to),
        );
      });
    }
    return e;
  }, [editing, draft, tab]);
  const errCount = Object.keys(errs).length;
  const eShow = (k: string): string | null => (triedSave ? (errs[k] ?? null) : null);

  // On a failed Save, scroll the FIRST invalid field into view. `errs` keys are inserted in
  // top-to-bottom validation order, so the first key is the topmost error. Deferred a frame so
  // the just-shown error rows have laid out.
  const scrollToFirstError = (): void => {
    const keys = Object.keys(errs);
    if (!keys.length) return;
    requestAnimationFrame(() => {
      const scrollNode = scrollBodyRef.current;
      // Scroll to the FIRST error that has a registered node. Skipping unregistered keys
      // means an error whose field didn't register an anchor (e.g. an older field) never
      // swallows the scroll — the next registered error is used instead.
      const node = keys.map((k) => fieldRefs.current[k]).find(Boolean);
      if (!node || !scrollNode) return;
      // Pass the scroll body's ref (native component), NOT a findNodeHandle number — the New
      // Architecture's measureLayout rejects a numeric handle.
      node.measureLayout(
        scrollNode,
        (_x, y) => contentScrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true }),
        () => {},
      );
    });
  };

  const save = (): void => {
    if (!draft || !P || videoUploading) return;
    if (errCount > 0) {
      setTriedSave(true);
      scrollToFirstError();
      return;
    }
    // Block the save while the same document is attached in more than one place. The offending
    // field already shows an inline error (see fileFieldHandlers), so no popup here — just stop.
    if (findDuplicateDoc(draft)) return;
    const np = clone(draft);
    const emailChanged =
      String(np.contact.personalEmail || '') !== String(P.contact.personalEmail || '');
    const phoneChanged = mDigits10(np.contact.phone) !== mDigits10(P.contact.phone);
    const altPhoneChanged = mDigits10(np.contact.altPhone) !== mDigits10(P.contact.altPhone);
    if (emailChanged) np.contact.personalEmailVerified = false;
    if (phoneChanged) np.contact.phoneVerified = false;
    if (altPhoneChanged) np.contact.altPhoneVerified = false;
    np.contact.phone = mFmtPhone(np.contact.phone) || np.contact.phone;
    np.guardians = np.guardians.map((g) => ({
      ...g,
      phone: g.phone ? mFmtPhone(g.phone) || g.phone : '',
    }));
    np.education = np.education.map((e) => {
      const s = e.from || '';
      const t = e.to || '';
      const period =
        t === 'Present' ? `${s} – Present` : s && t ? `${s} – ${t}` : s || t || e.period || '';
      const out = { ...e, period, current: t === 'Present' };
      delete out.from;
      delete out.to;
      return out;
    });
    // Drop blank-name languages so the optimistic list doesn't briefly show "· <level>"
    // rows (the backend write already ignores them).
    np.personal.languages = np.personal.languages.filter((l) => (l.name || '').trim());
    setP(np);
    // updateProfile covers the Basic-tab scalars and the Work-tab summary/links.
    if (tab === 'basic' || tab === 'work') saveMut.mutate(np);
    // Per-section list writes hit their own endpoints (add/update/delete by diff).
    // 'basic' carries Languages; 'work' carries Experience + Projects; etc.
    if (tab !== 'admin') sectionsMut.mutate({ tab, orig: orig ?? P, next: np });
    // Video resume already uploaded/removed immediately on pick — keep it (don't discard
    // on the next Cancel/back).
    setVideoAddedThisSession(false);
    // a newly picked photo was only previewed in the draft — upload it now, on Save.
    // `np` (from the draft) already carries the new uri, so setP above shows it optimistically;
    // the refetch swaps in the S3 url.
    if (stagedPhoto) {
      void picMut.mutateAsync(stagedPhoto).catch(() => showToast('Could not update the photo'));
      setStagedPhoto(null);
    }
    setEditing(false);
    setTriedSave(false);
    // Mobile/email are NOT part of updateProfile — they have their own OTP/link flow.
    if (phoneChanged) void startMobileVerify(np.contact.phone);
    else if (emailChanged) void startEmailVerify(np.contact.personalEmail);
    else if (altPhoneChanged && np.contact.altPhone.trim())
      void startAltMobileVerify(np.contact.altPhone);
  };
  const cancel = (): void => {
    // Discard a video added this session but not saved — delete it from the server.
    if (videoAddedThisSession) void delVideoMut.mutateAsync(undefined).catch(() => {});
    setVideoAddedThisSession(false);
    setVideoUploading(false);
    // drop a just-picked (unsaved) photo — the draft is discarded, so the old photo stays.
    setStagedPhoto(null);
    setEditing(false);
    setTriedSave(false);
  };

  // Mobile / personal email / alternate mobile each trigger their own V3 OTP endpoint,
  // then share the same in-app OTP sheet. (Personal email now uses an OTP, not a link.)
  const startMobileVerify = async (mobile: string): Promise<void> => {
    const m = mDigits10(mobile);
    if (m.length < 10) return;
    try {
      await mobileMut.mutateAsync(m);
      setOtp({ field: 'phone', channel: 'sms', target: m });
    } catch {
      // failure already surfaced via the global error popup
    }
  };
  const startEmailVerify = async (email: string): Promise<void> => {
    const e = String(email || '').trim();
    if (!e) return;
    try {
      await emailOtpMut.mutateAsync(e);
      setOtp({ field: 'personalEmail', channel: 'email', target: e });
    } catch {
      // failure already surfaced via the global error popup
    }
  };
  const startAltMobileVerify = async (mobile: string): Promise<void> => {
    const m = mDigits10(mobile);
    if (m.length < 10) return;
    try {
      await altMobileMut.mutateAsync(m);
      setOtp({ field: 'altPhone', channel: 'sms', target: m });
    } catch {
      // failure already surfaced via the global error popup
    }
  };
  const verifyField = (field: 'personalEmail' | 'phone' | 'altPhone'): void => {
    if (!P) return;
    if (field === 'phone') void startMobileVerify(P.contact.phone);
    else if (field === 'altPhone') void startAltMobileVerify(P.contact.altPhone);
    else void startEmailVerify(P.contact.personalEmail);
  };
  const onVerified = (): void => {
    if (!otp) return;
    const f = otp.field;
    setP((p) => (p ? { ...p, contact: { ...p.contact, [`${f}Verified`]: true } } : p));
    setOtp(null);
    showToast(
      f === 'personalEmail'
        ? 'Email verified'
        : f === 'altPhone'
          ? 'Alternate mobile verified'
          : 'Mobile number verified',
    );
  };

  // ── file uploads (separate endpoints; upload immediately, then refetch) ──
  const pickProfilePic = async (): Promise<void> => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast('Enable photo access to change your picture');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      const a = res.canceled ? undefined : res.assets?.[0];
      if (!a) return;
      // preview the pick in the DRAFT only + stage the file. It uploads on Save;
      // Cancel discards it and the previously saved photo remains.
      setDraft((d) => (d ? { ...d, identity: { ...d.identity, photo: a.uri } } : d));
      setStagedPhoto({
        uri: a.uri,
        name: a.fileName ?? 'profile.jpg',
        type: a.mimeType ?? 'image/jpeg',
      });
    } catch {
      showToast('Could not update the photo');
    }
  };
  // Upload immediately on pick (fresh cache URI). Save is disabled while uploading.
  const pickVideoResume = async (): Promise<void> => {
    let a;
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'video/*',
        copyToCacheDirectory: true,
      });
      a = res.canceled ? undefined : res.assets[0];
    } catch {
      showToast('Could not open the video picker');
      return;
    }
    if (!a) return;
    // enforce the 25 MB limit (the picker reports the file size in bytes).
    if (a.size != null && a.size > 25 * 1024 * 1024) {
      showAlert('Video resume must be 25 MB or smaller. Please choose a smaller file.');
      return;
    }
    set('personal.videoResume', a.name); // optimistic preview
    setVideoUploading(true);
    try {
      await addVideoMut.mutateAsync({ uri: a.uri, name: a.name, type: a.mimeType ?? 'video/mp4' });
      setVideoAddedThisSession(true);
    } catch {
      // backend error already shown via the global popup — drop the optimistic preview
      set('personal.videoResume', P?.personal.videoResume ?? null);
    } finally {
      setVideoUploading(false);
    }
  };
  // Remove deletes immediately (mirrors the working build).
  const removeVideoResume = (): void => {
    set('personal.videoResume', null);
    setVideoAddedThisSession(false);
    void delVideoMut.mutateAsync(undefined).catch(() => {});
  };
  const uploadDocument = async (): Promise<void> => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      const a = res.canceled ? undefined : res.assets[0];
      if (!a) return;
      // The picker's `type: application/pdf` is only a HINT on Android (a file manager can
      // still let the user pick any file), so enforce PDF-only ourselves: require a .pdf name
      // AND a PDF (or absent) mime. Otherwise a non-PDF slips through and is saved as a .pdf.
      const isPdf =
        /\.pdf$/i.test(a.name ?? '') && (a.mimeType == null || a.mimeType === 'application/pdf');
      if (!isPdf) {
        showAlert('Only PDF files can be uploaded. Please choose a PDF file.');
        return;
      }
      await uploadDocMut.mutateAsync({
        uri: a.uri,
        name: a.name,
        type: 'application/pdf',
      });
      showToast('Document submitted for review');
    } catch {
      showToast('Could not upload the document');
    }
  };
  const pendingFor = (path: string): boolean =>
    !!P &&
    !!orig &&
    APPROVAL.has(path) &&
    JSON.stringify(getPath(P, path)) !== JSON.stringify(getPath(orig, path));

  // INITIAL load: keep the REAL static chrome (back, "Your profile", Resume/Edit)
  // and the session-known identity (name + roll) visible; skeleton ONLY the
  // data-dependent bits (hero pills/stats + body cards). No layout jump when the
  // profile lands. Error/retry is owned by useProfile.
  if (!P) {
    const sName = session?.name ?? '';
    const sRoll = session?.roll_number ?? '';
    const sInit =
      sName
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((wd) => wd[0])
        .join('')
        .toUpperCase() || '—';
    const hBlock = 'rgba(255,255,255,0.20)';
    const hSweep = 'rgba(255,255,255,0.35)';
    return (
      <View style={styles.root}>
        <View
          style={[styles.hero, { paddingTop: insets.top + 14 }]}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setHeroSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
          }}
        >
          <HeroBg width={heroSize.w} height={heroSize.h} />
          <View style={styles.heroTop}>
            <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.heroBtnGhost}>
              <Icon.chevronLeft size={17} color="#fff" />
            </Touchable>
            <Text style={styles.heroTitle}>Your profile</Text>
            <View style={styles.heroActions}>
              <View style={[styles.heroBtnSolid, { opacity: 0.55 }]}>
                <Icon.arrowDown size={13} color={ORANGE.ink} />
                <Text style={styles.heroBtnSolidText}>Resume</Text>
              </View>
              <View style={[styles.heroBtnGhost, { opacity: 0.55 }]}>
                <Icon.edit size={15} color="#fff" />
              </View>
            </View>
          </View>
          <View style={styles.heroIdRow}>
            <Avatar initials={sInit} size={58} color="rgba(255,255,255,0.22)" />
            <View style={{ flex: 1 }}>
              <Text style={styles.heroName}>{sName || '—'}</Text>
              {sRoll ? (
                <Text style={styles.heroSub}>{sRoll}</Text>
              ) : (
                <Skeleton
                  width={150}
                  height={12}
                  color={hBlock}
                  highlight={hSweep}
                  style={{ marginTop: 4 }}
                />
              )}
              <View style={styles.heroPills}>
                <Skeleton width={120} height={20} radius={999} color={hBlock} highlight={hSweep} />
                <Skeleton width={68} height={20} radius={999} color={hBlock} highlight={hSweep} />
              </View>
            </View>
          </View>
          <View style={styles.heroStats}>
            {Array.from({ length: 4 }).map((_, i) => (
              <View key={i} style={styles.heroStat}>
                <Skeleton width={32} height={15} color={hBlock} highlight={hSweep} />
                <Skeleton
                  width={28}
                  height={8}
                  color={hBlock}
                  highlight={hSweep}
                  style={{ marginTop: 5 }}
                />
              </View>
            ))}
          </View>
        </View>

        <View style={styles.tabBarWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabBar}
          >
            {TABS.map((t) => {
              const on = tab === t.k;
              const TI = t.icon;
              return (
                <Touchable
                  key={t.k}
                  accessibilityLabel={t.label}
                  onPress={() => setTab(t.k)}
                  style={[
                    styles.tab,
                    on ? { backgroundColor: ORANGE.solid, borderColor: ORANGE.solid } : null,
                  ]}
                >
                  <TI size={13} color={on ? inkOn(ORANGE.solid) : T.muted} />
                  <Text style={[styles.tabText, { color: on ? inkOn(ORANGE.solid) : T.ink }]}>
                    {t.label}
                  </Text>
                </Touchable>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }}
          showsVerticalScrollIndicator={false}
        >
          <ProfileBodySkeleton />
        </ScrollView>
      </View>
    );
  }

  const D = editing && draft ? draft : P;
  const id = P.identity;
  const ac = P.academics;
  // Two semesters per academic year (standard convention) — web derives the
  // displayed "Nth Year" the same way, since `academic_year` is often null.
  const ordinal = (n: number): string => {
    const rem = n % 100;
    if (rem >= 11 && rem <= 13) return `${n}th`;
    switch (n % 10) {
      case 1:
        return `${n}st`;
      case 2:
        return `${n}nd`;
      case 3:
        return `${n}rd`;
      default:
        return `${n}th`;
    }
  };
  const yearLabel = id.semester ? `${ordinal(Math.ceil(id.semester / 2))} Year` : null;
  const heroStats = [
    { v: ac.cgpa ? String(ac.cgpa) : '—', l: 'CGPA' },
    { v: ac.points != null ? String(ac.points) : '—', l: 'Points' },
    // Third tile matches web: Attendance when the feature is enabled (runtime + brand
    // gate), else Credits as a fallback for brands that don't track attendance.
    attendanceOn
      ? {
          v: P.attendance && P.attendance.overall != null ? P.attendance.overall + '%' : '—',
          l: 'Attend',
        }
      : { v: ac.creditsEarned ? String(ac.creditsEarned) : '—', l: 'Credits' },
  ];

  return (
    <View style={styles.root}>
      {/* hero */}
      <View
        style={[styles.hero, { paddingTop: insets.top + 14 }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setHeroSize((p) => (p.w === width && p.h === height ? p : { w: width, h: height }));
        }}
      >
        <HeroBg width={heroSize.w} height={heroSize.h} />
        <View style={styles.heroTop}>
          <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.heroBtnGhost}>
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <Text style={styles.heroTitle}>Your profile</Text>
          {editing ? (
            <View style={styles.heroActions}>
              <Touchable
                accessibilityLabel="Save"
                onPress={save}
                disabled={videoUploading}
                style={[styles.heroBtnSolid, videoUploading ? { opacity: 0.55 } : null]}
              >
                <Icon.check size={13} color={ORANGE.ink} />
                <Text style={styles.heroBtnSolidText}>
                  {videoUploading ? 'Uploading…' : 'Save'}
                </Text>
              </Touchable>
              <Touchable accessibilityLabel="Cancel" onPress={cancel} style={styles.heroBtnOutline}>
                <Text style={styles.heroBtnOutlineText}>Cancel</Text>
              </Touchable>
            </View>
          ) : (
            <View style={styles.heroActions}>
              <Touchable
                accessibilityLabel="Build resume"
                onPress={() => setResume(true)}
                style={styles.heroBtnSolid}
              >
                <Icon.arrowDown size={13} color={ORANGE.ink} />
                <Text style={styles.heroBtnSolidText}>Resume</Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Edit profile"
                onPress={startEdit}
                style={styles.heroBtnGhost}
              >
                <Icon.edit size={15} color="#fff" />
              </Touchable>
            </View>
          )}
        </View>
        <View style={styles.heroIdRow}>
          {editing ? (
            <Touchable
              accessibilityLabel="Change profile photo"
              onPress={pickProfilePic}
              style={styles.heroAvatarTap}
            >
              <Avatar
                initials={id.avatar}
                size={58}
                color="rgba(255,255,255,0.22)"
                // show the draft (possibly just-picked, unsaved) photo while editing.
                photo={D.identity.photo}
              />
              <View style={styles.heroAvatarBadge}>
                <Icon.edit size={10} color="#fff" />
              </View>
            </Touchable>
          ) : (
            <Avatar
              initials={id.avatar}
              size={58}
              color="rgba(255,255,255,0.22)"
              photo={id.photo}
            />
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.heroName}>{id.name}</Text>
            <Text style={styles.heroSub}>
              {/* Prefix the roll with "Roll No" so it reads as a roll number, not a repeat of
                  the name above (some accounts have roll === username). */}
              {[id.roll ? `Roll No - ${id.roll}` : null, `${id.program} ${id.branch.split(' ')[0]}`]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <View style={styles.heroPills}>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>
                  {[yearLabel, id.semester ? `${ordinal(id.semester)} Sem` : null, id.section]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>{id.status}</Text>
              </View>
            </View>
          </View>
        </View>
        <View style={styles.heroStats}>
          {heroStats.map((s) => (
            <View key={s.l} style={styles.heroStat}>
              <Text style={styles.heroStatV}>{s.v}</Text>
              <Text style={styles.heroStatL}>{s.l}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* tabs */}
      <View style={styles.tabBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBar}
        >
          {TABS.map((t) => {
            const on = tab === t.k;
            const TI = t.icon;
            return (
              <Touchable
                key={t.k}
                accessibilityLabel={t.label}
                onPress={() => setTab(t.k)}
                style={[
                  styles.tab,
                  on ? { backgroundColor: ORANGE.solid, borderColor: ORANGE.solid } : null,
                ]}
              >
                <TI size={13} color={on ? inkOn(ORANGE.solid) : T.muted} />
                <Text style={[styles.tabText, { color: on ? inkOn(ORANGE.solid) : T.ink }]}>
                  {t.label}
                </Text>
              </Touchable>
            );
          })}
        </ScrollView>
      </View>

      <KeyboardAwareScrollView
        ref={contentScrollRef}
        style={styles.flex1}
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bottomOffset={24}
        refreshControl={
          // Disabled while editing so a pull doesn't refetch over an in-progress draft.
          <RefreshControl
            refreshing={!editing && isFetching}
            onRefresh={editing ? undefined : refetch}
          />
        }
      >
        <AnchorContext.Provider value={anchorRegistry}>
          <View ref={scrollBodyRef} style={styles.body}>
            {/* While a save is in flight or the profile is refetching (not while editing),
            show the body skeleton so every load — including after Save — gives clear
            loading feedback and the refreshed data lands without a blank screen. */}
            {!editing && (saveMut.isPending || sectionsMut.isPending || isFetching) ? (
              <ProfileBodySkeleton />
            ) : (
              <>
                {tab === 'basic' ? (
                  <BasicTab
                    P={P}
                    D={D}
                    editing={editing}
                    set={set}
                    addItem={addItem}
                    rmItem={rmItem}
                    eShow={eShow}
                    verifyField={verifyField}
                    pendingFor={pendingFor}
                    setDoc={setDoc}
                    onAddVideo={pickVideoResume}
                    onRemoveVideo={removeVideoResume}
                    onPlayVideo={setVideoUrl}
                    videoUploading={videoUploading}
                    videoStaged={videoAddedThisSession || videoUploading}
                    languageOptions={languageOptions}
                  />
                ) : null}
                {tab === 'education' ? (
                  <EducationTab
                    P={P}
                    D={D}
                    editing={editing}
                    set={set}
                    addItem={addItem}
                    rmItem={rmItem}
                    eShow={eShow}
                    setDoc={setDoc}
                  />
                ) : null}
                {tab === 'work' ? (
                  <WorkTab
                    P={P}
                    D={D}
                    editing={editing}
                    set={set}
                    addItem={addItem}
                    rmItem={rmItem}
                    eShow={eShow}
                    setDoc={setDoc}
                    onOpenLink={openWeb}
                  />
                ) : null}
                {tab === 'skills' ? (
                  <SkillsTab
                    P={P}
                    D={D}
                    editing={editing}
                    set={set}
                    addItem={addItem}
                    rmItem={rmItem}
                    eShow={eShow}
                    skillCategories={skillCategories}
                    skillsByCategory={skillsByCategory}
                  />
                ) : null}
                {tab === 'awards' ? (
                  <AwardsTab
                    P={P}
                    D={D}
                    editing={editing}
                    set={set}
                    addItem={addItem}
                    rmItem={rmItem}
                    eShow={eShow}
                    setDoc={setDoc}
                  />
                ) : null}
                {tab === 'admin' ? (
                  <AdminTab
                    P={P}
                    onUploadDocument={uploadDocument}
                    uploading={uploadDocMut.isPending}
                    setDoc={setDoc}
                  />
                ) : null}
              </>
            )}
          </View>
        </AnchorContext.Provider>
      </KeyboardAwareScrollView>

      {resume ? (
        <ResumeBuilder
          profile={P}
          resumes={resumes}
          resumesLoading={resumesLoading}
          templates={resumeTemplates}
          onPersist={persistResume}
          onDelete={deleteResume}
          onClose={() => setResume(false)}
        />
      ) : null}
      {doc ? <DocPreview file={doc} onClose={() => setDoc(null)} /> : null}
      {videoUrl ? <VideoModal url={videoUrl} onClose={() => setVideoUrl(null)} /> : null}
      {otp ? (
        <OtpVerify
          channel={otp.channel}
          target={otp.target}
          onClose={() => setOtp(null)}
          onVerified={onVerified}
          verify={async (code) => {
            try {
              if (otp.field === 'phone')
                return await otpMut.mutateAsync({ mobile: otp.target, otp: code });
              if (otp.field === 'altPhone') return await verifyAltOtpMut.mutateAsync(code);
              return await verifyEmailOtpMut.mutateAsync(code);
            } catch (e) {
              // Surface the backend message (e.g. "Enter valid OTP" from the in-body
              // 422) inline in the sheet — it lives on ApiError.details, not .message.
              const d = (e as { details?: unknown })?.details;
              throw new Error(
                typeof d === 'string' && d ? d : 'That code is incorrect. Please try again.',
              );
            }
          }}
          onResend={() =>
            otp.field === 'phone'
              ? mobileMut.mutateAsync(otp.target)
              : otp.field === 'altPhone'
                ? altMobileMut.mutateAsync(otp.target)
                : emailOtpMut.mutateAsync(otp.target)
          }
        />
      ) : null}
    </View>
  );
};

// ─────────────────────────── shared tab prop types ───────────────────────────
interface TabProps {
  P: StudentProfile;
  D: StudentProfile;
  editing: boolean;
  set: (path: string, val: unknown) => void;
  addItem: (path: string, blank: unknown) => void;
  rmItem: (path: string, i: number) => void;
  eShow: (k: string) => string | null;
  setDoc?: (f: string) => void;
  /** Open a URL in the in-app WebView (title shown in the WebView header). */
  onOpenLink?: (title: string, url: string) => void;
}

const SubLabel = ({ children }: { children: string }): JSX.Element => (
  <Text style={styles.subLabel}>{children}</Text>
);
// Empty-state placeholder shown when a section has no items (view mode).
const EmptyHint = ({ text }: { text: string }): JSX.Element => (
  <Text style={styles.emptyHint}>{text}</Text>
);

// ─────────────────────────────────── BASIC ───────────────────────────────────
const BasicTab = ({
  P,
  D,
  editing,
  set,
  addItem,
  rmItem,
  eShow,
  verifyField,
  pendingFor,
  onAddVideo,
  onRemoveVideo,
  onPlayVideo,
  videoUploading,
  videoStaged,
  languageOptions,
}: TabProps & {
  verifyField: (f: 'personalEmail' | 'phone' | 'altPhone') => void;
  pendingFor: (path: string) => boolean;
  onAddVideo: () => void;
  onRemoveVideo: () => void;
  onPlayVideo: (url: string) => void;
  videoUploading: boolean;
  /** A video was just picked this session (vs a stale non-URL value from the API). */
  videoStaged: boolean;
  /** Master language names for the searchable Language dropdown. */
  languageOptions: string[];
}): JSX.Element => (
  <>
    <PCard title="Identity" icon={Icon.user} locked>
      <PRow label="Reg. no" value={P.identity.regNo} mono />
      <PRow label="Program" value={P.identity.program} />
      <PRow label="Branch" value={P.identity.branch} />
      <PRow label="School" value={P.identity.school} />
      <PRow label="Batch" value={P.identity.batch} mono />
      {P.identity.mode && P.identity.mode !== '—' ? (
        <PRow label="Mode" value={P.identity.mode} />
      ) : null}
    </PCard>

    <PCard title="Personal" icon={Icon.info}>
      <PRow label="Date of birth" value={P.personal.dob} />
      <PRow label="Gender" value={P.personal.gender} />
      {editing ? (
        <>
          <InlineField label="Blood group">
            <MSelect
              value={D.personal.bloodGroup}
              onChange={(v) => set('personal.bloodGroup', v)}
              options={['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']}
            />
          </InlineField>
          <InlineField label="Nationality">
            <EInput
              value={D.personal.nationality}
              onChange={(v) => set('personal.nationality', v)}
              error={eShow('personal.nationality')}
              anchor={'personal.nationality'}
              placeholder="Nationality"
              limit={50}
            />
          </InlineField>
        </>
      ) : (
        <>
          <PRow label="Blood group" value={P.personal.bloodGroup} mono />
          <PRow label="Nationality" value={P.personal.nationality} />
        </>
      )}
      <PRow label="Mother tongue" value={P.personal.motherTongue} />
      <View
        style={{
          paddingTop: 10,
          paddingBottom: 11,
          borderBottomWidth: 1,
          borderBottomColor: T.lineSoft,
        }}
      >
        <SubLabel>Languages</SubLabel>
        {editing ? (
          <View style={{ gap: 8 }}>
            {D.personal.languages.map((l, i) => (
              <View key={i} style={styles.inlineRow}>
                <View style={{ flex: 1 }}>
                  <MSelect
                    value={l.name}
                    // block adding the same language twice.
                    onChange={(v) => {
                      if (
                        v &&
                        D.personal.languages.some(
                          (x, j) =>
                            j !== i && x.name.trim().toLowerCase() === v.trim().toLowerCase(),
                        )
                      ) {
                        showToast('Language already added');
                        return;
                      }
                      set(`personal.languages.${i}.name`, v);
                    }}
                    options={languageOptions}
                    error={eShow(`personal.languages.${i}.name`)}
                    anchor={`personal.languages.${i}.name`}
                    searchable
                  />
                </View>
                <View style={{ width: 140 }}>
                  <MSelect
                    value={l.level}
                    onChange={(v) => set(`personal.languages.${i}.level`, v)}
                    options={LANG_LEVELS}
                    error={eShow(`personal.languages.${i}.level`)}
                    anchor={`personal.languages.${i}.level`}
                    placeholder="Level"
                  />
                </View>
                <RmBtnInline onPress={() => rmItem('personal.languages', i)} />
              </View>
            ))}
            <AddBtn
              label="Add language"
              // no default level — the Level dropdown starts on its "Level" placeholder.
              onPress={() => addItem('personal.languages', { name: '', level: '' })}
            />
          </View>
        ) : P.personal.languages.length ? (
          <View style={styles.chipsWrap}>
            {P.personal.languages.map((l, i) => (
              <Text key={i} style={styles.softChip}>
                {joinReal([l.name, l.level], ' · ')}
              </Text>
            ))}
          </View>
        ) : (
          <Text style={styles.bodyText}>—</Text>
        )}
      </View>
      <View style={{ paddingTop: 11 }}>
        <SubLabel>Hobbies &amp; interests</SubLabel>
        {editing ? (
          <EInput
            value={D.personal.hobbies}
            onChange={(v) => set('personal.hobbies', v)}
            area
            rows={3}
            limit={400}
            counter
          />
        ) : (
          <Text style={styles.bodyText}>{P.personal.hobbies}</Text>
        )}
      </View>
    </PCard>

    <PCard title="Video resume" icon={Icon.play}>
      {editing ? (
        // Show the row only for a real uploaded video (https URL) or a just-picked one —
        // a stale non-URL value from the API falls through to the upload area.
        videoStaged || (!!D.personal.videoResume && /^https?:\/\//.test(D.personal.videoResume)) ? (
          <View style={styles.videoRow}>
            <View style={styles.videoIcon}>
              <Icon.play size={16} color={ORANGE.solid} />
            </View>
            <Text style={styles.videoName} numberOfLines={1}>
              {videoUploading
                ? 'Uploading…'
                : D.personal.videoResume && /^https?:\/\//.test(D.personal.videoResume)
                  ? (D.personal.videoResume.split('/').pop()?.split('?')[0] ?? 'Video resume')
                  : (D.personal.videoResume ?? 'Video resume')}
            </Text>
            {videoUploading ? null : (
              <Touchable accessibilityLabel="Remove video" onPress={onRemoveVideo}>
                <Icon.x size={15} color={ST.danger} />
              </Touchable>
            )}
          </View>
        ) : (
          // Editing, no video yet → the whole card is the upload trigger (tap → picker
          // opens directly, no intermediate "Add" step).
          <Touchable
            accessibilityLabel="Add video resume"
            onPress={onAddVideo}
            style={styles.videoEmpty}
          >
            <Icon.play size={20} color={T.mutedSoft} />
            <Text style={styles.videoEmptyText}>Upload a video resume (max 3 min, 25 MB)</Text>
            <View style={styles.videoAddBtn}>
              <Icon.plus size={12} color={inkOn(ORANGE.solid)} />
              <Text style={styles.videoAddText}>Add video</Text>
            </View>
          </Touchable>
        )
      ) : P.personal.videoResume && /^https?:\/\//.test(P.personal.videoResume) ? (
        // View mode: only a REAL uploaded video is playable.
        <Touchable
          accessibilityLabel="Play video resume"
          onPress={() => {
            if (P.personal.videoResume) onPlayVideo(P.personal.videoResume);
          }}
          style={styles.videoRow}
        >
          <View style={styles.videoIcon}>
            <Icon.play size={16} color={ORANGE.solid} />
          </View>
          <Text style={styles.videoName} numberOfLines={1}>
            {P.personal.videoResume.split('/').pop()?.split('?')[0] ?? 'Video resume'}
          </Text>
          <View style={styles.videoPlay}>
            <Icon.play size={13} color={T.muted} />
          </View>
        </Touchable>
      ) : (
        // View mode, no uploaded video → plain empty message (no player, no toast).
        <View style={styles.videoEmpty}>
          <Icon.play size={20} color={T.mutedSoft} />
          <Text style={styles.videoEmptyText}>No video resume added yet.</Text>
        </View>
      )}
    </PCard>

    <PCard title="Contact" icon={Icon.phone}>
      <PRow label="College email" value={P.contact.collegeEmail} />
      {editing ? (
        <>
          <InlineField label="Personal email" top>
            <EInput
              value={D.contact.personalEmail}
              onChange={(v) => set('contact.personalEmail', v.replace(/\s/g, '').toLowerCase())}
              error={eShow('contact.personalEmail')}
              anchor={'contact.personalEmail'}
              mono
              inputMode="email"
              placeholder="you@example.com"
              limit={100}
              editable={!P.contact.personalEmailVerified}
            />
            {D.contact.personalEmail &&
            D.contact.personalEmail !== P.contact.personalEmail &&
            P.contact.personalEmail ? (
              <ReVerify />
            ) : null}
          </InlineField>
          <InlineField label="Phone" top>
            {/* Primary phone is the login/registered number — read-only in the profile form
                (changed via its own flow), so it can't be edited here. */}
            <EInput
              value={D.contact.phone}
              onChange={(v) => set('contact.phone', v.replace(/\D/g, '').slice(0, 10))}
              mono
              inputMode="numeric"
              prefix="+91"
              placeholder="10-digit mobile"
              maxLength={10}
              editable={false}
            />
          </InlineField>
          <InlineField label="Alternate phone" top>
            <EInput
              value={D.contact.altPhone}
              onChange={(v) => set('contact.altPhone', v.replace(/\D/g, '').slice(0, 10))}
              error={eShow('contact.altPhone')}
              anchor={'contact.altPhone'}
              mono
              inputMode="numeric"
              prefix="+91"
              placeholder="10-digit mobile"
              maxLength={10}
            />
            {D.contact.altPhone &&
            mDigits10(D.contact.altPhone) !== mDigits10(P.contact.altPhone) &&
            P.contact.altPhone ? (
              <ReVerify />
            ) : null}
          </InlineField>
        </>
      ) : (
        <>
          <View style={styles.verifyRow}>
            <Text style={styles.verifyRowLabel}>Personal email</Text>
            <Text style={styles.verifyRowValue} numberOfLines={1}>
              {P.contact.personalEmail}
            </Text>
            {isReal(P.contact.personalEmail) ? (
              <MVerifyPill
                verified={P.contact.personalEmailVerified}
                onVerify={() => verifyField('personalEmail')}
              />
            ) : null}
          </View>
          <View style={styles.verifyRow}>
            <Text style={styles.verifyRowLabel}>Phone</Text>
            <Text style={[styles.verifyRowValue, { fontFamily: FONTS.mono }]}>
              {P.contact.phone}
            </Text>
            {isReal(P.contact.phone) ? (
              <MVerifyPill
                verified={P.contact.phoneVerified}
                onVerify={() => verifyField('phone')}
              />
            ) : null}
          </View>
          {P.contact.altPhone ? (
            <View style={styles.verifyRow}>
              <Text style={styles.verifyRowLabel}>Alternate phone</Text>
              <Text style={[styles.verifyRowValue, { fontFamily: FONTS.mono }]}>
                {P.contact.altPhone}
              </Text>
              {isReal(P.contact.altPhone) ? (
                <MVerifyPill
                  verified={!!P.contact.altPhoneVerified}
                  onVerify={() => verifyField('altPhone')}
                />
              ) : null}
            </View>
          ) : null}
        </>
      )}
      <View style={{ paddingTop: 9 }}>
        <SubLabel>Current address</SubLabel>
        {editing ? (
          <EInput
            value={D.contact.current}
            onChange={(v) => set('contact.current', v)}
            area
            rows={4}
            limit={400}
            counter
          />
        ) : (
          <Text style={[styles.bodyText, { color: T.ink }]}>{P.contact.current}</Text>
        )}
      </View>
    </PCard>

    <PCard title="Guardians & mentor" icon={Icon.users}>
      {D.guardians.map((g, i) =>
        editing ? (
          <View key={i} style={styles.guardianEdit}>
            {/* Fixed relation label (Father / Mother / Guardian) — the slots are fixed
                roles, so no relation dropdown (matches web). */}
            <View style={styles.guardianEditHead}>
              <Avatar initials={g.rel.charAt(0).toUpperCase()} size={34} color={TEAL.solid} />
              <View style={styles.rowWrap}>
                <Text style={styles.guardianName}>{g.rel}</Text>
                {g.primary ? <Badge text="PRIMARY" fg={ORANGE.ink} bg={ORANGE.soft} /> : null}
              </View>
            </View>
            <EInput
              value={g.name}
              onChange={(v) => set(`guardians.${i}.name`, v)}
              error={eShow(`guardians.${i}.name`)}
              anchor={`guardians.${i}.name`}
              placeholder="Full name"
              limit={100}
            />
            <EInput
              value={g.occupation}
              onChange={(v) => set(`guardians.${i}.occupation`, v)}
              placeholder="Occupation"
              limit={100}
            />
            <EInput
              value={g.email ?? ''}
              onChange={(v) => set(`guardians.${i}.email`, v.replace(/\s/g, '').toLowerCase())}
              error={eShow(`guardians.${i}.email`)}
              anchor={`guardians.${i}.email`}
              mono
              inputMode="email"
              placeholder="Email"
              limit={100}
            />
            <EInput
              value={g.phone}
              onChange={(v) => set(`guardians.${i}.phone`, v.replace(/\D/g, '').slice(0, 10))}
              error={eShow(`guardians.${i}.phone`)}
              anchor={`guardians.${i}.phone`}
              mono
              inputMode="numeric"
              prefix="+91"
              placeholder="10-digit mobile"
              maxLength={10}
            />
            <Text style={styles.tinyMuted}>
              Changes are reviewed by the institution before they take effect.
            </Text>
          </View>
        ) : (
          <View key={i} style={styles.guardianRow}>
            <Avatar
              // an empty slot (no name yet) shows its relation initial (F / M / G), like web
              initials={
                g.name.trim()
                  ? g.name
                      .split(' ')
                      .map((w) => w[0])
                      .join('')
                      .slice(0, 2)
                  : g.rel.charAt(0).toUpperCase()
              }
              size={34}
              color={TEAL.solid}
            />
            <View style={{ flex: 1 }}>
              <View style={styles.rowWrap}>
                <Text style={styles.guardianName}>{g.name.trim() || '—'}</Text>
                {g.primary ? <Badge text="PRIMARY" fg={ORANGE.ink} bg={ORANGE.soft} /> : null}
                {pendingFor(`guardians.${i}.name`) ||
                pendingFor(`guardians.${i}.phone`) ||
                pendingFor(`guardians.${i}.occupation`) ? (
                  <Badge text="PENDING" fg={ST.warning} bg={ST.warningSoft} />
                ) : null}
              </View>
              <Text style={styles.guardianMeta}>
                {g.occupation ? `${g.rel} · ${g.occupation}` : g.rel}
              </Text>
              {g.phone ? <Text style={styles.guardianMeta}>+91 {g.phone}</Text> : null}
              {g.email ? <Text style={styles.guardianMeta}>{g.email}</Text> : null}
            </View>
            {g.phone ? (
              <Touchable
                accessibilityLabel={`Call ${g.name}`}
                onPress={() => {
                  // Opens the phone dialer/keypad prefilled with the number (real device).
                  void Linking.openURL(`tel:${g.phone.replace(/[^\d+]/g, '')}`);
                }}
                style={styles.callBtn}
              >
                <Icon.phone size={14} color={T.muted} />
              </Touchable>
            ) : null}
          </View>
        ),
      )}
      <View style={[styles.guardianRow, { borderBottomWidth: 0, paddingTop: 10 }]}>
        <Avatar initials={P.mentor.avatar} size={34} color={ORANGE.solid} />
        <View style={{ flex: 1 }}>
          <View style={styles.rowWrap}>
            <Text style={styles.guardianName}>{P.mentor.name}</Text>
            <Badge text="MENTOR" fg={TEAL.ink} bg={TEAL.soft} />
          </View>
          <Text style={styles.guardianMeta}>{P.mentor.title}</Text>
        </View>
      </View>
    </PCard>
  </>
);

// ───────────────────────────────── EDUCATION ─────────────────────────────────
const EducationTab = ({
  P,
  D,
  editing,
  set,
  addItem,
  rmItem,
  eShow,
  setDoc,
}: TabProps): JSX.Element => (
  <>
    <PCard title="Academic standing" icon={Icon.trend} locked>
      <View style={styles.statTriple}>
        {[
          { v: String(P.academics.cgpa), l: 'CGPA' },
          { v: `${P.academics.creditsEarned}/${P.academics.creditsRequired}`, l: 'Credits' },
          { v: String(P.academics.backlogs), l: 'Backlogs' },
        ].map((s) => (
          <View key={s.l} style={styles.statBox}>
            <Text style={styles.statBoxV}>{s.v}</Text>
            <Text style={styles.statBoxL}>{s.l}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.chartLabel}>SGPA by semester</Text>
      <View style={styles.chart}>
        {P.academics.semesters.map((s, i) => (
          <View key={i} style={styles.chartCol}>
            <Text style={[styles.chartVal, { color: s.current ? ORANGE.ink : T.muted }]}>
              {s.sgpa}
            </Text>
            <View
              style={{
                width: '100%',
                height: (s.sgpa / MAX_S) * 60,
                backgroundColor: s.current ? ORANGE.solid : `${ORANGE.solid}66`,
                borderTopLeftRadius: 5,
                borderTopRightRadius: 5,
              }}
            />
            <Text style={styles.chartTick}>{s.sem.replace('Sem ', 'S')}</Text>
          </View>
        ))}
      </View>
      {[P.academics.standing, P.academics.honours].some((v) => v && v !== '—') ? (
        <View style={[styles.chipsWrap, { marginTop: 11 }]}>
          {P.academics.standing && P.academics.standing !== '—' ? (
            <Text
              style={[styles.statusChip, { color: ST.success, backgroundColor: ST.successSoft }]}
            >
              {P.academics.standing}
            </Text>
          ) : null}
          {P.academics.honours && P.academics.honours !== '—' ? (
            <Text style={[styles.statusChip, { color: TEAL.ink, backgroundColor: TEAL.soft }]}>
              {P.academics.honours}
            </Text>
          ) : null}
        </View>
      ) : null}
    </PCard>

    <PCard title="Education history" icon={Icon.book}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.education.map((e, i) => (
            <EditItem key={i} onRemove={() => rmItem('education', i)}>
              <LabeledInput
                required
                label="Institution"
                value={e.institution}
                onChange={(v) => set(`education.${i}.institution`, v)}
                error={eShow(`education.${i}.institution`)}
                anchor={`education.${i}.institution`}
                limit={200}
              />
              <LabeledInput
                required
                label="Degree / Qualification"
                value={e.detail}
                onChange={(v) => set(`education.${i}.detail`, v)}
                error={eShow(`education.${i}.detail`)}
                anchor={`education.${i}.detail`}
                limit={200}
              />
              <LabeledInput
                required
                label="Grade / score"
                value={e.meta}
                // CGPA (8.79), percentage (90 / 90%) or letter grade (A+, B-). mGrade only strips
                // impossible characters and caps the length; the format is validated (with a
                // message) by MVAL.gradeOpt on save.
                onChange={(v) => set(`education.${i}.meta`, mGrade(v))}
                error={eShow(`education.${i}.meta`)}
                anchor={`education.${i}.meta`}
                placeholder="e.g. 8.79 / 90% / A+ Grade"
                maxLength={GRADE_MAXLEN}
              />
              <View style={styles.twoCol}>
                <Field label="Start" flex required>
                  <MMonthYear
                    value={e.from ?? ''}
                    onChange={(v) => set(`education.${i}.from`, v)}
                    error={eShow(`education.${i}.from`)}
                    anchor={`education.${i}.from`}
                    noFuture
                  />
                </Field>
                <Field label="End" flex required>
                  <MMonthYear
                    value={e.to ?? ''}
                    onChange={(v) => set(`education.${i}.to`, v)}
                    error={eShow(`education.${i}.to`)}
                    anchor={`education.${i}.to`}
                    allowPresent
                    noFuture
                  />
                </Field>
              </View>
              <MFile
                file={e.file}
                {...fileFieldHandlers(set, `education.${i}`, D)}
                label="Marksheet / certificate"
              />
            </EditItem>
          ))}
          <AddBtn
            label="Add education"
            onPress={() =>
              addItem('education', {
                institution: '',
                detail: '',
                meta: '',
                period: '',
                from: '',
                to: '',
                current: false,
                file: null,
              })
            }
          />
        </View>
      ) : P.education.length ? (
        P.education.map((e, i) => (
          <View key={i} style={styles.timelineRow}>
            <View style={styles.timelineRail}>
              <View
                style={[styles.timelineDot, { backgroundColor: e.current ? ORANGE.solid : T.line }]}
              />
              {i < P.education.length - 1 ? <View style={styles.timelineLine} /> : null}
            </View>
            <View style={{ flex: 1, paddingBottom: i < P.education.length - 1 ? 12 : 0 }}>
              <Text style={styles.itemTitle}>{e.institution}</Text>
              <Text style={styles.itemDetail}>{e.detail}</Text>
              {joinReal([isReal(e.meta) ? `Grade ${e.meta}` : '', e.period], ' · ') ? (
                <Text style={styles.itemMeta}>
                  {joinReal([isReal(e.meta) ? `Grade ${e.meta}` : '', e.period], ' · ')}
                </Text>
              ) : null}
              {e.file && setDoc ? <DocChip file={e.file} onOpen={setDoc} /> : null}
            </View>
          </View>
        ))
      ) : (
        <EmptyHint text="No education added yet." />
      )}
    </PCard>
  </>
);

// GitHub / LinkedIn / Portfolio link inputs. Validates each URL INLINE on blur (own `touched`
// state) — an invalid link shows its error the moment the field loses focus, not only on Save.
const LinksEditor = ({
  links,
  set,
  eShow,
}: {
  links: Record<string, string>;
  set: (path: string, val: unknown) => void;
  eShow: (k: string) => string | null;
}): JSX.Element => {
  const [touched, setTouched] = useState<Set<string>>(new Set());
  return (
    <View style={{ gap: 7 }}>
      {Object.keys(links).map((key) => {
        const path = `links.${key}`;
        const value = links[key] ?? '';
        // Save-time error OR (once the field has been blurred) the live URL validation.
        const err = eShow(path) ?? (touched.has(key) ? MVAL.url(value) : null);
        return (
          <View key={key} style={styles.linkEditRow}>
            <Text style={styles.linkKey}>{key}</Text>
            <View style={{ flex: 1 }}>
              <EInput
                value={value}
                onChange={(v) => set(path, v)}
                onBlur={() => setTouched((t) => new Set(t).add(key))}
                mono
                inputMode="url"
                error={err}
                anchor={path}
                limit={200}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
};

// ─────────────────────────────────── WORK ────────────────────────────────────
const WorkTab = ({
  P,
  D,
  editing,
  set,
  addItem,
  rmItem,
  eShow,
  setDoc,
  onOpenLink,
}: TabProps): JSX.Element => (
  <>
    <PCard title="Summary" icon={Icon.user}>
      {editing ? (
        <EInput
          value={D.summary}
          onChange={(v) => set('summary', v)}
          area
          rows={4}
          limit={400}
          counter
        />
      ) : (
        <Text style={styles.bodyText}>{P.summary}</Text>
      )}
      <View style={{ marginTop: 11 }}>
        {editing ? (
          <LinksEditor
            links={D.links as unknown as Record<string, string>}
            set={set}
            eShow={eShow}
          />
        ) : (
          <View style={styles.chipsWrap}>
            {Object.entries(P.links)
              .filter(([, v]) => !!(v && v.trim()))
              .map(([key, v]) => (
                <Touchable
                  key={key}
                  accessibilityLabel={`Open ${key}`}
                  onPress={() => onOpenLink?.(key.charAt(0).toUpperCase() + key.slice(1), v)}
                  style={styles.linkChip}
                >
                  <Icon.link size={10} color={ORANGE.solid} />
                  <Text style={styles.linkChipText} numberOfLines={1}>
                    {v}
                  </Text>
                </Touchable>
              ))}
          </View>
        )}
      </View>
    </PCard>

    <PCard title="Experience" icon={Icon.briefcase}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.experience.map((e, i) => (
            <EditItem key={i} onRemove={() => rmItem('experience', i)}>
              <LabeledInput
                required
                label="Role"
                value={e.role}
                onChange={(v) => set(`experience.${i}.role`, v)}
                error={eShow(`experience.${i}.role`)}
                anchor={`experience.${i}.role`}
                limit={200}
              />
              <View style={styles.twoCol}>
                <Field label="Organisation" flex>
                  <EInput
                    value={e.org}
                    onChange={(v) => set(`experience.${i}.org`, v)}
                    limit={200}
                  />
                </Field>
                <Field label="Location" flex required>
                  <EInput
                    value={e.location}
                    onChange={(v) => set(`experience.${i}.location`, v)}
                    error={eShow(`experience.${i}.location`)}
                    anchor={`experience.${i}.location`}
                    limit={100}
                  />
                </Field>
              </View>
              <Field label="Type" required>
                <MSelect
                  value={e.type || ''}
                  onChange={(v) => set(`experience.${i}.type`, v)}
                  error={eShow(`experience.${i}.type`)}
                  anchor={`experience.${i}.type`}
                  placeholder="Select"
                  options={[
                    'Internship',
                    'Part-Time',
                    'Full-Time',
                    'Freelance',
                    'Apprenticeship',
                    'Research',
                  ]}
                />
              </Field>
              <View style={styles.twoCol}>
                <Field label="From" flex required>
                  <MMonthYear
                    value={e.from}
                    onChange={(v) => set(`experience.${i}.from`, v)}
                    error={eShow(`experience.${i}.from`)}
                    anchor={`experience.${i}.from`}
                    noFuture
                  />
                </Field>
                <Field label="To" flex required>
                  <MMonthYear
                    value={e.to}
                    onChange={(v) => set(`experience.${i}.to`, v)}
                    error={eShow(`experience.${i}.to`)}
                    anchor={`experience.${i}.to`}
                    allowPresent
                    noFuture
                  />
                </Field>
              </View>
              <BulletEditor
                bullets={e.bullets}
                onChange={(bi, v) => set(`experience.${i}.bullets.${bi}`, v)}
                onAdd={() => addItem(`experience.${i}.bullets`, '')}
                onRemove={(bi) => rmItem(`experience.${i}.bullets`, bi)}
                error={eShow(`experience.${i}.bullets`)}
                anchor={`experience.${i}.bullets`}
              />
              <MFile
                file={e.file}
                {...fileFieldHandlers(set, `experience.${i}`, D)}
                label="Offer / completion letter"
              />
            </EditItem>
          ))}
          <AddBtn
            label="Add experience"
            onPress={() =>
              addItem('experience', {
                role: '',
                org: '',
                location: '',
                from: '',
                to: '',
                bullets: [''],
                file: null,
              })
            }
          />
        </View>
      ) : P.experience.length ? (
        P.experience.map((e, i) => {
          const org = joinReal([e.org, e.location], ' · ');
          const period = joinReal([e.from, e.to], ' – ');
          return (
            <View key={i} style={{ marginBottom: i < P.experience.length - 1 ? 14 : 0 }}>
              <Text style={styles.expRole}>{e.role}</Text>
              {org ? <Text style={styles.expOrg}>{org}</Text> : null}
              {period ? <Text style={styles.itemMeta}>{period}</Text> : null}
              {e.bullets.map((b, bi) => (
                <Bullet key={bi} color={ORANGE.solid} text={b} />
              ))}
              {e.file && setDoc ? <DocChip file={e.file} onOpen={setDoc} /> : null}
            </View>
          );
        })
      ) : (
        <EmptyHint text="No experience added yet." />
      )}
    </PCard>

    <PCard title="Projects" icon={Icon.code}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.projects.map((p, i) => (
            <EditItem key={i} onRemove={() => rmItem('projects', i)}>
              <LabeledInput
                required
                label="Name"
                value={p.name}
                onChange={(v) => set(`projects.${i}.name`, v)}
                error={eShow(`projects.${i}.name`)}
                anchor={`projects.${i}.name`}
                limit={200}
              />
              <LabeledInput
                label="Tech"
                value={p.tech}
                onChange={(v) => set(`projects.${i}.tech`, v)}
                limit={200}
              />
              <LabeledInput
                label="Link"
                value={p.link}
                onChange={(v) => set(`projects.${i}.link`, v)}
                error={eShow(`projects.${i}.link`)}
                anchor={`projects.${i}.link`}
                mono
                inputMode="url"
                limit={200}
              />
              <BulletEditor
                bullets={p.bullets}
                onChange={(bi, v) => set(`projects.${i}.bullets.${bi}`, v)}
                onAdd={() => addItem(`projects.${i}.bullets`, '')}
                onRemove={(bi) => rmItem(`projects.${i}.bullets`, bi)}
                error={eShow(`projects.${i}.bullets`)}
                anchor={`projects.${i}.bullets`}
              />
              <MFile
                file={p.file}
                {...fileFieldHandlers(set, `projects.${i}`, D)}
                label="Report / documentation"
              />
            </EditItem>
          ))}
          <AddBtn
            label="Add project"
            tone={TEAL}
            onPress={() =>
              addItem('projects', { name: '', tech: '', link: '', bullets: [''], file: null })
            }
          />
        </View>
      ) : P.projects.length ? (
        P.projects.map((p, i) => (
          <View
            key={i}
            style={[styles.projView, i < P.projects.length - 1 ? styles.projDivider : null]}
          >
            <Text style={styles.itemTitle}>{p.name}</Text>
            {p.tech && p.tech !== '—' ? (
              <Text style={[styles.itemMeta, { marginBottom: 7 }]}>{p.tech}</Text>
            ) : null}
            {p.bullets.map((b, bi) => (
              <Bullet key={bi} color={TEAL.solid} text={b} />
            ))}
            {p.file && setDoc ? <DocChip file={p.file} onOpen={setDoc} /> : null}
          </View>
        ))
      ) : (
        <EmptyHint text="No projects added yet." />
      )}
    </PCard>
  </>
);

// ─────────────────────────────────── SKILLS ──────────────────────────────────
const SkillsTab = ({
  D,
  P,
  editing,
  set,
  addItem,
  rmItem,
  eShow,
  skillCategories,
  skillsByCategory,
}: TabProps & {
  skillCategories: string[];
  skillsByCategory: Record<string, string[]>;
}): JSX.Element => (
  <>
    {(editing ? D : P).skillGroups.map((g, i) => (
      <PCard key={i} title={editing ? undefined : g.category} icon={editing ? undefined : Icon.zap}>
        {editing ? (
          <View style={styles.skillCatRow}>
            <Icon.zap size={14} color={ORANGE.solid} />
            <View style={{ flex: 1 }}>
              <MSelect
                value={g.category}
                // Changing the category clears the group's skills — they belong to a category.
                onChange={(v) => set(`skillGroups.${i}.category`, v)}
                error={eShow(`skillGroups.${i}.category`)}
                anchor={`skillGroups.${i}.category`}
                options={skillCategories}
                placeholder="Select category"
                searchable
              />
            </View>
            <RmBtnInline onPress={() => rmItem('skillGroups', i)} />
          </View>
        ) : null}
        {editing ? (
          <View style={{ gap: 8 }}>
            {g.items.map((sk, si) => (
              <View key={si} style={styles.inlineRow}>
                <View style={{ flex: 1 }}>
                  <MSelect
                    value={sk.name}
                    onChange={(v) => set(`skillGroups.${i}.items.${si}.name`, v)}
                    error={eShow(`skillGroups.${i}.items.${si}.name`)}
                    anchor={`skillGroups.${i}.items.${si}.name`}
                    options={skillsByCategory[g.category] ?? []}
                    placeholder={g.category ? 'Select skill' : 'Pick a category first'}
                    searchable
                  />
                </View>
                <View style={{ width: 140 }}>
                  <MSelect
                    value={sk.level}
                    onChange={(v) => set(`skillGroups.${i}.items.${si}.level`, v)}
                    options={LEVELS}
                    valueColor={lvlColor(sk.level)}
                  />
                </View>
                <RmBtnInline onPress={() => rmItem(`skillGroups.${i}.items`, si)} />
              </View>
            ))}
            <InlineAdd
              label="Add skill"
              onPress={() => addItem(`skillGroups.${i}.items`, { name: '', level: 'Beginner' })}
            />
          </View>
        ) : (
          <View style={{ gap: 11 }}>
            {g.items.map((sk, si) => (
              <View key={si}>
                <View style={styles.skillHead}>
                  <Text style={styles.skillName}>{sk.name}</Text>
                  <Text style={[styles.skillLevel, { color: lvlColor(sk.level) }]}>{sk.level}</Text>
                </View>
                <Bar
                  value={SKILL_LEVEL[sk.level] ?? 35}
                  color={lvlColor(sk.level)}
                  height={6}
                  track={T.surfaceAlt}
                />
              </View>
            ))}
          </View>
        )}
      </PCard>
    ))}
    {!editing && !P.skillGroups.length ? (
      <PCard title="Skills" icon={Icon.zap}>
        <EmptyHint text="No skills added yet." />
      </PCard>
    ) : null}
    {editing ? (
      <AddBtn
        label="Add a skill category"
        onPress={() =>
          addItem('skillGroups', {
            category: '',
            items: [{ name: '', level: 'Beginner' }],
          })
        }
      />
    ) : null}
  </>
);

// ──────────────────────────────── ACHIEVEMENTS ───────────────────────────────
const AwardsTab = ({
  P,
  D,
  editing,
  set,
  addItem,
  rmItem,
  eShow,
  setDoc,
}: TabProps): JSX.Element => (
  <>
    <PCard title="Level & XP" icon={Icon.trophy}>
      <View style={styles.xpRow}>
        <Ring
          value={Math.round((P.achievements.xp / P.achievements.xpNext) * 100)}
          size={58}
          stroke={7}
          color={ORANGE.solid}
          track={T.surfaceAlt}
        >
          <Text style={styles.xpRingText}>L{P.achievements.level}</Text>
        </Ring>
        <View style={{ flex: 1 }}>
          <Text style={styles.xpText}>
            {P.achievements.xp} / {P.achievements.xpNext} XP
          </Text>
          <View style={[styles.chipsWrap, { marginTop: 6 }]}>
            <Text style={[styles.softChip, { fontFamily: FONTS.mono }]}>
              🔥 {P.achievements.streak}d streak
            </Text>
            <Text
              style={[
                styles.softChip,
                { backgroundColor: TEAL.soft, color: TEAL.ink, fontFamily: FONTS.mono },
              ]}
            >
              🥇 {P.achievements.badges} badges
            </Text>
          </View>
        </View>
      </View>
    </PCard>

    <PCard title="Awards" icon={Icon.award}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.achievements.awards.map((a, i) => (
            <EditItem key={i} onRemove={() => rmItem('achievements.awards', i)}>
              <LabeledInput
                required
                label="Title"
                value={a.title}
                onChange={(v) => set(`achievements.awards.${i}.title`, v)}
                error={eShow(`awards.${i}.title`)}
                anchor={`awards.${i}.title`}
                limit={200}
              />
              <LabeledInput
                required
                label="Awarding body"
                value={a.org}
                onChange={(v) => set(`achievements.awards.${i}.org`, v)}
                error={eShow(`awards.${i}.org`)}
                anchor={`awards.${i}.org`}
                limit={200}
              />
              <View style={styles.twoCol}>
                <Field label="Level" flex required>
                  <MSelect
                    value={a.level || ''}
                    onChange={(v) => set(`achievements.awards.${i}.level`, v)}
                    error={eShow(`awards.${i}.level`)}
                    anchor={`awards.${i}.level`}
                    placeholder="Select"
                    options={[
                      'School',
                      'District',
                      'State',
                      'National',
                      'International',
                      'University',
                      'College',
                    ]}
                  />
                </Field>
                <Field label="Category" flex required>
                  <MSelect
                    value={a.category || ''}
                    onChange={(v) => set(`achievements.awards.${i}.category`, v)}
                    error={eShow(`awards.${i}.category`)}
                    anchor={`awards.${i}.category`}
                    placeholder="Select"
                    options={['Technical', 'Academic', 'Cultural', 'Sports', 'Social', 'Other']}
                  />
                </Field>
              </View>
              <Field label="Year" required>
                <MSelect
                  value={a.year || ''}
                  onChange={(v) => set(`achievements.awards.${i}.year`, v)}
                  error={eShow(`awards.${i}.year`)}
                  anchor={`awards.${i}.year`}
                  options={awardYears()}
                />
              </Field>
              <LabeledInput
                label="Description"
                value={a.desc}
                onChange={(v) => set(`achievements.awards.${i}.desc`, v)}
                area
                limit={400}
                counter
              />
              <MFile
                file={a.file}
                {...fileFieldHandlers(set, `achievements.awards.${i}`, D)}
                label="Certificate"
              />
            </EditItem>
          ))}
          <AddBtn
            label="Add award"
            onPress={() =>
              addItem('achievements.awards', {
                title: '',
                org: '',
                level: '',
                category: '',
                year: '',
                desc: '',
                file: null,
              })
            }
          />
        </View>
      ) : P.achievements.awards.length ? (
        P.achievements.awards.map((a, i) => (
          <View
            key={i}
            style={[
              styles.projView,
              i < P.achievements.awards.length - 1 ? styles.projDivider : null,
            ]}
          >
            <View style={styles.rowWrap}>
              <Text style={[styles.itemTitle, { flex: 1 }]}>{a.title}</Text>
              {a.level && a.level !== '—' ? (
                <Badge text={a.level} fg={ORANGE.ink} bg={ORANGE.soft} />
              ) : null}
            </View>
            {joinReal([a.org, a.year], ' · ') ? (
              <Text style={styles.itemMeta}>{joinReal([a.org, a.year], ' · ')}</Text>
            ) : null}
            {a.desc && a.desc !== '—' ? (
              <Text style={[styles.bodyText, { marginTop: 5 }]}>{a.desc}</Text>
            ) : null}
            {a.file && setDoc ? <DocChip file={a.file} onOpen={setDoc} /> : null}
          </View>
        ))
      ) : (
        <EmptyHint text="No awards added yet." />
      )}
    </PCard>

    <PCard title="Certifications" icon={Icon.award}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.achievements.certifications.map((c, i) => (
            <EditItem key={i} onRemove={() => rmItem('achievements.certifications', i)}>
              <LabeledInput
                required
                label="Name"
                value={c.name}
                onChange={(v) => set(`achievements.certifications.${i}.name`, v)}
                error={eShow(`certs.${i}.name`)}
                anchor={`certs.${i}.name`}
                limit={200}
              />
              <LabeledInput
                required
                label="Issuing organisation"
                value={c.issuer}
                onChange={(v) => set(`achievements.certifications.${i}.issuer`, v)}
                error={eShow(`certs.${i}.issuer`)}
                anchor={`certs.${i}.issuer`}
                limit={200}
              />
              <View style={styles.twoCol}>
                <Field label="Result" flex>
                  <EInput
                    value={c.score}
                    onChange={(v) => set(`achievements.certifications.${i}.score`, v)}
                    limit={100}
                  />
                </Field>
                <Field label="When" flex required>
                  <MMonthYear
                    value={c.when}
                    onChange={(v) => set(`achievements.certifications.${i}.when`, v)}
                    error={eShow(`certs.${i}.when`)}
                    anchor={`certs.${i}.when`}
                    noFuture
                  />
                </Field>
              </View>
              <MFile
                file={c.file}
                {...fileFieldHandlers(set, `achievements.certifications.${i}`, D)}
                label="Certificate"
              />
            </EditItem>
          ))}
          <AddBtn
            label="Add certification"
            tone={TEAL}
            onPress={() =>
              addItem('achievements.certifications', {
                name: '',
                issuer: '',
                when: '',
                score: 'Certified',
                file: null,
              })
            }
          />
        </View>
      ) : P.achievements.certifications.length ? (
        P.achievements.certifications.map((c, i) => (
          <View
            key={i}
            style={[
              styles.certRow,
              i < P.achievements.certifications.length - 1 ? styles.certDivider : null,
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.skillName}>{c.name}</Text>
                {joinReal([c.issuer, c.when], ' · ') ? (
                  <Text style={styles.itemMeta}>{joinReal([c.issuer, c.when], ' · ')}</Text>
                ) : null}
              </View>
              {c.score && c.score !== '—' ? (
                <Text
                  style={[
                    styles.statusChip,
                    { color: ST.success, backgroundColor: ST.successSoft },
                  ]}
                >
                  {c.score}
                </Text>
              ) : null}
            </View>
            {c.file && setDoc ? <DocChip file={c.file} onOpen={setDoc} /> : null}
          </View>
        ))
      ) : (
        <EmptyHint text="No certifications added yet." />
      )}
    </PCard>

    <PCard title="Activities & clubs" icon={Icon.users}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.achievements.activities.map((a: Activity, i) => (
            <EditItem key={i} onRemove={() => rmItem('achievements.activities', i)}>
              <LabeledInput
                required
                label="Club / activity"
                value={a.name}
                onChange={(v) => set(`achievements.activities.${i}.name`, v)}
                error={eShow(`act.${i}.name`)}
                anchor={`act.${i}.name`}
                placeholder="e.g. Competitive Coding Club"
                limit={200}
              />
              <View style={styles.twoCol}>
                <Field label="Role" flex required>
                  <EInput
                    value={a.role}
                    onChange={(v) => set(`achievements.activities.${i}.role`, v)}
                    error={eShow(`act.${i}.role`)}
                    anchor={`act.${i}.role`}
                    placeholder="Lead / Member"
                    limit={100}
                  />
                </Field>
                <Field label="Organisation" flex required>
                  <EInput
                    value={a.org}
                    onChange={(v) => set(`achievements.activities.${i}.org`, v)}
                    error={eShow(`act.${i}.org`)}
                    anchor={`act.${i}.org`}
                    limit={200}
                  />
                </Field>
              </View>
              <View style={styles.twoCol}>
                <Field label="From" flex required>
                  <MMonthYear
                    value={a.from}
                    onChange={(v) => set(`achievements.activities.${i}.from`, v)}
                    error={eShow(`achievements.activities.${i}.from`)}
                    anchor={`achievements.activities.${i}.from`}
                    noFuture
                  />
                </Field>
                <Field label="To" flex required>
                  <MMonthYear
                    value={a.to}
                    onChange={(v) => set(`achievements.activities.${i}.to`, v)}
                    error={eShow(`achievements.activities.${i}.to`)}
                    anchor={`achievements.activities.${i}.to`}
                    allowPresent
                    noFuture
                  />
                </Field>
              </View>
              <LabeledInput
                required
                label="What you did"
                value={a.desc}
                onChange={(v) => set(`achievements.activities.${i}.desc`, v)}
                error={eShow(`act.${i}.desc`)}
                anchor={`act.${i}.desc`}
                area
                limit={400}
                counter
              />
              <MFile
                file={a.file}
                {...fileFieldHandlers(set, `achievements.activities.${i}`, D)}
                label="Proof / certificate"
              />
            </EditItem>
          ))}
          <AddBtn
            label="Add activity"
            onPress={() =>
              addItem('achievements.activities', {
                name: '',
                role: '',
                org: '',
                from: '',
                to: '',
                current: false,
                desc: '',
                file: null,
              })
            }
          />
        </View>
      ) : P.achievements.activities.length ? (
        <View style={{ gap: 12 }}>
          {P.achievements.activities.map((a, i) => {
            const isCur = a.current || a.to === 'Present';
            return (
              <View
                key={i}
                style={[
                  styles.activityRow,
                  i < P.achievements.activities.length - 1 ? styles.certDivider : null,
                ]}
              >
                <View
                  style={[
                    styles.activityIcon,
                    { backgroundColor: isCur ? TEAL.soft : T.surfaceAlt },
                  ]}
                >
                  <Icon.users size={14} color={isCur ? TEAL.solid : T.mutedSoft} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.rowWrap}>
                    <Text style={styles.itemTitle}>{a.name}</Text>
                    {a.role && a.role !== '—' ? (
                      <Badge text={a.role} fg={TEAL.ink} bg={TEAL.soft} />
                    ) : null}
                  </View>
                  {a.org && a.org !== '—' ? (
                    <Text style={[styles.itemDetail, { marginTop: 2 }]}>{a.org}</Text>
                  ) : null}
                  {joinReal([a.from, a.to], ' – ') ? (
                    <Text style={styles.itemMeta}>{joinReal([a.from, a.to], ' – ')}</Text>
                  ) : null}
                  {a.desc && a.desc !== '—' ? (
                    <Text style={[styles.bodyText, { marginTop: 5 }]}>{a.desc}</Text>
                  ) : null}
                  {a.file && setDoc ? <DocChip file={a.file} onOpen={setDoc} /> : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <EmptyHint text="No activities added yet." />
      )}
    </PCard>
  </>
);

// ─────────────────────────────────── ADMIN ───────────────────────────────────
const AdminTab = ({
  P,
  onUploadDocument,
  uploading,
  setDoc,
}: {
  P: StudentProfile;
  onUploadDocument: () => void;
  uploading?: boolean;
  setDoc?: (f: string) => void;
}): JSX.Element => {
  // No API for these yet — show a card only when it actually has data (auto-appears once
  // the backend provides it). Documents always shows (it has a working API).
  const real = (v?: string): boolean => !!v && v !== '—';
  const hasFees =
    P.fees.totalAnnual > 0 || P.fees.paid > 0 || P.fees.due > 0 || P.fees.history.length > 0;
  const hasHostel =
    P.hostel.resident ||
    !!P.hostel.boardingPlace ||
    [P.hostel.block, P.hostel.room, P.hostel.warden, P.hostel.type, P.hostel.mess].some(real);
  const hasLibrary =
    P.library.booksOut > 0 ||
    P.library.maxBooks > 0 ||
    P.library.dues > 0 ||
    P.library.issued.length > 0;
  const hasPlacement = real(P.placement.status) || P.placement.internships > 0;
  return (
    <>
      {hasFees ? (
        <PCard title="Fees" icon={Icon.grid} locked>
          <View style={styles.feeHead}>
            <Ring
              value={Math.round((P.fees.paid / P.fees.totalAnnual) * 100)}
              size={54}
              stroke={6}
              color={ORANGE.solid}
              track={T.surfaceAlt}
            >
              <Text style={styles.feeRingText}>
                {Math.round((P.fees.paid / P.fees.totalAnnual) * 100)}%
              </Text>
            </Ring>
            <View style={{ flex: 1 }}>
              <Text style={styles.skillName}>{P.fees.status}</Text>
              <Text style={[styles.itemMeta, { fontFamily: FONTS.mono }]}>
                <Text style={{ color: T.muted }}>
                  {inr(P.fees.paid)} paid · {inr(P.fees.due)} due
                </Text>
              </Text>
              <Text style={styles.feeDue}>Due {P.fees.dueDate}</Text>
            </View>
          </View>
          {P.fees.history.map((h, i) => (
            <View key={i} style={styles.feeRow}>
              <View>
                <Text style={styles.feeTerm}>{h.term}</Text>
                <Text style={styles.feeDate}>{h.date}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.feeAmount}>{inr(h.amount)}</Text>
                <Text
                  style={[
                    styles.feeStatus,
                    { color: h.status === 'paid' ? ST.success : ST.warning },
                  ]}
                >
                  {h.status}
                </Text>
              </View>
            </View>
          ))}
        </PCard>
      ) : null}

      {hasHostel ? (
        <PCard title="Hostel" icon={Icon.home} locked>
          <PRow label="Block / room" value={`${P.hostel.block} · ${P.hostel.room}`} />
          <PRow label="Type" value={P.hostel.type} />
          <PRow label="Warden" value={P.hostel.warden} />
          <PRow label="Mess" value={P.hostel.mess} />
        </PCard>
      ) : null}

      {hasLibrary ? (
        <PCard title="Library" icon={Icon.book} locked>
          <View style={[styles.statTriple, { marginBottom: 11 }]}>
            {[
              { v: `${P.library.booksOut}/${P.library.maxBooks}`, l: 'Books out' },
              { v: inr(P.library.dues), l: 'Dues' },
            ].map((s) => (
              <View key={s.l} style={styles.statBox}>
                <Text style={styles.statBoxV}>{s.v}</Text>
                <Text style={styles.statBoxL}>{s.l}</Text>
              </View>
            ))}
          </View>
          {P.library.issued.map((b, i) => (
            <View key={i} style={styles.bookRow}>
              <Icon.book size={14} color={b.overdue ? ST.danger : T.muted} />
              <View style={{ flex: 1 }}>
                <Text style={styles.bookTitle} numberOfLines={1}>
                  {b.title}
                </Text>
                <Text style={[styles.bookDue, { color: b.overdue ? ST.danger : T.mutedSoft }]}>
                  Due {b.due}
                  {b.overdue ? ' · overdue' : ''}
                </Text>
              </View>
            </View>
          ))}
        </PCard>
      ) : null}

      <PCard title="Documents" icon={Icon.docs}>
        {P.documents.length ? (
          P.documents.map((d, i) => (
            <View
              key={i}
              style={[styles.docRow, i < P.documents.length - 1 ? styles.certDivider : null]}
            >
              <View style={styles.docIcon}>
                <Icon.docs size={14} color={T.muted} />
              </View>
              <Text style={styles.docName} numberOfLines={1}>
                {d.name}
              </Text>
              {d.verified ? (
                <View style={styles.verifiedPill}>
                  <Icon.check size={9} color={ST.success} />
                  <Text style={styles.verifiedText}>Verified</Text>
                </View>
              ) : (
                <Text style={styles.awaitingPill}>Awaiting</Text>
              )}
              {d.file ? (
                <Touchable
                  accessibilityLabel={`View ${d.name}`}
                  onPress={() => setDoc?.(d.file!)}
                  style={styles.docActBtn}
                >
                  <Icon.docs size={15} color={T.muted} />
                </Touchable>
              ) : null}
            </View>
          ))
        ) : (
          <EmptyHint text="No documents added yet." />
        )}
        <Touchable
          accessibilityLabel="Upload a document"
          onPress={uploading ? () => {} : onUploadDocument}
          style={[styles.uploadDocBtn, uploading ? { opacity: 0.6 } : null]}
        >
          <Icon.plus size={13} color={T.muted} />
          <Text style={styles.uploadDocText}>
            {uploading ? 'Uploading…' : 'Upload a document (PDF only)'}
          </Text>
        </Touchable>
        <Text style={styles.docHint}>
          Upload certificates and records (PDF only). Files upload immediately — no need to click
          Save. Documents are reviewed by the institution before they&apos;re marked verified.
        </Text>
      </PCard>

      {hasPlacement ? (
        <PCard title="Placement" icon={Icon.briefcase}>
          <PRow label="Status" value={P.placement.status} />
          <PRow label="Internships" value={P.placement.internships} mono />
          <PRow label="CGPA criteria" value={P.placement.cgpaMet ? 'Met' : 'Not met'} />
        </PCard>
      ) : null}
    </>
  );
};

// ──────────────────────────── small inline helpers ───────────────────────────
const awardYears = (): string[] => {
  const ys = [''];
  const cy = new Date().getFullYear();
  for (let y = cy; y >= 1990; y--) ys.push(String(y));
  return ys;
};

// A red asterisk appended to a label to mark a mandatory field.
const Req = (): JSX.Element => <Text style={styles.reqStar}> *</Text>;
const Field = ({
  label,
  children,
  flex,
  required,
}: {
  label: string;
  children: ReactNode;
  flex?: boolean;
  required?: boolean;
}): JSX.Element => (
  <View style={[styles.field, flex ? { flex: 1 } : null]}>
    <Text style={styles.subLabel}>
      {label}
      {required ? <Req /> : null}
    </Text>
    {children}
  </View>
);
// Inline edit row: label on the LEFT, control on the RIGHT (1:1 with the HTML's
// blood-group / nationality / personal-email / phone edit rows). `top` aligns the
// label to the first line for controls that have a trailing badge (re-verify).
const InlineField = ({
  label,
  children,
  top,
  required,
}: {
  label: string;
  children: ReactNode;
  top?: boolean;
  required?: boolean;
}): JSX.Element => (
  <View style={[styles.inlineField, top ? { alignItems: 'flex-start' } : null]}>
    <Text style={[styles.inlineFieldLabel, top ? { paddingTop: 9 } : null]}>
      {label}
      {required ? <Req /> : null}
    </Text>
    <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
  </View>
);
const LabeledInput = ({
  label,
  value,
  onChange,
  error,
  mono,
  area,
  inputMode,
  placeholder,
  maxLength,
  limit,
  counter,
  anchor,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  mono?: boolean;
  area?: boolean;
  inputMode?: 'numeric' | 'email' | 'url';
  placeholder?: string;
  maxLength?: number;
  limit?: number;
  counter?: boolean;
  anchor?: string;
  required?: boolean;
}): JSX.Element => (
  <View>
    <ELabel required={required}>{label}</ELabel>
    <EInput
      value={value}
      onChange={onChange}
      error={error}
      mono={mono}
      area={area}
      rows={2}
      inputMode={inputMode}
      placeholder={placeholder}
      maxLength={maxLength}
      limit={limit}
      counter={counter}
      anchor={anchor}
    />
  </View>
);
const Badge = ({ text, fg, bg }: { text: string; fg: string; bg: string }): JSX.Element => (
  <Text style={[styles.badge, { color: fg, backgroundColor: bg }]}>{text.toUpperCase()}</Text>
);
const Bullet = ({ color, text }: { color: string; text: string }): JSX.Element => (
  <View style={styles.bulletRow}>
    <Text style={[styles.bulletDot, { color }]}>•</Text>
    <Text style={styles.bulletText}>{text}</Text>
  </View>
);
const ReVerify = (): JSX.Element => (
  <View style={styles.reVerify}>
    <Icon.shield size={10} color={ST.warning} />
    <Text style={styles.reVerifyText}>Re-verify after save</Text>
  </View>
);
const RmBtnInline = ({ onPress }: { onPress: () => void }): JSX.Element => (
  <Touchable accessibilityLabel="Remove" onPress={onPress} style={styles.rmInline}>
    <Icon.x size={13} color={ST.danger} />
  </Touchable>
);
const InlineAdd = ({ label, onPress }: { label: string; onPress: () => void }): JSX.Element => (
  <Touchable accessibilityLabel={label} onPress={onPress} style={styles.inlineAdd}>
    <Icon.plus size={11} color={ORANGE.solid} />
    <Text style={styles.inlineAddText}>{label}</Text>
  </Touchable>
);
const BulletEditor = ({
  bullets,
  onChange,
  onAdd,
  onRemove,
  error,
  anchor,
}: {
  bullets: string[];
  onChange: (i: number, v: string) => void;
  onAdd: () => void;
  onRemove: (i: number) => void;
  error?: string | null;
  /** Validation-path key so Save can scroll to the highlights when it's the first error. */
  anchor?: string;
}): JSX.Element => {
  const anchorRef = useAnchor(anchor);
  return (
    <View ref={anchorRef}>
      <ELabel required>Highlights</ELabel>
      <View style={{ gap: 6 }}>
        {bullets.map((b, bi) => (
          <View key={bi} style={styles.bulletEditRow}>
            <View style={{ flex: 1 }}>
              <EInput
                value={b}
                onChange={(v) => onChange(bi, v)}
                area
                rows={2}
                limit={400}
                counter
              />
            </View>
            <RmBtnInline onPress={() => onRemove(bi)} />
          </View>
        ))}
        <InlineAdd label="Add highlight" onPress={onAdd} />
        {error ? <Text style={styles.bulletErr}>{error}</Text> : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  flex1: { flex: 1 },
  // Solid fallback = the gradient's top colour, so there's no white flash before
  // the SVG <HeroBg> paints (it needs an onLayout measurement first).
  hero: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    overflow: 'hidden',
    backgroundColor: HERO_GRADIENT[0],
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  // Prototype: Instrument Serif @700. Instrument Serif ships no bold cut anywhere, so
  // for a genuinely BOLD serif we use each platform's built-in serif (iOS Georgia-Bold,
  // Hero title — Instrument Serif (brand serif), faux-bolded to match the HTML, which
  // renders font-weight:700 on a family that has no bold cut. iOS can't synthesize
  // bold for a custom font, so we thicken the strokes with a same-color text shadow.
  heroTitle: {
    flex: 1,
    fontSize: 19,
    fontFamily: FONTS.serif,
    color: '#fff',
    textShadowColor: '#fff',
    textShadowOffset: { width: 0.8, height: 0 },
    textShadowRadius: 1.4,
  },
  heroActions: { flexDirection: 'row', gap: 7 },
  heroBtnGhost: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBtnSolid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#fff',
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 9,
  },
  heroBtnSolidText: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: ORANGE.ink },
  heroBtnOutline: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBtnOutlineText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: '#fff' },
  heroIdRow: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  heroAvatarTap: { position: 'relative' },
  heroAvatarBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: ORANGE.solid,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.92)',
  },
  heroName: { fontSize: 19, fontFamily: FONTS.sansBold, color: '#fff' },
  heroSub: { fontSize: 12, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.92)', marginTop: 2 },
  heroPills: { flexDirection: 'row', gap: 6, marginTop: 7, flexWrap: 'wrap' },
  heroPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  heroPillText: { fontSize: 9.5, fontFamily: FONTS.monoBold, color: '#fff' },
  heroStats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  heroStat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  heroStatV: { fontSize: 15, fontFamily: FONTS.monoBold, color: '#fff' },
  heroStatL: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: 'rgba(255,255,255,0.85)',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginTop: 2,
  },
  tabBarWrap: { backgroundColor: T.surface, borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  tabBar: { gap: 6, paddingHorizontal: 16, paddingVertical: 9 },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  tabText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  body: { padding: 16, gap: 13 },
  subLabel: {
    fontSize: 11,
    color: T.mutedSoft,
    fontFamily: FONTS.mono,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 6,
  },
  reqStar: { color: ST.danger },
  emptyHint: { fontSize: 12.5, color: T.mutedSoft, paddingVertical: 6 },
  field: { paddingVertical: 8, gap: 0, borderBottomWidth: 0 },
  inlineField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  inlineFieldLabel: {
    width: 104,
    fontSize: 11.5,
    color: T.mutedSoft,
    fontFamily: FONTS.mono,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  inlineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  softChip: {
    fontSize: 11,
    color: ORANGE.ink,
    backgroundColor: ORANGE.soft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  bodyText: { fontSize: 12.5, color: T.muted, lineHeight: 19 },
  videoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    padding: 10,
  },
  videoIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: ORANGE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoName: { flex: 1, fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  videoPlay: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoEmpty: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.line,
    borderRadius: 11,
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  videoEmptyText: { fontSize: 12, color: T.mutedSoft, textAlign: 'center' },
  videoAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    backgroundColor: ORANGE.solid,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 9,
  },
  videoAddText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: inkOn(ORANGE.solid) },
  verifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  verifyRowLabel: {
    fontSize: 11.5,
    color: T.mutedSoft,
    width: 90,
    fontFamily: FONTS.mono,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  verifyRowValue: {
    flex: 1,
    fontSize: 13,
    color: T.ink,
    fontFamily: FONTS.sansMedium,
    textAlign: 'right',
  },
  guardianEdit: { paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: T.lineSoft, gap: 7 },
  guardianEditHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  guardianRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  guardianName: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  guardianMeta: { fontSize: 11, color: T.ink, fontFamily: FONTS.mono, marginTop: 2 },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  callBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tinyMuted: { fontSize: 10.5, color: T.mutedSoft, fontFamily: FONTS.mono },
  statTriple: { flexDirection: 'row', gap: 10, marginBottom: 13 },
  statBox: {
    flex: 1,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statBoxV: { fontSize: 15, fontFamily: FONTS.monoBold, color: T.ink },
  statBoxL: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  chartLabel: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 9,
  },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 7, height: 88 },
  chartCol: { flex: 1, alignItems: 'center', gap: 4 },
  chartVal: { fontSize: 9.5, fontFamily: FONTS.monoBold },
  chartTick: { fontSize: 8, fontFamily: FONTS.mono, color: T.mutedSoft },
  statusChip: {
    fontSize: 10.5,
    fontFamily: FONTS.sansSemibold,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  timelineRow: { flexDirection: 'row', gap: 11 },
  timelineRail: { alignItems: 'center', width: 11 },
  timelineDot: { width: 11, height: 11, borderRadius: 6, marginTop: 3 },
  timelineLine: { flex: 1, width: 2, backgroundColor: T.line, marginTop: 2 },
  itemTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  itemDetail: { fontSize: 12, color: T.muted },
  itemMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft, marginTop: 2 },
  twoCol: { flexDirection: 'row', gap: 8 },
  linkEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linkKey: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    width: 62,
    textTransform: 'capitalize',
  },
  linkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ORANGE.soft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  linkChipText: { fontSize: 11, fontFamily: FONTS.mono, color: ORANGE.ink, maxWidth: 220 },
  expRole: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  expOrg: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: ORANGE.ink },
  bulletRow: { flexDirection: 'row', gap: 7, marginTop: 4 },
  bulletDot: { fontSize: 12.5 },
  bulletText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  bulletEditRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  bulletErr: { fontSize: 10.5, color: ST.danger, marginTop: 3 },
  projView: {},
  projDivider: {
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    marginBottom: 12,
  },
  skillCatRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 11 },
  skillHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  skillName: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  skillLevel: { fontSize: 11, fontFamily: FONTS.monoBold },
  inlineAdd: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  inlineAddText: { fontSize: 11.5, fontFamily: FONTS.sansSemibold, color: ORANGE.ink },
  rmInline: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  xpRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  xpRingText: { fontSize: 13, fontFamily: FONTS.monoBold, color: T.ink },
  xpText: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  certRow: { paddingVertical: 8 },
  certDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  activityRow: { flexDirection: 'row', gap: 11, paddingBottom: 12 },
  activityIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
    letterSpacing: 0.3,
  },
  reVerify: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 5,
    backgroundColor: ST.warningSoft,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  reVerifyText: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: ST.warning,
    textTransform: 'uppercase',
  },
  feeHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  feeRingText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.ink },
  feeDue: { fontSize: 10.5, color: ST.warning, marginTop: 2 },
  feeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  feeTerm: { fontSize: 12.5, color: T.ink },
  feeDate: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  feeAmount: { fontSize: 12.5, fontFamily: FONTS.monoBold, color: T.ink },
  feeStatus: { fontSize: 9, fontFamily: FONTS.monoBold, textTransform: 'uppercase', marginTop: 5 },
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  bookTitle: { fontSize: 12, color: T.ink },
  bookDue: { fontSize: 10, fontFamily: FONTS.mono },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  uploadDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 11,
    paddingVertical: 11,
  },
  uploadDocText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  docHint: {
    fontSize: 11,
    fontFamily: FONTS.sans,
    color: T.mutedSoft,
    lineHeight: 16,
    marginTop: 9,
  },
  docIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docName: { flex: 1, fontSize: 13, color: T.ink },
  docActBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ST.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  verifiedText: { fontSize: 9.5, fontFamily: FONTS.monoBold, color: ST.success },
  awaitingPill: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    color: ST.warning,
    backgroundColor: ST.warningSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
});
