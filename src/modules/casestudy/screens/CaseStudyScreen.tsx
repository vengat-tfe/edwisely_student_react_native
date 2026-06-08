// Case Study lab — the full student flow (1:1 with the prototype's CaseStudyFlow).
// Phases: select → brief → individual → ireport(gate) → group → ireport(gate) →
// greport; solo path: individual → soloreport. No API — fake data + simulated
// teammates/timers. The reward()/confetti from the prototype is intentionally omitted.
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import {
  Avatar,
  Bar,
  Card,
  CardList,
  Chip,
  CreditChip,
  MsgBubble,
  PageHeader,
  PerfHero,
  PrimaryButton,
  RubricRows,
  SecHead,
  Stars,
  TimerPill,
} from '../components';
import { CASE_STUDY, CS_DIMS, CS_MAX, CS_PROBES, GROUP_PROBES, PEER_ACKS } from '../data/caseStudy';
import { Icon } from '../Icons';
import { FONTS, inkOn, ORANGE, ST, T, TONE, type Tone } from '../theme';
import type { CaseItem, CasePhase, ChatMsg } from '../types';

const A = CASE_STUDY;
const diffMeta = (d: number): string =>
  d >= 5 ? 'Advanced' : d >= 4 ? 'Challenging' : d >= 3 ? 'Intermediate' : 'Foundational';
const initialsOf = (name: string): string =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2);

export const CaseStudyScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const onBack = (): void => navigation.goBack();

  const [phase, setPhase] = useState<CasePhase>('select');
  const [caseId, setCaseId] = useState<string | null>(null);
  const c = A.cases.find((x) => x.id === caseId) ?? null;
  const myRole = c ? (c.roles.find((r) => r.id === c.myRole) ?? null) : null;
  const isSolo = c?.mode === 'solo';
  const others = c ? (c.groupMembers || []).filter((g) => !g.me) : [];
  const rep = c?.report ?? null;

  const [selectSecs, setSelectSecs] = useState(18 * 60);
  const [caseSecs, setCaseSecs] = useState(A.caseSecs);

  const [iMsgs, setIMsgs] = useState<ChatMsg[]>([]);
  const [iInput, setIInput] = useState('');
  const [iStep, setIStep] = useState(0);
  const [iUsed, setIUsed] = useState(0);
  const [gMsgs, setGMsgs] = useState<ChatMsg[]>([]);
  const [gInput, setGInput] = useState('');
  const [gUsed, setGUsed] = useState(0);
  const [gRecipient, setGRecipient] = useState<'group' | 'ai'>('group');

  const [gate, setGate] = useState<null | 'pre-group' | 'pre-final'>(null);
  const [iDone, setIDone] = useState<Record<string, boolean>>({});
  const [gDone, setGDone] = useState<Record<string, boolean>>({});

  const [briefOpen, setBriefOpen] = useState(false);
  const [transcript, setTranscript] = useState<null | 'individual' | 'group'>(null);
  const [confirmSubmit, setConfirmSubmit] = useState<null | 'individual' | 'group'>(null);
  const [repTab, setRepTab] = useState<'group' | 'individual'>('group');
  const iScrollRef = useRef<ScrollView>(null);
  const gScrollRef = useRef<ScrollView>(null);

  const running = phase === 'individual' || phase === 'group';
  const caseActive = running || (phase === 'ireport' && gate === 'pre-group');
  const memDelay = (i: number, base: number): number => base + i * 3;

  // ── timers ──
  useEffect(() => {
    if (phase !== 'select' || selectSecs <= 0) return;
    const t = setTimeout(() => setSelectSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, selectSecs]);
  useEffect(() => {
    if (!caseActive || caseSecs <= 0) return;
    const t = setTimeout(() => setCaseSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [caseActive, caseSecs]);
  useEffect(() => {
    iScrollRef.current?.scrollToEnd({ animated: true });
  }, [iMsgs, phase]);
  useEffect(() => {
    gScrollRef.current?.scrollToEnd({ animated: true });
  }, [gMsgs, phase]);

  // teammates finish individual (pre-group)
  useEffect(() => {
    if (phase !== 'ireport' || gate !== 'pre-group' || !c) return;
    const ts = others.map((o, i) =>
      setTimeout(() => setIDone((d) => ({ ...d, [o.name]: true })), memDelay(i, 4) * 1000),
    );
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, gate, caseId]);
  const othersIndivDone = others.length > 0 && others.every((o) => iDone[o.name]);
  const indivDoneCount = others.filter((o) => iDone[o.name]).length + 1;

  // teammates finish group (pre-final) → auto greport
  useEffect(() => {
    if (phase !== 'ireport' || gate !== 'pre-final' || !c) return;
    const ts = others.map((o, i) =>
      setTimeout(() => setGDone((d) => ({ ...d, [o.name]: true })), memDelay(i, 4) * 1000),
    );
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, gate, caseId]);
  const othersGroupDone = others.length > 0 && others.every((o) => gDone[o.name]);
  const groupDoneCount = others.filter((o) => gDone[o.name]).length + 1;
  useEffect(() => {
    if (phase === 'ireport' && gate === 'pre-final' && othersGroupDone) {
      const t = setTimeout(() => {
        setGate(null);
        setRepTab('group');
        setPhase('greport');
      }, 900);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, gate, othersGroupDone]);

  const roleColorFor = (name: string): Tone =>
    name === 'Priya R.' ? ORANGE : name === 'Arjun K.' ? TONE : TONE;
  const roleNameOf = (name: string): string => {
    if (!c) return '';
    const g = (c.groupMembers || []).find((x) => x.name === name);
    const r = g && c.roles.find((rr) => rr.id === g.roleId);
    return r ? r.name : '';
  };

  const startIndividual = (): void => {
    if (!c) return;
    setPhase('individual');
    if (iMsgs.length === 0) {
      const first = c.facilitator[0] ?? 'Let’s begin — what’s your first move in this role?';
      setIMsgs([{ from: 'ai', text: first }]);
      setIStep(1);
      setIUsed(1);
    }
  };
  const aiReply = (step: number): string =>
    (c && step < c.facilitator.length
      ? c.facilitator[step]
      : CS_PROBES[(step - (c?.facilitator.length ?? 0)) % CS_PROBES.length]) ?? '';
  const sendI = (): void => {
    if (!iInput.trim()) return;
    const txt = iInput.trim();
    setIInput('');
    setIMsgs((m) => [...m, { from: 'student', text: txt }]);
    if (A.aiCredits.individual - iUsed > 0) {
      setTimeout(() => {
        setIMsgs((m) => [...m, { from: 'ai', text: aiReply(iStep) }]);
        setIStep((s) => s + 1);
        setIUsed((u) => u + 1);
      }, 500);
    }
  };

  const startGroup = (): void => {
    if (!c) return;
    setGate(null);
    setPhase('group');
    if (gMsgs.length === 0) {
      (c.groupScript || []).forEach((s, k) =>
        setTimeout(
          () =>
            setGMsgs((m) => [
              ...m,
              s.who === 'ai'
                ? { from: 'ai', text: s.text }
                : { from: 'member', who: s.who, role: roleNameOf(s.who), text: s.text },
            ]),
          600 * (k + 1),
        ),
      );
    }
  };
  const sendG = (): void => {
    if (!gInput.trim()) return;
    const txt = gInput.trim();
    setGInput('');
    setGMsgs((m) => [...m, { from: 'student', text: txt }]);
    if (gRecipient === 'ai' && A.aiCredits.group - gUsed > 0) {
      setTimeout(() => {
        setGMsgs((m) => [
          ...m,
          { from: 'ai', text: GROUP_PROBES[gUsed % GROUP_PROBES.length] ?? '' },
        ]);
        setGUsed((u) => u + 1);
      }, 550);
    } else if (others.length) {
      const o = others[(iUsed + gUsed) % others.length];
      if (o) {
        setTimeout(
          () =>
            setGMsgs((m) => [
              ...m,
              {
                from: 'member',
                who: o.name,
                role: roleNameOf(o.name),
                text: PEER_ACKS[(gUsed + m.length) % PEER_ACKS.length] ?? '',
              },
            ]),
          1100,
        );
      }
    }
  };

  const doSubmitI = (): void => {
    setConfirmSubmit(null);
    if (isSolo) setPhase('soloreport');
    else {
      setGate('pre-group');
      setPhase('ireport');
    }
  };
  const doSubmitG = (): void => {
    setConfirmSubmit(null);
    setGate('pre-final');
    setPhase('ireport');
  };

  // ════════════ REPORT SUB-VIEWS ════════════
  const renderIndividualReport = (): JSX.Element | null => {
    if (!rep) return null;
    return (
      <>
        <PerfHero score={rep.individualScore} label="Individual score" />
        <Card>
          <SecHead label="Performance dimensions" />
          {CS_DIMS.map((d, i) => {
            const v = rep.dimensions[i] ?? 0;
            const pct = i === 0 ? Math.min(100, v * 3) : v;
            return (
              <View key={d} style={{ marginBottom: i < CS_DIMS.length - 1 ? 10 : 0 }}>
                <View style={styles.rowBetween}>
                  <Text style={styles.dimLabel}>{d}</Text>
                  <Text style={styles.dimVal}>{i === 0 ? `${v}%` : v}</Text>
                </View>
                <Bar value={pct} color={TONE.solid} />
              </View>
            );
          })}
        </Card>
        <Card>
          <SecHead label="Rubric" />
          <RubricRows rows={rep.rubric} />
        </Card>
        <CardList label="Strengths" items={rep.strengths} color={ST.success} icon="check" />
        <CardList
          label="Where to push further"
          items={rep.improve}
          color={ORANGE.solid}
          icon="arrowUp"
        />
        {rep.findings?.map((f, i) => (
          <Card key={i}>
            <SecHead label={f.head} />
            {f.items.map((it, k) => (
              <View key={k} style={styles.listItem}>
                <Text style={{ color: TONE.solid }}>•</Text>
                <Text style={styles.listText}>{it}</Text>
              </View>
            ))}
          </Card>
        ))}
        {transcriptBtn('individual')}
      </>
    );
  };
  const renderGroupReport = (): JSX.Element | null => {
    if (!rep?.group) return null;
    const g = rep.group;
    return (
      <>
        <PerfHero score={g.overall} label="Group score" />
        <Card>
          <SecHead label="Group rubric" />
          <RubricRows rows={g.rubric} />
        </Card>
        <Card>
          <SecHead label="Contribution balance" eyebrow="share of discussion" />
          {Object.entries(g.contributions).map(([name, vals]) => {
            const me = name === 'You';
            return (
              <View key={name} style={{ marginBottom: 10 }}>
                <View style={styles.rowBetween}>
                  <Text
                    style={[
                      styles.contribName,
                      me ? { color: TONE.ink, fontFamily: FONTS.sansBold } : null,
                    ]}
                  >
                    {name}
                    {me ? ' (you)' : ''}
                  </Text>
                  <Text style={styles.dimVal}>{vals[0] ?? 0}%</Text>
                </View>
                <Bar value={vals[0] ?? 0} max={40} color={me ? TONE.solid : T.muted} />
              </View>
            );
          })}
        </Card>
        <CardList label="Group strengths" items={g.strengths} color={ST.success} icon="check" />
        <CardList
          label="As a team, improve"
          items={g.improve}
          color={ORANGE.solid}
          icon="arrowUp"
        />
        {transcriptBtn('group')}
      </>
    );
  };
  const transcriptBtn = (kind: 'individual' | 'group'): JSX.Element => (
    <Touchable
      accessibilityLabel={`View ${kind} conversation`}
      onPress={() => setTranscript(kind)}
      style={styles.transcriptBtn}
    >
      {kind === 'group' ? (
        <Icon.users size={15} color={T.muted} />
      ) : (
        <Icon.sparkles size={15} color={T.muted} />
      )}
      <Text style={styles.transcriptText}>View {kind}-phase conversation</Text>
    </Touchable>
  );

  // ════════════ OVERLAYS ════════════
  const briefDrawer =
    briefOpen && c && myRole ? (
      <View style={styles.overlay}>
        <Touchable
          accessibilityLabel="Close"
          onPress={() => setBriefOpen(false)}
          style={StyleSheet.absoluteFill}
        >
          <View />
        </Touchable>
        <View style={styles.drawer}>
          <View style={styles.drawerHead}>
            <View style={styles.drawerIcon}>
              <Icon.docs size={15} color={TONE.solid} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.drawerTitle}>Case brief</Text>
              <Text style={styles.drawerSub} numberOfLines={1}>
                {c.subject} · {c.bloom} · diff {c.difficulty}/5
              </Text>
            </View>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setBriefOpen(false)}
              style={styles.closeBtn}
            >
              <Icon.x size={15} color={T.muted} />
            </Touchable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 15 }}>
            <Text style={styles.briefTitle}>{c.title}</Text>
            <View>
              <Text style={styles.eyebrow}>THE SCENARIO</Text>
              <Text style={styles.bodyInk}>{c.scenario}</Text>
              <View style={styles.bgBox}>
                <Text style={styles.bodyMuted}>
                  <Text style={{ color: T.ink, fontFamily: FONTS.sansSemibold }}>
                    Background —{' '}
                  </Text>
                  {c.context}
                </Text>
              </View>
            </View>
            <View style={styles.roleBox}>
              <Text style={[styles.eyebrow, { color: TONE.ink }]}>YOUR ROLE</Text>
              <Text style={styles.roleName}>{myRole.name}</Text>
              <Text style={styles.bodyMuted}>{myRole.persona}</Text>
              <Text style={[styles.eyebrow, { color: TONE.ink, marginTop: 9 }]}>YOUR TASKS</Text>
              {myRole.tasks.map((t, i) => (
                <View key={i} style={styles.listItem}>
                  <Text style={{ color: TONE.solid }}>•</Text>
                  <Text style={styles.bodyInk}>{t}</Text>
                </View>
              ))}
            </View>
            <View>
              <Text style={styles.eyebrow}>OBJECTIVES</Text>
              {c.objectives.map((o, i) => (
                <View key={i} style={styles.listItem}>
                  <Icon.target size={14} color={TONE.solid} style={{ marginTop: 1 }} />
                  <Text style={styles.bodyMuted}>{o}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    ) : null;

  const tMsgs = transcript === 'individual' ? iMsgs : transcript === 'group' ? gMsgs : [];
  const transcriptDrawer =
    transcript && c ? (
      <View style={styles.overlay}>
        <Touchable
          accessibilityLabel="Close"
          onPress={() => setTranscript(null)}
          style={StyleSheet.absoluteFill}
        >
          <View />
        </Touchable>
        <View style={styles.drawer}>
          <View style={styles.drawerHead}>
            <View style={styles.drawerIcon}>
              {transcript === 'group' ? (
                <Icon.users size={15} color={TONE.solid} />
              ) : (
                <Icon.sparkles size={15} color={TONE.solid} />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.drawerTitle}>
                {transcript === 'group' ? 'Group conversation' : 'Individual conversation'}
              </Text>
              <Text style={styles.drawerSub}>read-only · completed</Text>
            </View>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setTranscript(null)}
              style={styles.closeBtn}
            >
              <Icon.x size={15} color={T.muted} />
            </Touchable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 11 }}>
            {tMsgs.length === 0 ? (
              <Text style={styles.emptyMsg}>No messages were exchanged.</Text>
            ) : (
              tMsgs.map((m, i) => <MsgBubble key={i} m={m} roleColorFor={roleColorFor} />)
            )}
          </ScrollView>
        </View>
      </View>
    ) : null;

  const confirmModal = confirmSubmit ? (
    <View style={styles.modalOverlay}>
      <View style={styles.modalCard}>
        <View style={styles.modalIcon}>
          <Icon.check size={22} color={TONE.solid} />
        </View>
        <Text style={styles.modalTitle}>
          Submit {confirmSubmit === 'group' ? 'group' : 'individual'} phase?
        </Text>
        <Text style={styles.modalBody}>
          {confirmSubmit === 'group'
            ? 'This locks in the team’s discussion. Your reports open once everyone submits.'
            : isSolo
              ? 'This locks in your responses and generates your report.'
              : 'You’ll move to the group phase once your teammates finish. You can’t return to the individual chat.'}
        </Text>
        <PrimaryButton
          label={
            confirmSubmit === 'group'
              ? 'Submit group phase'
              : isSolo
                ? 'Submit & see report'
                : 'Submit individual phase'
          }
          height={46}
          onPress={() => (confirmSubmit === 'group' ? doSubmitG() : doSubmitI())}
        />
        <Touchable
          accessibilityLabel="Keep working"
          onPress={() => setConfirmSubmit(null)}
          style={styles.keepBtn}
        >
          <Text style={styles.keepText}>Keep working</Text>
        </Touchable>
      </View>
    </View>
  ) : null;

  // ════════════ SELECT ════════════
  if (phase === 'select') {
    const available = A.cases.filter((x) => x.status !== 'completed');
    const completed = A.cases.filter((x) => x.status === 'completed');
    const renderCard = (x: CaseItem, done: boolean): JSX.Element => {
      const picked = x.id === caseId;
      return (
        <Touchable
          key={x.id}
          accessibilityLabel={x.title}
          disabled={done}
          onPress={() => !done && setCaseId(x.id)}
          style={[
            styles.caseCard,
            { borderColor: picked ? TONE.solid : T.line, opacity: done ? 0.85 : 1 },
          ]}
        >
          <View style={styles.caseTags}>
            <Chip
              mono
              color={x.mode === 'solo' ? ORANGE.ink : TONE.ink}
              bg={x.mode === 'solo' ? ORANGE.soft : TONE.soft}
            >
              {x.mode === 'solo' ? 'Solo' : 'Group'}
            </Chip>
            <Chip mono>{x.bloom}</Chip>
            {done ? (
              <View style={[styles.statusPill, { backgroundColor: ST.successSoft }]}>
                <Icon.check size={10} color={ST.success} />
                <Text style={[styles.statusText, { color: ST.success }]}>COMPLETED</Text>
              </View>
            ) : picked ? (
              <View style={[styles.statusPill, { backgroundColor: TONE.solid }]}>
                <Icon.check size={10} color={inkOn(TONE.solid)} />
                <Text style={[styles.statusText, { color: inkOn(TONE.solid) }]}>SELECTED</Text>
              </View>
            ) : (
              <Text style={styles.availText}>AVAILABLE</Text>
            )}
          </View>
          <Text style={styles.caseTitle}>{x.title}</Text>
          <Text style={styles.caseSubject}>{x.subject}</Text>
          <Text style={styles.caseScenario} numberOfLines={2}>
            {x.scenario}
          </Text>
          <View style={styles.caseMeta}>
            <View style={styles.row2}>
              <Stars n={x.difficulty} max={5} color={TONE.solid} />
              <Text style={styles.metaMuted}>{diffMeta(x.difficulty)}</Text>
            </View>
            <View style={styles.row2}>
              <Icon.clock size={12} color={T.mutedSoft} />
              <Text style={styles.metaMuted}>{x.durationMins}m</Text>
            </View>
            {done && x.result ? (
              <Text style={styles.pickRight}>
                Indiv {x.result.individualScore} · Grp {x.result.groupScore}
              </Text>
            ) : picked ? (
              <Text style={[styles.pickRight, { color: TONE.ink }]}>Your pick</Text>
            ) : (
              <View style={[styles.row2, styles.pickRightWrap]}>
                <Text style={[styles.pickRight, { color: TONE.ink }]}>Pick this</Text>
                <Icon.arrowRight size={12} color={TONE.solid} />
              </View>
            )}
          </View>
        </Touchable>
      );
    };
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <PageHeader
          title="Choose your case"
          subtitle={`${A.title} · ${A.from}`}
          onBack={onBack}
          right={<TimerPill secs={selectSecs} label="closes in" />}
        />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
          <View style={styles.infoBanner}>
            <Icon.clock size={15} color={TONE.solid} />
            <Text style={styles.infoText}>
              Selection is open — you can change your pick until{' '}
              <Text style={{ fontFamily: FONTS.sansBold }}>
                {A.selectClosesAt.replace('Today · ', '')}
              </Text>
              . Your role is revealed when the case begins.
            </Text>
          </View>
          <Text style={styles.groupLabel}>AVAILABLE · {available.length}</Text>
          <View style={{ gap: 12 }}>{available.map((x) => renderCard(x, false))}</View>
          {completed.length > 0 ? (
            <>
              <Text style={[styles.groupLabel, { marginTop: 20 }]}>
                COMPLETED · {completed.length}
              </Text>
              <View style={{ gap: 12 }}>{completed.map((x) => renderCard(x, true))}</View>
            </>
          ) : null}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <PrimaryButton
            label={caseId ? 'Confirm this case' : 'Pick a case to continue'}
            icon={caseId ? 'check' : null}
            disabled={!caseId}
            onPress={() => caseId && setPhase('brief')}
          />
        </View>
      </View>
    );
  }

  if (!c || !myRole) return <View style={styles.screen} />;

  // ════════════ BRIEF ════════════
  if (phase === 'brief') {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <PageHeader
          title={c.title}
          subtitle={`${c.subject} · ${A.from}`}
          onBack={() => setPhase('select')}
        />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 13 }}>
          <View style={styles.chipRow}>
            <Chip mono color={TONE.ink} bg={TONE.soft}>
              {c.mode === 'group' ? `Group of ${c.groupMembers.length}` : 'Solo case'}
            </Chip>
            <Chip mono>{c.bloom}</Chip>
            <Chip mono>{c.durationMins} min</Chip>
          </View>
          <Card>
            <SecHead label="Scenario" />
            <Text style={styles.bodyInk}>{c.scenario}</Text>
            <Text style={[styles.bodyMuted, styles.contextDivider]}>{c.context}</Text>
          </Card>
          <Card>
            <SecHead label="Objectives" />
            <View style={{ gap: 7 }}>
              {c.objectives.map((o, i) => (
                <View key={i} style={styles.listItem}>
                  <Icon.target size={14} color={TONE.solid} style={{ marginTop: 1 }} />
                  <Text style={styles.bodyMuted}>{o}</Text>
                </View>
              ))}
            </View>
          </Card>
          <View style={styles.roleBox}>
            <View style={styles.row2}>
              <Icon.user size={15} color={TONE.solid} />
              <Text style={[styles.eyebrow, { color: TONE.ink, marginBottom: 0 }]}>YOUR ROLE</Text>
            </View>
            <Text style={[styles.roleName, { marginTop: 8 }]}>{myRole.name}</Text>
            <Text style={styles.bodyMuted}>{myRole.persona}</Text>
            <Text style={[styles.eyebrow, { color: TONE.ink, marginTop: 10 }]}>YOUR TASKS</Text>
            {myRole.tasks.map((t, i) => (
              <View key={i} style={styles.listItem}>
                <Text style={{ color: TONE.solid }}>•</Text>
                <Text style={styles.bodyInk}>{t}</Text>
              </View>
            ))}
          </View>
          {c.mode === 'group' ? (
            <Card>
              <SecHead label="Your team" eyebrow={`${c.roles.length} roles`} />
              {c.groupMembers.map((g, i) => {
                const role = c.roles.find((r) => r.id === g.roleId);
                const col = g.me ? TONE : roleColorFor(g.name);
                return (
                  <View
                    key={i}
                    style={[
                      styles.teamRow,
                      i < c.groupMembers.length - 1 ? styles.teamRowBorder : null,
                    ]}
                  >
                    <Avatar
                      initials={g.me ? 'AM' : (g.av ?? initialsOf(g.name))}
                      size={32}
                      color={col.solid}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.teamName}>{g.me ? 'You' : g.name}</Text>
                      <Text style={styles.teamRole}>{role?.name ?? ''}</Text>
                    </View>
                  </View>
                );
              })}
            </Card>
          ) : null}
          <View style={styles.aiNote}>
            <Icon.sparkles size={15} color={TONE.solid} style={{ marginTop: 1 }} />
            <Text style={styles.bodyMuted}>
              An AI facilitator plays the scenario in role. You have{' '}
              <Text style={{ color: T.ink, fontFamily: FONTS.sansSemibold }}>
                {A.aiCredits.individual} AI replies
              </Text>{' '}
              in the individual phase
              {c.mode === 'group' ? ` and ${A.aiCredits.group} in the group phase` : ''}.
            </Text>
          </View>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <PrimaryButton label="Start individual phase" icon="play" onPress={startIndividual} />
        </View>
      </View>
    );
  }

  // ════════════ INDIVIDUAL / GROUP CHAT ════════════
  if (phase === 'individual' || phase === 'group') {
    const isI = phase === 'individual';
    const used = isI ? iUsed : gUsed;
    const cap = isI ? A.aiCredits.individual : A.aiCredits.group;
    const left = cap - used;
    const msgs = isI ? iMsgs : gMsgs;
    const input = isI ? iInput : gInput;
    const setInput = isI ? setIInput : setGInput;
    const send = isI ? sendI : sendG;
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.chatHead}>
          <View style={styles.row2}>
            <Touchable
              accessibilityLabel="Back"
              onPress={() => setPhase(isI ? 'brief' : 'ireport')}
              style={styles.chatBack}
            >
              <Icon.chevronLeft size={16} color={T.muted} />
            </Touchable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.chatTitle}>{isI ? 'Individual phase' : 'Group phase'}</Text>
              <Text style={styles.chatSub} numberOfLines={1}>
                you are {myRole.name}
              </Text>
            </View>
            <CreditChip left={left} total={cap} />
            <TimerPill secs={caseSecs} />
          </View>
          <Touchable
            accessibilityLabel="View case brief"
            onPress={() => setBriefOpen(true)}
            style={styles.briefBtn}
          >
            <Icon.docs size={13} color={TONE.solid} />
            <Text style={styles.briefBtnText}>View case brief & your role</Text>
          </Touchable>
        </View>
        <ScrollView
          ref={isI ? iScrollRef : gScrollRef}
          contentContainerStyle={{ padding: 16, gap: 12 }}
        >
          {msgs.map((m, i) => (
            <MsgBubble key={i} m={m} roleColorFor={roleColorFor} />
          ))}
          {!isI && msgs.length > 0 ? (
            <Text style={styles.teammatesNote}>
              Your teammates are in the room · {others.map((o) => o.name.split(' ')[0]).join(', ')}
            </Text>
          ) : null}
        </ScrollView>
        <View style={[styles.inputArea, { paddingBottom: insets.bottom + 10 }]}>
          {!isI ? (
            <View style={styles.recipientRow}>
              {(
                [
                  ['group', 'Message team'],
                  ['ai', `Ask AI · ${left}`],
                ] as const
              ).map(([k, l]) => {
                const on = gRecipient === k;
                return (
                  <Touchable
                    key={k}
                    accessibilityLabel={l}
                    onPress={() => setGRecipient(k)}
                    style={[
                      styles.recipientBtn,
                      {
                        borderColor: on ? TONE.solid : T.line,
                        backgroundColor: on ? TONE.soft : T.surface,
                      },
                    ]}
                  >
                    {k === 'ai' ? (
                      <Icon.sparkles size={12} color={on ? TONE.solid : T.muted} />
                    ) : (
                      <Icon.users size={12} color={on ? TONE.solid : T.muted} />
                    )}
                    <Text style={[styles.recipientText, { color: on ? TONE.ink : T.muted }]}>
                      {l}
                    </Text>
                  </Touchable>
                );
              })}
            </View>
          ) : null}
          <View style={styles.inputRow}>
            <TextInput
              value={input}
              onChangeText={(v) => setInput(v.slice(0, CS_MAX))}
              maxLength={CS_MAX}
              multiline
              placeholder={
                isI
                  ? 'Respond in role…'
                  : gRecipient === 'ai'
                    ? 'Ask the facilitator…'
                    : 'Message your team…'
              }
              placeholderTextColor={T.mutedSoft}
              style={styles.textInput}
            />
            <Touchable
              accessibilityLabel="Send"
              disabled={!input.trim()}
              onPress={send}
              style={[styles.sendBtn, { opacity: input.trim() ? 1 : 0.5 }]}
            >
              <Icon.arrowUp size={17} color={inkOn(TONE.solid)} />
            </Touchable>
          </View>
          <View style={styles.rowBetween}>
            <Touchable
              accessibilityLabel={`Submit ${isI ? 'individual' : 'group'}`}
              onPress={() => setConfirmSubmit(isI ? 'individual' : 'group')}
              style={styles.submitChip}
            >
              <Icon.check size={13} color={TONE.solid} />
              <Text style={styles.submitChipText}>Submit {isI ? 'individual' : 'group'}</Text>
            </Touchable>
            <Text
              style={[
                styles.charCount,
                { color: input.length >= CS_MAX ? ST.danger : T.mutedSoft },
              ]}
            >
              {input.length}/{CS_MAX}
            </Text>
          </View>
        </View>
        {briefDrawer}
        {transcriptDrawer}
        {confirmModal}
      </View>
    );
  }

  // ════════════ SOLO REPORT ════════════
  if (phase === 'soloreport') {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <PageHeader title="Your report" subtitle={`${c.title} · ${myRole.name}`} onBack={onBack} />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 13 }}>
          {renderIndividualReport()}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <PrimaryButton label="Done" height={46} onPress={onBack} />
        </View>
        {transcriptDrawer}
      </View>
    );
  }

  // ════════════ INDIVIDUAL REPORT + GATE ════════════
  if (phase === 'ireport') {
    const preGroup = gate === 'pre-group';
    const total = c.groupMembers.length;
    const doneN = preGroup ? indivDoneCount : groupDoneCount;
    const ready = preGroup ? othersIndivDone : othersGroupDone;
    const pct = Math.round((doneN / total) * 100);
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <PageHeader
          title="Your individual report"
          subtitle={`${c.title} · ${myRole.name}`}
          onBack={onBack}
          right={preGroup ? <TimerPill secs={caseSecs} /> : undefined}
        />
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 13 }}>
          <View style={styles.gateCard}>
            <View style={styles.gateTop}>
              <View style={styles.gateIcon}>
                {ready && preGroup ? (
                  <Icon.users size={18} color={TONE.solid} />
                ) : (
                  <Icon.refresh size={17} color={TONE.solid} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.gateTitle}>
                  {preGroup
                    ? ready
                      ? 'Your group is ready'
                      : 'Group phase opens when everyone finishes'
                    : ready
                      ? 'Everyone is in — opening group report'
                      : 'Finalizing your group report'}
                </Text>
                <Text style={styles.gateSub}>
                  {preGroup
                    ? 'Meanwhile, here is your individual report below.'
                    : 'Your group report opens automatically once every member submits.'}
                </Text>
              </View>
              <Text style={styles.gateCount}>
                {doneN}/{total}
              </Text>
            </View>
            <View style={{ marginVertical: 12 }}>
              <Bar value={pct} color={TONE.solid} height={7} />
            </View>
            <View style={styles.gateMembers}>
              {c.groupMembers.map((g, i) => {
                const me = g.me;
                const col = me ? TONE : roleColorFor(g.name);
                const isDone = me || (preGroup ? iDone[g.name] : gDone[g.name]);
                return (
                  <View key={i} style={styles.row2}>
                    <View>
                      <Avatar
                        initials={me ? 'AM' : (g.av ?? initialsOf(g.name))}
                        size={24}
                        color={col.solid}
                      />
                      <View
                        style={[
                          styles.memberDot,
                          { backgroundColor: isDone ? ST.success : ST.warning },
                        ]}
                      >
                        {isDone ? <Icon.check size={7} color="#fff" /> : null}
                      </View>
                    </View>
                    <Text style={styles.memberName}>{me ? 'You' : g.name.split(' ')[0]}</Text>
                  </View>
                );
              })}
            </View>
            {preGroup ? (
              <View style={{ marginTop: 13 }}>
                <PrimaryButton
                  label={ready ? 'Enter group phase' : 'Waiting for teammates…'}
                  icon={ready ? 'arrowRight' : null}
                  disabled={!ready}
                  height={42}
                  onPress={startGroup}
                />
              </View>
            ) : null}
          </View>
          {renderIndividualReport()}
          <View style={styles.facNote}>
            <Icon.sparkles size={16} color={TONE.solid} style={{ marginTop: 1 }} />
            <Text style={styles.bodyInk}>
              <Text style={{ fontFamily: FONTS.sansBold }}>Facilitator summary. </Text>
              You justified your decisions well, using {iUsed} of {A.aiCredits.individual} AI
              credits.{' '}
              {preGroup
                ? 'The group phase will test whether you can defend this and converge on one recommendation.'
                : 'Faculty will release final marks shortly.'}
            </Text>
          </View>
        </ScrollView>
        {transcriptDrawer}
      </View>
    );
  }

  // ════════════ GROUP REPORT (tabs) ════════════
  if (phase === 'greport') {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <PageHeader title="Case report" subtitle={`${c.title} · ${myRole.name}`} onBack={onBack} />
        <View style={styles.tabRow}>
          {(
            [
              ['group', 'Group'],
              ['individual', 'Individual'],
            ] as const
          ).map(([k, l]) => {
            const on = repTab === k;
            return (
              <Touchable
                key={k}
                accessibilityLabel={l}
                onPress={() => setRepTab(k)}
                style={[
                  styles.tab,
                  {
                    borderColor: on ? TONE.solid : T.line,
                    backgroundColor: on ? TONE.solid : T.surface,
                  },
                ]}
              >
                <Text
                  style={{
                    color: on ? inkOn(TONE.solid) : T.ink,
                    fontFamily: FONTS.sansSemibold,
                    fontSize: 13,
                  }}
                >
                  {l}
                </Text>
              </Touchable>
            );
          })}
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 13 }}>
          {repTab === 'group' ? renderGroupReport() : renderIndividualReport()}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <PrimaryButton label="Done" height={46} onPress={onBack} />
        </View>
        {transcriptDrawer}
      </View>
    );
  }

  return <View style={styles.screen} />;
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  footer: {
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  listItem: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginBottom: 4 },
  listText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  bodyInk: { flex: 1, fontSize: 13, color: T.ink, lineHeight: 21 },
  bodyMuted: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 20 },
  eyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: T.muted,
    letterSpacing: 0.4,
    marginBottom: 7,
  },
  // select
  infoBanner: {
    flexDirection: 'row',
    gap: 9,
    alignItems: 'flex-start',
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: `${TONE.solid}33`,
    borderRadius: 11,
    padding: 12,
    marginBottom: 16,
  },
  infoText: { flex: 1, fontSize: 12, color: T.ink, lineHeight: 18 },
  groupLabel: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  caseCard: { backgroundColor: T.surface, borderWidth: 1.5, borderRadius: 15, padding: 15 },
  caseTags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 8,
    flexWrap: 'wrap',
  },
  statusPill: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  statusText: { fontFamily: FONTS.monoBold, fontSize: 9 },
  availText: { marginLeft: 'auto', fontFamily: FONTS.monoBold, fontSize: 9, color: T.mutedSoft },
  caseTitle: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink, lineHeight: 19 },
  caseSubject: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.muted, marginTop: 3 },
  caseScenario: { fontSize: 12.5, color: T.muted, marginTop: 7, lineHeight: 18 },
  caseMeta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  metaMuted: { fontSize: 11, color: T.mutedSoft },
  pickRight: { marginLeft: 'auto', fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.muted },
  pickRightWrap: { marginLeft: 'auto' },
  // brief
  chipRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  contextDivider: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: T.lineSoft },
  roleBox: {
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: `${TONE.solid}44`,
    borderRadius: 14,
    padding: 15,
  },
  roleName: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 7 },
  teamRowBorder: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  teamName: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  teamRole: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft },
  aiNote: {
    flexDirection: 'row',
    gap: 9,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 12,
  },
  // chat
  chatHead: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  chatBack: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatTitle: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  chatSub: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  briefBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 34,
    marginTop: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: `${TONE.solid}55`,
    backgroundColor: TONE.soft,
  },
  briefBtnText: { fontFamily: FONTS.sansBold, fontSize: 12, color: TONE.ink },
  teammatesNote: { fontSize: 11, color: T.mutedSoft, textAlign: 'center', fontFamily: FONTS.mono },
  inputArea: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
    gap: 8,
  },
  recipientRow: { flexDirection: 'row', gap: 7 },
  recipientBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
  },
  recipientText: { fontFamily: FONTS.sansSemibold, fontSize: 11.5 },
  inputRow: { flexDirection: 'row', gap: 9, alignItems: 'flex-end' },
  textInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: TONE.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: TONE.solid,
    backgroundColor: T.surface,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 9,
  },
  submitChipText: { fontFamily: FONTS.sansBold, fontSize: 12.5, color: TONE.ink },
  charCount: { fontFamily: FONTS.monoBold, fontSize: 11 },
  // reports
  dimLabel: { fontSize: 12, color: T.muted, marginBottom: 4 },
  dimVal: { fontFamily: FONTS.monoBold, fontSize: 11, color: TONE.ink },
  contribName: { fontSize: 12.5, color: T.ink, fontFamily: FONTS.sansMedium },
  transcriptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  transcriptText: { fontFamily: FONTS.sansBold, fontSize: 13.5, color: T.ink },
  // ireport gate
  gateCard: {
    backgroundColor: T.surface,
    borderWidth: 1.5,
    borderColor: `${TONE.solid}55`,
    borderRadius: 16,
    padding: 15,
  },
  gateTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  gateIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateTitle: { fontFamily: FONTS.sansBold, fontSize: 14.5, color: T.ink, lineHeight: 19 },
  gateSub: { fontSize: 12, color: T.muted, marginTop: 3, lineHeight: 18 },
  gateCount: { fontFamily: FONTS.monoBold, fontSize: 11, color: TONE.ink },
  gateMembers: { flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' },
  memberDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberName: { fontSize: 11.5, color: T.muted },
  facNote: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: TONE.soft,
    borderWidth: 1,
    borderColor: `${TONE.solid}33`,
    borderRadius: 14,
    padding: 13,
  },
  // greport tabs
  tabRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
  },
  tab: {
    flex: 1,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // overlays
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 130,
    backgroundColor: 'rgba(18,16,14,0.5)',
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  drawer: { width: '92%', maxWidth: 380, height: '100%', backgroundColor: T.bg },
  drawerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  drawerIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  drawerSub: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  briefTitle: { fontFamily: FONTS.sansBold, fontSize: 16, color: T.ink, lineHeight: 21 },
  bgBox: { marginTop: 10, padding: 12, backgroundColor: T.surfaceAlt, borderRadius: 11 },
  emptyMsg: { fontSize: 12.5, color: T.mutedSoft, textAlign: 'center', paddingVertical: 30 },
  modalOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 140,
    backgroundColor: 'rgba(18,16,14,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: T.surface,
    borderRadius: 18,
    padding: 20,
    gap: 9,
  },
  modalIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: TONE.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  modalTitle: { fontFamily: FONTS.serif, fontSize: 19, color: T.ink },
  modalBody: { fontSize: 13, color: T.muted, lineHeight: 20, marginBottom: 9 },
  keepBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keepText: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
});
