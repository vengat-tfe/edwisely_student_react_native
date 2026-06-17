// Student profile — 1:1 with the prototype's ProfileScreen. Orange/plum hero,
// 6 tabs (Basic/Education/Work/Skills/Achievements/Admin), view↔edit with live
// validation, OTP re-verify, document preview and the résumé builder.
//
// Full-bleed layout (own safe-area handling + scroll body) to match the sibling
// prototype modules (dashboard/challenges), which do not use <Screen> for their
// edge-to-edge hero.
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import * as DocumentPicker from 'expo-document-picker';

import { Skeleton, Touchable } from '@core/components';
import { showToast } from '@core/utils';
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
} from '../components';
import { INITIAL_RESUMES } from '../data/profile';
import { useProfile, useSaveProfile } from '../hooks/useProfile';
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
import type { Activity, ResumeEntry, StudentProfile } from '../types';
import { MVAL, mDigits10, mFmtPhone } from '../validation';

type TabKey = 'basic' | 'education' | 'work' | 'skills' | 'awards' | 'admin';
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
  const { data } = useProfile();
  const session = useAppSelector(selectAuthProfile); // name + roll available pre-fetch
  const saveMut = useSaveProfile();

  const [P, setP] = useState<StudentProfile | null>(null);
  const [orig, setOrig] = useState<StudentProfile | null>(null);
  useEffect(() => {
    if (data && !P) {
      setP(data);
      setOrig(data);
    }
  }, [data, P]);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<StudentProfile | null>(null);
  const [triedSave, setTriedSave] = useState(false);
  const [tab, setTab] = useState<TabKey>('basic');
  const [resume, setResume] = useState(false);
  const [doc, setDoc] = useState<string | null>(null);
  const [otp, setOtp] = useState<{
    field: 'personalEmail' | 'phone';
    channel: 'sms' | 'email';
    target: string;
  } | null>(null);
  const [resumes, setResumes] = useState<ResumeEntry[]>(INITIAL_RESUMES);
  const [heroSize, setHeroSize] = useState({ w: 0, h: 0 });

  const onBack = (): void => {
    const parent = navigation.getParent();
    if (parent) parent.goBack();
    else navigation.goBack();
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
    const d = clone(P);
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
    setEditing(true);
  };

  // ── live validation across editable fields (parity with prototype) ──
  const errs = useMemo<Record<string, string>>(() => {
    const e: Record<string, string> = {};
    if (!editing || !draft) return e;
    const add = (k: string, msg: string | null): void => {
      if (msg) e[k] = msg;
    };
    add('contact.personalEmail', MVAL.emailOpt(draft.contact.personalEmail));
    add('contact.phone', MVAL.phone(draft.contact.phone));
    add('personal.nationality', MVAL.required(draft.personal.nationality));
    (Object.keys(draft.links) as (keyof typeof draft.links)[]).forEach((k) =>
      add('links.' + k, MVAL.url(draft.links[k])),
    );
    draft.guardians.forEach((g, i) => {
      add(`guardians.${i}.name`, MVAL.required(g.name));
      add(`guardians.${i}.phone`, MVAL.phoneOpt(g.phone));
    });
    draft.education.forEach((ed, i) => {
      add(`education.${i}.institution`, MVAL.required(ed.institution));
      add(`education.${i}.detail`, MVAL.required(ed.detail));
    });
    draft.experience.forEach((ex, i) => {
      add(`experience.${i}.role`, MVAL.required(ex.role));
      add(`experience.${i}.org`, MVAL.required(ex.org));
    });
    draft.projects.forEach((p, i) => {
      add(`projects.${i}.name`, MVAL.required(p.name));
      add(`projects.${i}.link`, MVAL.url(p.link));
    });
    draft.skillGroups.forEach((grp, gi) => {
      add(`skillGroups.${gi}.category`, MVAL.required(grp.category));
      grp.items.forEach((sk, si) =>
        add(`skillGroups.${gi}.items.${si}.name`, MVAL.required(sk.name)),
      );
    });
    draft.achievements.awards.forEach((a, i) => {
      add(`awards.${i}.title`, MVAL.required(a.title));
      add(`awards.${i}.year`, MVAL.year(a.year));
    });
    draft.achievements.certifications.forEach((c, i) =>
      add(`certs.${i}.name`, MVAL.required(c.name)),
    );
    draft.achievements.activities.forEach((a, i) => add(`act.${i}.name`, MVAL.required(a.name)));
    return e;
  }, [editing, draft]);
  const errCount = Object.keys(errs).length;
  const eShow = (k: string): string | null => (triedSave ? (errs[k] ?? null) : null);

  const save = (): void => {
    if (!draft || !P) return;
    if (errCount > 0) {
      setTriedSave(true);
      return;
    }
    const np = clone(draft);
    if (String(np.contact.personalEmail || '') !== String(P.contact.personalEmail || ''))
      np.contact.personalEmailVerified = false;
    if (mDigits10(np.contact.phone) !== mDigits10(P.contact.phone))
      np.contact.phoneVerified = false;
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
    setP(np);
    setEditing(false);
    setTriedSave(false);
    saveMut.mutate(np);
  };
  const cancel = (): void => {
    setEditing(false);
    setTriedSave(false);
  };

  const verifyField = (field: 'personalEmail' | 'phone', channel: 'sms' | 'email'): void => {
    if (!P) return;
    setOtp({ field, channel, target: P.contact[field] });
  };
  const onVerified = (): void => {
    if (!otp) return;
    const f = otp.field;
    setP((p) => (p ? { ...p, contact: { ...p.contact, [`${f}Verified`]: true } } : p));
    setOtp(null);
  };

  const pendingFor = (path: string): boolean =>
    !!P &&
    !!orig &&
    APPROVAL.has(path) &&
    JSON.stringify(getPath(P, path)) !== JSON.stringify(getPath(orig, path));

  // INITIAL load: keep the REAL static chrome (back, "Your profile", Résumé/Edit)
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
                <Text style={styles.heroBtnSolidText}>Résumé</Text>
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
  const heroStats = [
    { v: String(ac.cgpa), l: 'CGPA' },
    { v: '#' + ac.classRank, l: 'Rank' },
    { v: P.attendance ? P.attendance.overall + '%' : '86%', l: 'Attend' },
    { v: String(ac.creditsEarned), l: 'Credits' },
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
              <Touchable accessibilityLabel="Save" onPress={save} style={styles.heroBtnSolid}>
                <Icon.check size={13} color={ORANGE.ink} />
                <Text style={styles.heroBtnSolidText}>Save</Text>
              </Touchable>
              <Touchable accessibilityLabel="Cancel" onPress={cancel} style={styles.heroBtnOutline}>
                <Text style={styles.heroBtnOutlineText}>Cancel</Text>
              </Touchable>
            </View>
          ) : (
            <View style={styles.heroActions}>
              <Touchable
                accessibilityLabel="Build résumé"
                onPress={() => setResume(true)}
                style={styles.heroBtnSolid}
              >
                <Icon.arrowDown size={13} color={ORANGE.ink} />
                <Text style={styles.heroBtnSolidText}>Résumé</Text>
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
          <Avatar initials={id.avatar} size={58} color="rgba(255,255,255,0.22)" />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroName}>{id.name}</Text>
            <Text style={styles.heroSub}>
              {id.roll} · {id.program} {id.branch.split(' ')[0]}
            </Text>
            <View style={styles.heroPills}>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>
                  Sem {id.semester} · Sec {id.section}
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

      {editing ? (
        <View style={styles.editBanner}>
          <Icon.edit size={13} color={ORANGE.solid} style={{ marginTop: 1 }} />
          <Text style={styles.editBannerText}>
            Editing. Records with a{' '}
            <View style={styles.inlineShield}>
              <Icon.shield size={11} color={ORANGE.ink} />
            </View>{' '}
            are managed by the institution. Contact &amp; guardian changes go through approval.
          </Text>
        </View>
      ) : null}

      <KeyboardAwareScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 30 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bottomOffset={24}
      >
        {editing && triedSave && errCount > 0 ? (
          <View style={styles.errBanner}>
            <Icon.info size={15} color={ST.danger} />
            <Text style={styles.errBannerText}>
              Please fix {errCount} {errCount === 1 ? 'issue' : 'issues'} below before saving.
            </Text>
          </View>
        ) : null}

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
        {tab === 'admin' ? <AdminTab P={P} /> : null}
      </KeyboardAwareScrollView>

      {resume ? (
        <ResumeBuilder
          profile={P}
          resumes={resumes}
          setResumes={setResumes}
          onClose={() => setResume(false)}
        />
      ) : null}
      {doc ? <DocPreview file={doc} onClose={() => setDoc(null)} /> : null}
      {otp ? (
        <OtpVerify
          channel={otp.channel}
          target={otp.target}
          onClose={() => setOtp(null)}
          onVerified={onVerified}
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
}

const SubLabel = ({ children }: { children: string }): JSX.Element => (
  <Text style={styles.subLabel}>{children}</Text>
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
}: TabProps & {
  verifyField: (f: 'personalEmail' | 'phone', c: 'sms' | 'email') => void;
  pendingFor: (path: string) => boolean;
}): JSX.Element => (
  <>
    <PCard title="Identity" icon={Icon.user} locked>
      <PRow label="Reg. no" value={P.identity.regNo} mono />
      <PRow label="Program" value={P.identity.program} />
      <PRow label="Branch" value={P.identity.branch} />
      <PRow label="School" value={P.identity.school} />
      <PRow label="Batch" value={P.identity.batch} mono />
      <PRow label="Mode" value={P.identity.mode} />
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
              placeholder="Nationality"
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
      <View style={{ paddingTop: 10 }}>
        <SubLabel>Languages</SubLabel>
        {editing ? (
          <View style={{ gap: 8 }}>
            {D.personal.languages.map((l, i) => (
              <View key={i} style={styles.inlineRow}>
                <View style={{ flex: 1 }}>
                  <EInput
                    value={l.name}
                    onChange={(v) => set(`personal.languages.${i}.name`, v)}
                    placeholder="Language"
                  />
                </View>
                <View style={{ width: 140 }}>
                  <MSelect
                    value={l.level}
                    onChange={(v) => set(`personal.languages.${i}.level`, v)}
                    options={LANG_LEVELS}
                  />
                </View>
                <RmBtnInline onPress={() => rmItem('personal.languages', i)} />
              </View>
            ))}
            <AddBtn
              label="Add language"
              onPress={() => addItem('personal.languages', { name: '', level: 'Conversational' })}
            />
          </View>
        ) : (
          <View style={styles.chipsWrap}>
            {P.personal.languages.map((l, i) => (
              <Text key={i} style={styles.softChip}>
                {l.name} · {l.level}
              </Text>
            ))}
          </View>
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
          />
        ) : (
          <Text style={styles.bodyText}>{P.personal.hobbies}</Text>
        )}
      </View>
    </PCard>

    <PCard title="Video résumé" icon={Icon.play}>
      {D.personal.videoResume ? (
        <View style={styles.videoRow}>
          <View style={styles.videoIcon}>
            <Icon.play size={16} color={ORANGE.solid} />
          </View>
          <Text style={styles.videoName} numberOfLines={1}>
            {D.personal.videoResume}
          </Text>
          {editing ? (
            <Touchable
              accessibilityLabel="Remove video"
              onPress={() => set('personal.videoResume', null)}
            >
              <Icon.x size={15} color={ST.danger} />
            </Touchable>
          ) : (
            <View style={styles.videoPlay}>
              <Icon.play size={13} color={T.muted} />
            </View>
          )}
        </View>
      ) : (
        <View style={styles.videoEmpty}>
          <Icon.play size={20} color={T.mutedSoft} />
          <Text style={styles.videoEmptyText}>Upload a video résumé (max 3 min, 25 MB)</Text>
          {editing ? (
            <Touchable
              accessibilityLabel="Add video"
              onPress={() => set('personal.videoResume', 'video_resume.mp4 · 1:48')}
              style={styles.videoAddBtn}
            >
              <Icon.plus size={12} color={inkOn(ORANGE.solid)} />
              <Text style={styles.videoAddText}>Add video</Text>
            </Touchable>
          ) : null}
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
              onChange={(v) => set('contact.personalEmail', v)}
              error={eShow('contact.personalEmail')}
              mono
              inputMode="email"
              placeholder="you@example.com"
            />
            {D.contact.personalEmail &&
            D.contact.personalEmail !== P.contact.personalEmail &&
            P.contact.personalEmail ? (
              <ReVerify />
            ) : null}
          </InlineField>
          <InlineField label="Phone" top>
            <EInput
              value={D.contact.phone}
              onChange={(v) => set('contact.phone', v)}
              error={eShow('contact.phone')}
              mono
              inputMode="numeric"
              prefix="+91"
              placeholder="10-digit mobile"
            />
            {D.contact.phone &&
            mDigits10(D.contact.phone) !== mDigits10(P.contact.phone) &&
            P.contact.phone ? (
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
            <MVerifyPill
              verified={P.contact.personalEmailVerified}
              onVerify={() => verifyField('personalEmail', 'email')}
            />
          </View>
          <View style={styles.verifyRow}>
            <Text style={styles.verifyRowLabel}>Phone</Text>
            <Text style={[styles.verifyRowValue, { fontFamily: FONTS.mono }]}>
              {P.contact.phone}
            </Text>
            <MVerifyPill
              verified={P.contact.phoneVerified}
              onVerify={() => verifyField('phone', 'sms')}
            />
          </View>
        </>
      )}
      <View style={{ paddingTop: 9 }}>
        <SubLabel>Current address</SubLabel>
        {editing ? (
          <EInput
            value={D.contact.current}
            onChange={(v) => set('contact.current', v)}
            area
            rows={2}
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
            <View style={styles.inlineRow}>
              <View style={{ width: 120 }}>
                <MSelect
                  value={g.rel}
                  onChange={(v) => set(`guardians.${i}.rel`, v)}
                  options={['Father', 'Mother', 'Guardian', 'Sibling', 'Other']}
                />
              </View>
              <View style={{ flex: 1 }}>
                <EInput
                  value={g.name}
                  onChange={(v) => set(`guardians.${i}.name`, v)}
                  error={eShow(`guardians.${i}.name`)}
                  placeholder="Full name"
                />
              </View>
            </View>
            <EInput
              value={g.occupation}
              onChange={(v) => set(`guardians.${i}.occupation`, v)}
              placeholder="Occupation"
            />
            <EInput
              value={g.phone}
              onChange={(v) => set(`guardians.${i}.phone`, v)}
              error={eShow(`guardians.${i}.phone`)}
              mono
              inputMode="numeric"
              prefix="+91"
              placeholder="Phone"
            />
            <Text style={styles.tinyMuted}>
              Changes are reviewed by the institution before they take effect.
            </Text>
          </View>
        ) : (
          <View key={i} style={styles.guardianRow}>
            <Avatar
              initials={g.name
                .split(' ')
                .map((w) => w[0])
                .join('')
                .slice(0, 2)}
              size={34}
              color={TEAL.solid}
            />
            <View style={{ flex: 1 }}>
              <View style={styles.rowWrap}>
                <Text style={styles.guardianName}>{g.name}</Text>
                {g.primary ? <Badge text="PRIMARY" fg={ORANGE.ink} bg={ORANGE.soft} /> : null}
                {pendingFor(`guardians.${i}.name`) ||
                pendingFor(`guardians.${i}.phone`) ||
                pendingFor(`guardians.${i}.occupation`) ? (
                  <Badge text="PENDING" fg={ST.warning} bg={ST.warningSoft} />
                ) : null}
              </View>
              <Text style={styles.guardianMeta}>
                {g.rel} · {g.occupation}
              </Text>
            </View>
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
      <View style={[styles.chipsWrap, { marginTop: 11 }]}>
        <Text style={[styles.statusChip, { color: ST.success, backgroundColor: ST.successSoft }]}>
          {P.academics.standing}
        </Text>
        <Text style={[styles.statusChip, { color: TEAL.ink, backgroundColor: TEAL.soft }]}>
          {P.academics.honours}
        </Text>
      </View>
    </PCard>

    <PCard title="Education history" icon={Icon.book}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.education.map((e, i) => (
            <EditItem key={i} onRemove={() => rmItem('education', i)}>
              <LabeledInput
                label="Institution"
                value={e.institution}
                onChange={(v) => set(`education.${i}.institution`, v)}
                error={eShow(`education.${i}.institution`)}
              />
              <LabeledInput
                label="Detail"
                value={e.detail}
                onChange={(v) => set(`education.${i}.detail`, v)}
                error={eShow(`education.${i}.detail`)}
              />
              <LabeledInput
                label="Grade / score"
                value={e.meta}
                onChange={(v) => set(`education.${i}.meta`, v)}
              />
              <View style={styles.twoCol}>
                <Field label="Start" flex>
                  <MMonthYear
                    value={e.from ?? ''}
                    onChange={(v) => set(`education.${i}.from`, v)}
                  />
                </Field>
                <Field label="End" flex>
                  <MMonthYear
                    value={e.to ?? ''}
                    onChange={(v) => set(`education.${i}.to`, v)}
                    allowPresent
                  />
                </Field>
              </View>
              <MFile
                file={e.file}
                onChange={(v) => set(`education.${i}.file`, v)}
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
      ) : (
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
              <Text style={styles.itemMeta}>
                {e.meta} · {e.period}
              </Text>
              {e.file && setDoc ? <DocChip file={e.file} onOpen={setDoc} /> : null}
            </View>
          </View>
        ))
      )}
    </PCard>
  </>
);

// ─────────────────────────────────── WORK ────────────────────────────────────
const WorkTab = ({ P, D, editing, set, addItem, rmItem, eShow, setDoc }: TabProps): JSX.Element => (
  <>
    <PCard title="Summary" icon={Icon.user}>
      {editing ? (
        <EInput value={D.summary} onChange={(v) => set('summary', v)} area rows={4} />
      ) : (
        <Text style={styles.bodyText}>{P.summary}</Text>
      )}
      <View style={{ marginTop: 11 }}>
        {editing ? (
          <View style={{ gap: 7 }}>
            {(Object.keys(D.links) as (keyof typeof D.links)[]).map((key) => (
              <View key={key} style={styles.linkEditRow}>
                <Text style={styles.linkKey}>{key}</Text>
                <View style={{ flex: 1 }}>
                  <EInput
                    value={D.links[key]}
                    onChange={(v) => set('links.' + key, v)}
                    mono
                    error={eShow('links.' + key)}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.chipsWrap}>
            {Object.entries(P.links).map(([key, v]) => (
              <View key={key} style={styles.linkChip}>
                <Icon.link size={10} color={ORANGE.solid} />
                <Text style={styles.linkChipText}>{v}</Text>
              </View>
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
                label="Role"
                value={e.role}
                onChange={(v) => set(`experience.${i}.role`, v)}
                error={eShow(`experience.${i}.role`)}
              />
              <View style={styles.twoCol}>
                <Field label="Organisation" flex>
                  <EInput
                    value={e.org}
                    onChange={(v) => set(`experience.${i}.org`, v)}
                    error={eShow(`experience.${i}.org`)}
                  />
                </Field>
                <Field label="Location" flex>
                  <EInput value={e.location} onChange={(v) => set(`experience.${i}.location`, v)} />
                </Field>
              </View>
              <Field label="Type">
                <MSelect
                  value={e.type ?? 'Internship'}
                  onChange={(v) => set(`experience.${i}.type`, v)}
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
                <Field label="From" flex>
                  <MMonthYear value={e.from} onChange={(v) => set(`experience.${i}.from`, v)} />
                </Field>
                <Field label="To" flex>
                  <MMonthYear
                    value={e.to}
                    onChange={(v) => set(`experience.${i}.to`, v)}
                    allowPresent
                  />
                </Field>
              </View>
              <BulletEditor
                bullets={e.bullets}
                onChange={(bi, v) => set(`experience.${i}.bullets.${bi}`, v)}
                onAdd={() => addItem(`experience.${i}.bullets`, '')}
                onRemove={(bi) => rmItem(`experience.${i}.bullets`, bi)}
              />
              <MFile
                file={e.file}
                onChange={(v) => set(`experience.${i}.file`, v)}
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
      ) : (
        P.experience.map((e, i) => (
          <View key={i} style={{ marginBottom: i < P.experience.length - 1 ? 14 : 0 }}>
            <Text style={styles.expRole}>{e.role}</Text>
            <Text style={styles.expOrg}>
              {e.org} · {e.location}
            </Text>
            <Text style={styles.itemMeta}>
              {e.from} – {e.to}
            </Text>
            {e.bullets.map((b, bi) => (
              <Bullet key={bi} color={ORANGE.solid} text={b} />
            ))}
            {e.file && setDoc ? <DocChip file={e.file} onOpen={setDoc} /> : null}
          </View>
        ))
      )}
    </PCard>

    <PCard title="Projects" icon={Icon.code}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.projects.map((p, i) => (
            <EditItem key={i} onRemove={() => rmItem('projects', i)}>
              <LabeledInput
                label="Name"
                value={p.name}
                onChange={(v) => set(`projects.${i}.name`, v)}
                error={eShow(`projects.${i}.name`)}
              />
              <LabeledInput
                label="Tech"
                value={p.tech}
                onChange={(v) => set(`projects.${i}.tech`, v)}
              />
              <LabeledInput
                label="Link"
                value={p.link}
                onChange={(v) => set(`projects.${i}.link`, v)}
                error={eShow(`projects.${i}.link`)}
                mono
                inputMode="url"
              />
              <BulletEditor
                bullets={p.bullets}
                onChange={(bi, v) => set(`projects.${i}.bullets.${bi}`, v)}
                onAdd={() => addItem(`projects.${i}.bullets`, '')}
                onRemove={(bi) => rmItem(`projects.${i}.bullets`, bi)}
              />
              <MFile
                file={p.file}
                onChange={(v) => set(`projects.${i}.file`, v)}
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
      ) : (
        P.projects.map((p, i) => (
          <View
            key={i}
            style={[styles.projView, i < P.projects.length - 1 ? styles.projDivider : null]}
          >
            <Text style={styles.itemTitle}>{p.name}</Text>
            <Text style={[styles.itemMeta, { marginBottom: 7 }]}>{p.tech}</Text>
            {p.bullets.map((b, bi) => (
              <Bullet key={bi} color={TEAL.solid} text={b} />
            ))}
            {p.file && setDoc ? <DocChip file={p.file} onOpen={setDoc} /> : null}
          </View>
        ))
      )}
    </PCard>
  </>
);

// ─────────────────────────────────── SKILLS ──────────────────────────────────
const SkillsTab = ({ D, P, editing, set, addItem, rmItem, eShow }: TabProps): JSX.Element => (
  <>
    {(editing ? D : P).skillGroups.map((g, i) => (
      <PCard key={i} title={editing ? undefined : g.category} icon={editing ? undefined : Icon.zap}>
        {editing ? (
          <View style={styles.skillCatRow}>
            <Icon.zap size={14} color={ORANGE.solid} />
            <View style={{ flex: 1 }}>
              <EInput
                value={g.category}
                onChange={(v) => set(`skillGroups.${i}.category`, v)}
                error={eShow(`skillGroups.${i}.category`)}
                placeholder="Category name"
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
                  <EInput
                    value={sk.name}
                    onChange={(v) => set(`skillGroups.${i}.items.${si}.name`, v)}
                    error={eShow(`skillGroups.${i}.items.${si}.name`)}
                    placeholder="Skill"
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
    {editing ? (
      <AddBtn
        label="Add a skill category"
        onPress={() =>
          addItem('skillGroups', {
            category: 'New category',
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
                label="Title"
                value={a.title}
                onChange={(v) => set(`achievements.awards.${i}.title`, v)}
                error={eShow(`awards.${i}.title`)}
              />
              <LabeledInput
                label="Awarding body"
                value={a.org}
                onChange={(v) => set(`achievements.awards.${i}.org`, v)}
              />
              <View style={styles.twoCol}>
                <Field label="Level" flex>
                  <MSelect
                    value={a.level || 'University'}
                    onChange={(v) => set(`achievements.awards.${i}.level`, v)}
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
                <Field label="Category" flex>
                  <MSelect
                    value={a.category ?? 'Technical'}
                    onChange={(v) => set(`achievements.awards.${i}.category`, v)}
                    options={['Technical', 'Academic', 'Cultural', 'Sports', 'Social', 'Other']}
                  />
                </Field>
              </View>
              <Field label="Year">
                <MSelect
                  value={a.year || ''}
                  onChange={(v) => set(`achievements.awards.${i}.year`, v)}
                  error={eShow(`awards.${i}.year`)}
                  options={awardYears()}
                />
              </Field>
              <LabeledInput
                label="Description"
                value={a.desc}
                onChange={(v) => set(`achievements.awards.${i}.desc`, v)}
                area
              />
              <MFile
                file={a.file}
                onChange={(v) => set(`achievements.awards.${i}.file`, v)}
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
                level: 'University',
                category: 'Technical',
                year: '',
                desc: '',
                file: null,
              })
            }
          />
        </View>
      ) : (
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
              <Badge text={a.level} fg={ORANGE.ink} bg={ORANGE.soft} />
            </View>
            <Text style={styles.itemMeta}>
              {a.org} · {a.year}
            </Text>
            <Text style={[styles.bodyText, { marginTop: 5 }]}>{a.desc}</Text>
            {a.file && setDoc ? <DocChip file={a.file} onOpen={setDoc} /> : null}
          </View>
        ))
      )}
    </PCard>

    <PCard title="Certifications" icon={Icon.award}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.achievements.certifications.map((c, i) => (
            <EditItem key={i} onRemove={() => rmItem('achievements.certifications', i)}>
              <LabeledInput
                label="Name"
                value={c.name}
                onChange={(v) => set(`achievements.certifications.${i}.name`, v)}
                error={eShow(`certs.${i}.name`)}
              />
              <View style={styles.twoCol}>
                <Field label="Result" flex>
                  <EInput
                    value={c.score}
                    onChange={(v) => set(`achievements.certifications.${i}.score`, v)}
                  />
                </Field>
                <Field label="When" flex>
                  <MMonthYear
                    value={c.when}
                    onChange={(v) => set(`achievements.certifications.${i}.when`, v)}
                  />
                </Field>
              </View>
              <MFile
                file={c.file}
                onChange={(v) => set(`achievements.certifications.${i}.file`, v)}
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
                when: '',
                score: 'Certified',
                file: null,
              })
            }
          />
        </View>
      ) : (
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
                <Text style={styles.itemMeta}>{c.when}</Text>
              </View>
              <Text
                style={[styles.statusChip, { color: ST.success, backgroundColor: ST.successSoft }]}
              >
                {c.score}
              </Text>
            </View>
            {c.file && setDoc ? <DocChip file={c.file} onOpen={setDoc} /> : null}
          </View>
        ))
      )}
    </PCard>

    <PCard title="Activities & clubs" icon={Icon.users}>
      {editing ? (
        <View style={{ gap: 9 }}>
          {D.achievements.activities.map((a: Activity, i) => (
            <EditItem key={i} onRemove={() => rmItem('achievements.activities', i)}>
              <LabeledInput
                label="Club / activity"
                value={a.name}
                onChange={(v) => set(`achievements.activities.${i}.name`, v)}
                error={eShow(`act.${i}.name`)}
                placeholder="e.g. Competitive Coding Club"
              />
              <View style={styles.twoCol}>
                <Field label="Role" flex>
                  <EInput
                    value={a.role}
                    onChange={(v) => set(`achievements.activities.${i}.role`, v)}
                    placeholder="Lead / Member"
                  />
                </Field>
                <Field label="Organisation" flex>
                  <EInput
                    value={a.org}
                    onChange={(v) => set(`achievements.activities.${i}.org`, v)}
                  />
                </Field>
              </View>
              <View style={styles.twoCol}>
                <Field label="From" flex>
                  <MMonthYear
                    value={a.from}
                    onChange={(v) => set(`achievements.activities.${i}.from`, v)}
                  />
                </Field>
                <Field label="To" flex>
                  <MMonthYear
                    value={a.to}
                    onChange={(v) => set(`achievements.activities.${i}.to`, v)}
                    allowPresent
                  />
                </Field>
              </View>
              <LabeledInput
                label="What you did"
                value={a.desc}
                onChange={(v) => set(`achievements.activities.${i}.desc`, v)}
                area
              />
              <MFile
                file={a.file}
                onChange={(v) => set(`achievements.activities.${i}.file`, v)}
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
      ) : (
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
                    {a.role ? <Badge text={a.role} fg={TEAL.ink} bg={TEAL.soft} /> : null}
                  </View>
                  {a.org ? (
                    <Text style={[styles.itemDetail, { marginTop: 2 }]}>{a.org}</Text>
                  ) : null}
                  {a.from || a.to ? (
                    <Text style={styles.itemMeta}>
                      {[a.from, a.to].filter(Boolean).join(' – ')}
                    </Text>
                  ) : null}
                  {a.desc ? (
                    <Text style={[styles.bodyText, { marginTop: 5 }]}>{a.desc}</Text>
                  ) : null}
                  {a.file && setDoc ? <DocChip file={a.file} onOpen={setDoc} /> : null}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </PCard>
  </>
);

// ─────────────────────────────────── ADMIN ───────────────────────────────────
const AdminTab = ({ P }: { P: StudentProfile }): JSX.Element => (
  <>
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
              style={[styles.feeStatus, { color: h.status === 'paid' ? ST.success : ST.warning }]}
            >
              {h.status}
            </Text>
          </View>
        </View>
      ))}
    </PCard>

    <PCard title="Hostel" icon={Icon.home} locked>
      <PRow label="Block / room" value={`${P.hostel.block} · ${P.hostel.room}`} />
      <PRow label="Type" value={P.hostel.type} />
      <PRow label="Warden" value={P.hostel.warden} />
      <PRow label="Mess" value={P.hostel.mess} />
    </PCard>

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

    <PCard title="Documents" icon={Icon.docs}>
      {P.documents.map((d, i) => (
        <View
          key={i}
          style={[styles.docRow, i < P.documents.length - 1 ? styles.certDivider : null]}
        >
          <View style={styles.docIcon}>
            <Icon.docs size={14} color={T.muted} />
          </View>
          <Text style={styles.docName}>{d.name}</Text>
          {d.verified ? (
            <View style={styles.verifiedPill}>
              <Icon.check size={9} color={ST.success} />
              <Text style={styles.verifiedText}>Verified</Text>
            </View>
          ) : (
            <Text style={styles.awaitingPill}>Awaiting</Text>
          )}
        </View>
      ))}
      <Touchable
        accessibilityLabel="Upload a document"
        onPress={() => {
          void (async () => {
            try {
              const res = await DocumentPicker.getDocumentAsync({
                type: 'application/pdf',
                copyToCacheDirectory: true,
              });
              if (!res.canceled && res.assets[0]) showToast('Document submitted for review');
            } catch {
              showToast('Could not open the file picker');
            }
          })();
        }}
        style={styles.uploadDocBtn}
      >
        <Icon.plus size={13} color={T.muted} />
        <Text style={styles.uploadDocText}>Upload a document</Text>
      </Touchable>
    </PCard>

    <PCard title="Placement" icon={Icon.briefcase}>
      <PRow label="Status" value={P.placement.status} />
      <PRow label="Internships" value={P.placement.internships} mono />
      <PRow label="CGPA criteria" value={P.placement.cgpaMet ? 'Met' : 'Not met'} />
    </PCard>
  </>
);

// ──────────────────────────── small inline helpers ───────────────────────────
const awardYears = (): string[] => {
  const ys = [''];
  const cy = new Date().getFullYear();
  for (let y = cy; y >= 1990; y--) ys.push(String(y));
  return ys;
};

const Field = ({
  label,
  children,
  flex,
}: {
  label: string;
  children: ReactNode;
  flex?: boolean;
}): JSX.Element => (
  <View style={[styles.field, flex ? { flex: 1 } : null]}>
    <Text style={styles.subLabel}>{label}</Text>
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
}: {
  label: string;
  children: ReactNode;
  top?: boolean;
}): JSX.Element => (
  <View style={[styles.inlineField, top ? { alignItems: 'flex-start' } : null]}>
    <Text style={[styles.inlineFieldLabel, top ? { paddingTop: 9 } : null]}>{label}</Text>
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
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  mono?: boolean;
  area?: boolean;
  inputMode?: 'numeric' | 'email' | 'url';
  placeholder?: string;
}): JSX.Element => (
  <View>
    <ELabel>{label}</ELabel>
    <EInput
      value={value}
      onChange={onChange}
      error={error}
      mono={mono}
      area={area}
      rows={2}
      inputMode={inputMode}
      placeholder={placeholder}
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
}: {
  bullets: string[];
  onChange: (i: number, v: string) => void;
  onAdd: () => void;
  onRemove: (i: number) => void;
}): JSX.Element => (
  <View>
    <ELabel>Highlights</ELabel>
    <View style={{ gap: 6 }}>
      {bullets.map((b, bi) => (
        <View key={bi} style={styles.bulletEditRow}>
          <View style={{ flex: 1 }}>
            <EInput value={b} onChange={(v) => onChange(bi, v)} area rows={2} />
          </View>
          <RmBtnInline onPress={() => onRemove(bi)} />
        </View>
      ))}
      <InlineAdd label="Add highlight" onPress={onAdd} />
    </View>
  </View>
);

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
  editBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: ORANGE.soft,
    borderBottomWidth: 1,
    borderBottomColor: `${ORANGE.solid}33`,
  },
  editBannerText: { flex: 1, fontSize: 11.5, color: ORANGE.ink, lineHeight: 16 },
  inlineShield: { width: 12, height: 12, transform: [{ translateY: 2 }] },
  body: { padding: 16, gap: 13 },
  errBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: ST.dangerSoft,
    borderWidth: 1,
    borderColor: `${ST.danger}44`,
    borderRadius: 11,
    padding: 11,
  },
  errBannerText: { flex: 1, fontSize: 12.5, color: ST.danger, fontFamily: FONTS.sansSemibold },
  subLabel: {
    fontSize: 11,
    color: T.mutedSoft,
    fontFamily: FONTS.mono,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    marginBottom: 6,
  },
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
  guardianRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  guardianName: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: T.ink },
  guardianMeta: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono, marginTop: 2 },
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
  linkChipText: { fontSize: 11, fontFamily: FONTS.mono, color: ORANGE.ink },
  expRole: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  expOrg: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: ORANGE.ink },
  bulletRow: { flexDirection: 'row', gap: 7, marginTop: 4 },
  bulletDot: { fontSize: 12.5 },
  bulletText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  bulletEditRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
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
  docIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docName: { flex: 1, fontSize: 13, color: T.ink },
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
