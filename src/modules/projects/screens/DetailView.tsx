// Project detail — header, progress/grade, brief, group/mentor, expandable steps.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Avatar, ClampText, Eyebrow, GradientBg, Ring } from '../components';
import {
  canSetMentor,
  isGroupP,
  MENTOR_SCOPE,
  mentorLocked,
  mentorMode,
  mentorNominationsOf,
  mentorOf,
  prBufferScopeNote,
  prDerive,
  prFmtDate,
  prClosedMsg,
  prOpensMsg,
  prRelDue,
  prStatusMeta,
  prStepAvail,
  prStepClosed,
  srcLabelOf,
  STEP_META,
} from '../data/projects';
import { Icon } from '../Icons';
import { colorForName, FONTS, inkOn, ORANGE, PT, ST, T } from '../theme';
import type { MentorLogEntry, MentorNominationStatus, Project } from '../types';

/** Status pill styling for the nomination-history rows (mirrors web's Pending/Approved/
 *  Rejected badges). */
const NOM_META: Record<MentorNominationStatus, { l: string; c: string; s: string }> = {
  pending: { l: 'Pending', c: ST.warning, s: ST.warningSoft },
  approved: { l: 'Approved', c: ST.success, s: ST.successSoft },
  // Faculty "declines" a nomination — show "Declined" (not "Rejected") so the student
  // understands what happened instead of the entry silently disappearing (ISS_013).
  rejected: { l: 'Declined', c: ST.danger, s: ST.dangerSoft },
};

/** Step-card disclosure chevron that rotates 180° between collapsed/expanded. */
const AnimatedChevron = ({ open }: { open: boolean }): JSX.Element => {
  const rot = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(rot, {
      toValue: open ? 1 : 0,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [open, rot]);
  const rotate = rot.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Icon.chevronDown size={16} color={T.mutedSoft} />
    </Animated.View>
  );
};

interface Handlers {
  onBack: () => void;
  onSubmitStep: (sid: string) => void;
  onFeedback: (sid: string) => void;
  onFormGroup: () => void;
  onInviteMore: () => void;
  onAcceptInvite: () => void;
  onDeclineInvite: () => void;
  onLeaveGroup: () => void;
  onChooseMentor: () => void;
  onOpenMentorLog: () => void;
}

const MentorBlock = ({
  p,
  log,
  onChoose,
  onLog,
}: {
  p: Project;
  log: MentorLogEntry[];
  onChoose: () => void;
  onLog: () => void;
}): JSX.Element => {
  const m = mentorOf(p);
  const can = canSetMentor(p);
  const md = mentorMode(p);
  // Once anyone in the group submits a checkpoint the mentor locks (no add/change) — the
  // student can still see the full nomination history below (matches web).
  const locked = mentorLocked(p);
  const noms = mentorNominationsOf(p);
  const scope = md ? MENTOR_SCOPE[md] : null;
  const srcTone = m && m.source === 'external' ? ORANGE : PT;
  const pending = m?.status === 'pending';
  const addLabel = md === 'pool' ? 'Claim mentor' : 'Add mentor';

  return (
    <View>
      <View style={styles.mentorHead}>
        <Eyebrow>Mentor</Eyebrow>
        {scope ? (
          <View style={styles.scopePill}>
            <Text style={styles.scopePillText}>{scope.label}</Text>
          </View>
        ) : null}
        {log.length > 0 ? (
          <Touchable
            accessibilityLabel="Mentor log"
            onPress={onLog}
            style={[styles.row1, { marginLeft: 'auto' }]}
          >
            <Icon.clock size={12} color={T.mutedSoft} />
            <Text style={styles.logLink}>Log · {log.length}</Text>
          </Touchable>
        ) : null}
      </View>

      {m ? (
        <View style={styles.row1Top}>
          <View style={[styles.mentorAvatar, { backgroundColor: srcTone.soft }]}>
            <Icon.user size={17} color={srcTone.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.mentorNameRow}>
              <Text style={styles.mentorName}>{m.name}</Text>
              {pending ? (
                <View style={styles.pendingPill}>
                  <Icon.clock size={9} color={ST.warning} />
                  <Text style={styles.pendingText}>Pending</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.mentorRole}>
              {m.role}
              {m.affiliation ? ` · ${m.affiliation}` : ''}
            </Text>
            <View style={[styles.srcPill, { backgroundColor: srcTone.soft }]}>
              <Text style={[styles.srcPillText, { color: srcTone.ink }]}>
                {srcLabelOf(m.source)}
              </Text>
            </View>
          </View>
          {can ? (
            <Touchable
              accessibilityLabel="Change mentor"
              onPress={onChoose}
              style={styles.changeBtn}
            >
              <Icon.edit size={12} color={T.muted} />
              <Text style={styles.changeText}>Change</Text>
            </Touchable>
          ) : null}
        </View>
      ) : can ? (
        <View style={styles.noMentorBox}>
          <View style={styles.noMentorIcon}>
            <Icon.user size={16} color={PT.solid} />
          </View>
          <View style={{ flex: 1, minWidth: 110 }}>
            <Text style={styles.noMentorTitle}>No mentor yet</Text>
            <Text style={styles.noMentorSub}>
              {md === 'pool' ? 'Claim a slot from the pool.' : 'Add college faculty or external.'}
            </Text>
          </View>
          <Touchable accessibilityLabel={addLabel} onPress={onChoose} style={styles.addMentorBtn}>
            <Icon.plus size={14} color={inkOn(PT.solid)} />
            <Text style={[styles.addMentorText, { color: inkOn(PT.solid) }]}>{addLabel}</Text>
          </Touchable>
        </View>
      ) : md === 'mapped' ? (
        <Text style={styles.mentorMuted}>
          Your faculty hasn’t assigned a mentor for your group yet.
        </Text>
      ) : locked ? null : (
        <Text style={styles.mentorMuted}>
          No mentor assigned. Contact {p.from} if your project needs one.
        </Text>
      )}

      {/* Locked after the first submission — no add/change offered (matches web). */}
      {locked && md !== 'mapped' ? (
        <View style={styles.mentorNoteRow}>
          <Icon.shield size={12} color={T.mutedSoft} style={{ marginTop: 1 }} />
          <Text style={styles.mentorNote}>
            Mentor is locked after submission — no changes possible.
          </Text>
        </View>
      ) : null}

      {/* Nomination history — every request the group made, with its approval status. */}
      {noms.length > 0 ? (
        <View style={styles.nomHistory}>
          <Eyebrow style={{ marginBottom: 8 }}>Nomination history · {noms.length}</Eyebrow>
          {noms.map((n, i) => {
            const nm = NOM_META[n.status];
            return (
              <View key={i} style={[styles.nomRow, i ? styles.nomDivider : null]}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.nomName} numberOfLines={1}>
                    {n.name}
                    {n.email ? <Text style={styles.nomEmail}>{`   ${n.email}`}</Text> : null}
                  </Text>
                  {/* Only render meta when role/org actually exist — never the literal
                      "undefined · undefined" the web shows for an empty nomination. */}
                  {n.role || n.org ? (
                    <Text style={styles.nomMeta} numberOfLines={1}>
                      {[n.role, n.org].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                </View>
                <View style={[styles.nomPill, { backgroundColor: nm.s }]}>
                  <Text style={[styles.nomPillText, { color: nm.c }]}>{nm.l}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {md === 'mapped' ? (
        <View style={styles.mentorNoteRow}>
          <Icon.shield size={12} color={T.mutedSoft} style={{ marginTop: 1 }} />
          <Text style={styles.mentorNote}>
            Assigned by your faculty — contact {p.from} to request a change.
          </Text>
        </View>
      ) : can ? (
        <View style={styles.mentorNoteRow}>
          <Icon.shield size={12} color={T.mutedSoft} style={{ marginTop: 1 }} />
          <Text style={styles.mentorNote}>
            {(scope ? scope.hint + ' ' : '') +
              (isGroupP(p)
                ? 'Anyone in your group can change it — every change is logged.'
                : 'Changes are logged.') +
              (md === 'student-sourced' ? ` ${p.from} approves it.` : '')}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

export const DetailView = ({
  p,
  mentorLog,
  ...h
}: { p: Project; mentorLog: MentorLogEntry[] } & Handlers): JSX.Element => {
  const insets = useSafeAreaInsets();
  const [hero, setHero] = useState({ w: 0, h: 0 });
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    const oi = p.steps.findIndex((_, i) => prStepAvail(p, p.steps, i) === 'open');
    const first = oi >= 0 ? p.steps[oi] : p.steps[0];
    return new Set(first ? [first.id] : []);
  });
  const toggleStep = (id: string): void =>
    setExpanded((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const st = prDerive(p);
  const meta = prStatusMeta(st);
  const isGroup = p.mode.kind === 'group';
  const needsGroup =
    p.mode.kind === 'group' &&
    p.mode.formation === 'student-formed' &&
    !p.myGroup &&
    (st === 'running' || st === 'due-soon');
  // A group that exists but hasn't reached its minimum CONFIRMED size yet must not be
  // able to submit — pending invitations don't count as members.
  const minTeam = p.mode.kind === 'group' ? p.mode.groupSize.min : 1;
  const confirmedMembers = p.myGroup ? p.myGroup.members.filter((m) => !m.pending).length : 0;
  const groupTooSmall =
    p.mode.kind === 'group' &&
    p.mode.formation === 'student-formed' &&
    !!p.myGroup &&
    confirmedMembers < minTeam &&
    (st === 'running' || st === 'due-soon');
  const submitBlockedByGroup = needsGroup || groupTooSmall;
  const total = p.steps.length;
  const submittedN = p.steps.filter(
    (s) => s.sub?.state === 'submitted' || s.sub?.state === 'graded',
  ).length;
  const gradedSteps = p.steps.filter((s) => s.sub?.state === 'graded');
  const gradedMax = gradedSteps.reduce((a, s) => a + s.maxMarks, 0);
  const firstSub = p.steps.some((s) => s.sub?.state === 'submitted' || s.sub?.state === 'graded');
  const deadline = p.formationDeadlineISO ? new Date(p.formationDeadlineISO).getTime() : null;
  const editable = (!deadline || Date.now() < deadline) && !firstSub;

  return (
    <View style={styles.screen}>
      <View
        style={[styles.hero, { paddingTop: insets.top + 12 }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setHero((s) => (s.w === width && s.h === height ? s : { w: width, h: height }));
        }}
      >
        <GradientBg width={hero.w} height={hero.h} from={PT.ink} to={PT.solid} />
        <View style={styles.heroTop}>
          <Touchable accessibilityLabel="Back" onPress={h.onBack} style={styles.heroBtn}>
            <Icon.chevronLeft size={17} color="#fff" />
          </Touchable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.heroSubject} numberOfLines={2}>
              {p.subject}
            </Text>
            <Text style={styles.heroFrom} numberOfLines={1}>
              {p.from}
            </Text>
          </View>
          <View style={styles.heroStatus}>
            <Text style={styles.heroStatusText}>{meta.label}</Text>
          </View>
        </View>
        <Text style={styles.heroTitle} numberOfLines={2}>
          {p.title}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 28, gap: 14 }}
      >
        {/* progress + grade */}
        <View style={[styles.card, styles.progCard]}>
          <Ring
            value={total ? Math.round((submittedN / total) * 100) : 0}
            size={62}
            stroke={7}
            color={st === 'closed' ? ST.success : PT.solid}
          >
            <Text style={styles.ringText}>
              {submittedN}/{total}
            </Text>
          </Ring>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.progTitle}>
              {st === 'closed'
                ? 'Project complete'
                : st === 'scheduled'
                  ? 'Opens soon'
                  : `${total - submittedN} step${total - submittedN === 1 ? '' : 's'} left to submit`}
            </Text>
            <Text style={styles.progDates}>
              {prFmtDate(p.timeline.startISO)} → {prFmtDate(p.timeline.endISO)}
            </Text>
          </View>
          {gradedMax > 0 ? (
            <View style={{ alignItems: 'flex-end' }}>
              <Eyebrow style={{ fontSize: 9 }}>{st === 'closed' ? 'Final' : 'So far'}</Eyebrow>
              <Text style={styles.gradeBig}>
                {p.marksSoFar ?? 0}
                <Text style={styles.gradeMax}>/{p.totalMarks ?? 0}</Text>
              </Text>
            </View>
          ) : null}
        </View>

        {/* brief — render only the parts that exist. An empty description (or an empty
            evaluators/late-buffer row) is dropped, and the whole card is hidden when
            there's nothing to show, so no odd empty gap is left on the screen. */}
        {(() => {
          const desc = p.description?.trim();
          const hasInstr = !!p.instructions?.trim();
          const hasMeta = p.evaluators.length > 0 || p.timeline.bufferDays > 0;
          if (!desc && !hasInstr && !hasMeta) return null;
          return (
            <View style={styles.card}>
              <Eyebrow>About this project</Eyebrow>
              {desc ? <ClampText text={desc} lines={3} style={styles.aboutText} /> : null}
              {hasInstr ? (
                <View style={styles.instructionsBox}>
                  <Icon.flag size={14} color={PT.solid} style={{ marginTop: 2 }} />
                  <Text style={styles.instructionsText}>
                    <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>
                      Instructions —{' '}
                    </Text>
                    {p.instructions}
                  </Text>
                </View>
              ) : null}
              {hasMeta ? (
                <View style={styles.metaRow}>
                  {p.evaluators.length > 0 ? (
                    <Text style={styles.metaLine}>
                      <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>Evaluators: </Text>
                      {p.evaluators.join(', ')}
                    </Text>
                  ) : null}
                  {p.timeline.bufferDays > 0 ? (
                    <Text style={styles.metaLine}>
                      <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>
                        Late buffer:{' '}
                      </Text>
                      {p.timeline.bufferDays}d · −{p.timeline.penaltyPctPerDay}%/day
                      {/* Spell out WHICH checkpoints the buffer reaches — it no longer
                          extends every deadline, so stating the days alone would read as
                          "every checkpoint gets 2 extra days". */}
                      {prBufferScopeNote(p) ? ` · ${prBufferScopeNote(p)}` : ''}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })()}

        {/* group / mentor */}
        {isGroup ? (
          <GroupSection p={p} st={st} editable={editable} h={h} mentorLog={mentorLog} />
        ) : null}
        {!isGroup && mentorMode(p) ? (
          <View style={styles.card}>
            <MentorBlock
              p={p}
              log={mentorLog}
              onChoose={h.onChooseMentor}
              onLog={h.onOpenMentorLog}
            />
          </View>
        ) : null}

        {/* steps */}
        <View>
          <Eyebrow style={{ marginBottom: 10 }}>Steps · {total}</Eyebrow>
          <View style={{ gap: 12 }}>
            {p.steps.map((s, i) => {
              const avail = prStepAvail(p, p.steps, i);
              const sm = STEP_META[avail];
              const late = prRelDue(s.dueISO).includes('ago') && avail === 'open';
              // A submitted step whose window (or project) has closed can only be viewed,
              // not edited — the submit flow opens read-only.
              const submittedViewOnly =
                avail === 'submitted' && (prStepClosed(p, p.steps, i) || st === 'closed');
              const blockedByGroup =
                submitBlockedByGroup && (avail === 'open' || avail === 'upcoming');
              const isOpen = expanded.has(s.id);
              return (
                <View
                  key={s.id}
                  style={[
                    styles.stepCard,
                    { borderColor: avail === 'open' ? `${PT.solid}55` : T.line },
                  ]}
                >
                  <Touchable
                    accessibilityLabel={s.title}
                    onPress={() => toggleStep(s.id)}
                    style={styles.stepHead}
                  >
                    <View style={[styles.stepNum, { backgroundColor: sm.s }]}>
                      {avail === 'graded' || avail === 'submitted' ? (
                        <Icon.check size={14} color={sm.c} />
                      ) : avail === 'locked' || avail === 'closed' ? (
                        <Icon.shield size={13} color={sm.c} />
                      ) : (
                        <Text style={[styles.stepNumText, { color: sm.c }]}>{i + 1}</Text>
                      )}
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.row1}>
                        <Text style={styles.stepTitle} numberOfLines={2}>
                          {s.title}
                        </Text>
                        {s.gate ? (
                          <View style={styles.gatePill}>
                            <Text style={styles.gatePillText}>Gate</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.stepMetaRow}>
                        <Text
                          style={[
                            styles.stepMeta,
                            {
                              color: late ? ST.danger : T.mutedSoft,
                              fontFamily: late ? FONTS.monoBold : FONTS.mono,
                            },
                          ]}
                        >
                          {prRelDue(s.dueISO)}
                        </Text>
                        <Text style={styles.stepMeta}>· {s.maxMarks} marks</Text>
                        {avail === 'graded' ? (
                          <Text
                            style={[
                              styles.stepMeta,
                              { color: ST.success, fontFamily: FONTS.monoBold },
                            ]}
                          >
                            · {s.sub?.marks}/{s.maxMarks}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={[styles.availPill, { backgroundColor: sm.s }]}>
                      <Text style={[styles.availPillText, { color: sm.c }]}>{sm.label}</Text>
                    </View>
                    <AnimatedChevron open={isOpen} />
                  </Touchable>

                  {isOpen ? (
                    <View style={styles.stepBody}>
                      {/* Only render the description when there is one — an empty
                          description otherwise painted a blank line, leaving a gap between
                          the header meta and the due row. */}
                      {s.description.trim() ? (
                        <ClampText text={s.description} lines={3} style={styles.stepDesc} />
                      ) : null}
                      <View style={styles.stepInfoRow}>
                        <View style={styles.row1}>
                          <Icon.clock size={12} color={late ? ST.danger : T.mutedSoft} />
                          <Text
                            style={[
                              styles.stepInfo,
                              {
                                color: late ? ST.danger : T.muted,
                                fontFamily: late ? FONTS.monoBold : FONTS.mono,
                              },
                            ]}
                          >
                            Due {prFmtDate(s.dueISO)}
                          </Text>
                        </View>
                        {/* Accepted formats — every one is shown. The block shrinks onto
                            its own line when it no longer fits beside the due date, and the
                            text then wraps across as many lines as it needs (never clipped,
                            never ellipsised). */}
                        <View style={styles.stepFormatRow}>
                          <Icon.docs size={12} color={T.mutedSoft} style={styles.stepFormatIcon} />
                          <Text style={styles.stepFormats}>
                            {s.formats.map((f) => '.' + f).join(' ')}
                          </Text>
                        </View>
                      </View>

                      {/* Rubric criteria the step is graded on — shown as chips (criterion ·
                          weight%), matching web. The data is already on s.rubric from the
                          checkpoint payload; the detail card just wasn't rendering it. */}
                      {s.rubric.length > 0 ? (
                        <View style={styles.stepRubricRow}>
                          {s.rubric.map((r) => (
                            <View key={r.id} style={styles.stepRubricChip}>
                              <Text style={styles.stepRubricChipText}>
                                {r.criterion} · {r.weight}%
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : null}

                      {avail === 'graded' ? (
                        <View style={styles.gradedBox}>
                          <Text style={styles.gradedMarks}>
                            {s.sub?.marks}/{s.maxMarks}
                          </Text>
                          <Text style={styles.gradedFb} numberOfLines={1}>
                            {s.sub?.feedback}
                          </Text>
                          <Touchable
                            accessibilityLabel="View feedback"
                            onPress={() => h.onFeedback(s.id)}
                            style={styles.row1}
                          >
                            <Text style={styles.fbLink}>Feedback</Text>
                            <Icon.arrowRight size={12} color={PT.solid} />
                          </Touchable>
                        </View>
                      ) : null}

                      {avail === 'submitted' ? (
                        <View style={styles.submittedBox}>
                          {/* Single row: the message takes the remaining width and wraps
                              (line count follows the screen width), the action link keeps
                              its natural width and stays vertically centred beside it. */}
                          <Icon.check size={14} color={PT.solid} />
                          <Text style={styles.submittedText}>
                            Submitted{s.sub?.late ? ' · late' : ''} — awaiting grade.
                          </Text>
                          <Touchable
                            accessibilityLabel={
                              submittedViewOnly ? 'View submission' : 'View or edit'
                            }
                            onPress={() => h.onSubmitStep(s.id)}
                            style={styles.submittedAction}
                          >
                            <Text style={styles.fbLink}>
                              {submittedViewOnly ? 'View' : 'View / edit'}
                            </Text>
                          </Touchable>
                        </View>
                      ) : null}

                      {avail === 'open' ? (
                        <View style={{ marginTop: 12 }}>
                          {blockedByGroup ? (
                            <Text style={styles.blockedText}>
                              {groupTooSmall
                                ? `Your group needs at least ${minTeam} confirmed members before you can submit — pending invitations don't count yet.`
                                : 'Join or form your group above to unlock submission.'}
                            </Text>
                          ) : (
                            <Touchable
                              accessibilityLabel="Submit this step"
                              onPress={() => h.onSubmitStep(s.id)}
                              style={styles.submitStepBtn}
                            >
                              <Icon.arrowUp size={15} color={inkOn(PT.solid)} />
                              <Text style={[styles.submitStepText, { color: inkOn(PT.solid) }]}>
                                Submit this step
                              </Text>
                            </Touchable>
                          )}
                        </View>
                      ) : null}

                      {avail === 'closed' ? (
                        <View style={styles.closedBox}>
                          <Icon.shield size={14} color={T.muted} style={{ marginTop: 1 }} />
                          <Text style={styles.closedText}>{prClosedMsg(p, p.steps, i)}</Text>
                        </View>
                      ) : null}

                      {(avail === 'locked' || avail === 'upcoming') && !blockedByGroup
                        ? (() => {
                            const msg = prOpensMsg(p, p.steps, i);
                            return msg ? (
                              <View style={styles.opensBox}>
                                <Icon.calendar size={14} color={T.muted} style={{ marginTop: 1 }} />
                                <Text style={styles.opensText}>{msg}</Text>
                              </View>
                            ) : null;
                          })()
                        : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const GroupSection = ({
  p,
  st,
  editable,
  h,
  mentorLog,
}: {
  p: Project;
  st: string;
  editable: boolean;
  h: Handlers;
  mentorLog: MentorLogEntry[];
}): JSX.Element | null => {
  if (p.mode.kind !== 'group') return null;
  const studentFormed = p.mode.formation === 'student-formed';

  // 1) invited
  if (studentFormed && !p.myGroup && p.pendingInvite) {
    const inv = p.pendingInvite;
    const roster = [
      { name: inv.from, av: inv.fromAv, lead: true, pending: false },
      ...inv.members.map((m) => ({ ...m, lead: false })),
    ];
    // Real numbers, never inferred from the visible roster: how many have actually
    // accepted (incl. the inviter) vs. the team size faculty configured. The old
    // "member N of an N-person team" counted only accepted members, so a creator with
    // four outstanding invitations read as a 2-person team.
    const confirmed = inv.confirmedCount ?? roster.filter((m) => !m.pending).length;
    const maxSize = p.mode.kind === 'group' ? p.mode.groupSize.max : confirmed;
    return (
      <View
        style={[styles.card, { backgroundColor: ORANGE.soft, borderColor: `${ORANGE.solid}55` }]}
      >
        <View style={styles.inviteHead}>
          <View style={styles.inviteIcon}>
            <Icon.mail size={15} color={ORANGE.solid} />
          </View>
          <Text style={styles.inviteTitle}>{inv.from} invited you to their group</Text>
        </View>
        <Text style={styles.inviteBody}>
          Accepting joins you to {inv.from}&apos;s team — currently {confirmed} of up to {maxSize}{' '}
          member{maxSize === 1 ? '' : 's'}. You can decline with a note instead.
        </Text>
        <View style={styles.rosterRow}>
          {roster.map((m, i) => (
            <View key={i} style={[styles.rosterMember, m.pending ? styles.rosterPending : null]}>
              <Avatar initials={m.av} size={30} tone={colorForName(m.name)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rosterName} numberOfLines={2}>
                  {m.name}
                </Text>
                {/* The invitation payload only says WHO invited you (invited_by), not who
                    created the group — so this row is the inviter, who may not be the
                    creator. Label it accurately as the inviter, not "Group creator"
                    (the real creator shows once you accept and the group loads). ISS_003. */}
                {m.lead ? <Text style={styles.rosterRole}>Invited you</Text> : null}
                {m.pending ? <Text style={styles.rosterRole}>Invite pending</Text> : null}
              </View>
            </View>
          ))}
        </View>
        {editable ? (
          <View style={styles.inviteBtns}>
            <Touchable
              accessibilityLabel="Accept and join"
              onPress={h.onAcceptInvite}
              style={styles.acceptBtn}
            >
              <Icon.check size={15} color={inkOn(PT.solid)} />
              <Text style={[styles.acceptText, { color: inkOn(PT.solid) }]}>Accept &amp; join</Text>
            </Touchable>
            <Touchable
              accessibilityLabel="Decline"
              onPress={h.onDeclineInvite}
              style={styles.declineBtn}
            >
              <Text style={styles.declineText}>Decline…</Text>
            </Touchable>
          </View>
        ) : (
          <Text style={styles.closedNote}>
            The team-formation window has closed — this invitation can no longer be accepted.
          </Text>
        )}
      </View>
    );
  }

  // 2) no group → form
  if (studentFormed && !p.myGroup && (st === 'running' || st === 'due-soon')) {
    return editable ? (
      <View style={[styles.card, { backgroundColor: PT.soft, borderColor: `${PT.solid}55` }]}>
        <View style={styles.row1}>
          <Icon.users size={17} color={PT.solid} />
          <Text style={styles.formTitle}>Form your group</Text>
        </View>
        <Text style={styles.inviteBody}>
          Student-formed teams of {p.mode.groupSize.min}–{p.mode.groupSize.max}. Form your group
          before submitting the first step.
          {p.formationDeadlineISO ? ` Editable until ${prFmtDate(p.formationDeadlineISO)}.` : ''}
        </Text>
        <Touchable
          accessibilityLabel="Form group"
          onPress={h.onFormGroup}
          style={[styles.acceptBtn, { alignSelf: 'flex-start', marginTop: 13 }]}
        >
          <Icon.plus size={14} color={inkOn(PT.solid)} />
          <Text style={[styles.acceptText, { color: inkOn(PT.solid) }]}>Form group</Text>
        </Touchable>
      </View>
    ) : (
      <View style={[styles.card, { backgroundColor: T.surfaceAlt, flexDirection: 'row', gap: 10 }]}>
        <Icon.shield size={16} color={T.muted} style={{ marginTop: 1 }} />
        <Text style={styles.closedBody}>
          <Text style={{ fontFamily: FONTS.sansBold, color: T.ink }}>Team formation closed. </Text>
          You are not in a group for this project — contact {p.from} if you still need one.
        </Text>
      </View>
    );
  }

  // 3) has group
  if (p.myGroup) {
    const g = p.myGroup;
    const gs = p.mode.kind === 'group' ? p.mode.groupSize : { min: 1, max: 1 };
    const pendingCount = g.members.filter((m) => m.pending).length;
    // Offer "Invite more" whenever the team still has a free slot (confirmed + pending
    // < max). Multiple invitations can be outstanding at once, and when someone
    // declines their slot frees up — so this must NOT be gated on pendingCount. The
    // invite roster separately blocks re-inviting an already-pending student (#17).
    const freeSlots = gs.max - g.members.length;
    const canInviteMore = studentFormed && editable && freeSlots > 0;
    // Until someone accepts, the creator IS the group — leaving would orphan it, and the
    // pending invitations would outlive it (there's no cancel/disband endpoint). So the
    // creator only gets "Leave" once at least one invited member has accepted. Everyone
    // else can leave whenever the group is still editable.
    const iAmCreator = g.members.some((m) => m.you && m.role === 'Creator');
    const confirmedCount = g.members.filter((m) => !m.pending).length;
    const canLeave = !iAmCreator || confirmedCount > 1;
    const showMentor =
      !!mentorOf(p) ||
      canSetMentor(p) ||
      mentorMode(p) === 'mapped' ||
      mentorNominationsOf(p).length > 0;
    return (
      <View style={styles.card}>
        <View style={styles.groupHead}>
          <Eyebrow>Your group{g.name ? ` · ${g.name}` : ''}</Eyebrow>
          <Text style={styles.groupSource}>
            {p.mode.kind === 'group' && p.mode.formation === 'faculty-defined'
              ? 'Assigned by faculty'
              : 'Student-formed'}
          </Text>
        </View>
        <View>
          {g.members.map((m, i) => (
            <View key={i} style={[styles.memberRow, i ? styles.memberDivider : null]}>
              <Avatar
                initials={m.you ? 'You' : m.av}
                size={32}
                tone={m.you ? PT : colorForName(m.name)}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.memberName}>{m.you ? 'You' : m.name}</Text>
                {m.role ? <Text style={styles.memberRole}>{m.role}</Text> : null}
              </View>
              {m.pending ? (
                <View style={[styles.memberPill, { backgroundColor: ST.warningSoft }]}>
                  <Icon.clock size={11} color={ST.warning} />
                  <Text style={[styles.memberPillText, { color: ST.warning }]}>Awaiting</Text>
                </View>
              ) : (
                <View style={[styles.memberPill, { backgroundColor: ST.successSoft }]}>
                  <Icon.check size={11} color={ST.success} />
                  <Text style={[styles.memberPillText, { color: ST.success }]}>
                    {m.you ? 'You' : 'Confirmed'}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </View>
        {studentFormed ? (
          <View style={styles.inviteRow}>
            <Text style={styles.memberCount}>
              {g.members.length} / {gs.max} members
            </Text>
            {canInviteMore ? (
              <Touchable
                accessibilityLabel="Invite more"
                onPress={h.onInviteMore}
                style={styles.inviteMoreBtn}
              >
                <Icon.plus size={14} color={inkOn(PT.solid)} />
                <Text style={[styles.inviteMoreText, { color: inkOn(PT.solid) }]}>Invite more</Text>
              </Touchable>
            ) : null}
          </View>
        ) : null}
        {pendingCount > 0 ? (
          <View style={styles.waitingBox}>
            <Icon.clock size={14} color={ST.warning} style={{ marginTop: 1 }} />
            <Text style={styles.waitingText}>
              Waiting for {pendingCount} classmate(s) to respond.
              {freeSlots > 0
                ? ` You can still invite ${freeSlots} more, or a slot frees up if someone declines.`
                : ' If someone declines, that slot frees up to invite another (until the team locks).'}
            </Text>
          </View>
        ) : null}
        {p.rejectedInvites && p.rejectedInvites.length > 0 ? (
          <View style={styles.rejectedBox}>
            <Text style={styles.rejectedTitle}>Rejected</Text>
            {p.rejectedInvites.map((r, i) => (
              <View key={i} style={[styles.rejectedRow, i ? styles.rejectedDivider : null]}>
                <Text style={styles.rejectedName}>
                  {r.name}
                  <Text style={styles.rejectedNote}>{`  —  ${r.note || 'No reason given'}`}</Text>
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {showMentor ? (
          <View style={styles.mentorDivider}>
            <MentorBlock
              p={p}
              log={mentorLog}
              onChoose={h.onChooseMentor}
              onLog={h.onOpenMentorLog}
            />
          </View>
        ) : null}
        {studentFormed ? (
          <View style={styles.groupFooter}>
            {editable ? (
              <>
                <View style={styles.row1}>
                  <Icon.clock size={13} color={T.mutedSoft} />
                  <Text style={styles.editableText}>
                    {p.formationDeadlineISO
                      ? `Editable until ${prFmtDate(p.formationDeadlineISO)}`
                      : 'Editable'}
                  </Text>
                </View>
                {canLeave ? (
                  <Touchable
                    accessibilityLabel="Leave group"
                    onPress={h.onLeaveGroup}
                    style={styles.leaveBtn}
                  >
                    <Icon.x size={13} color={ST.danger} />
                    <Text style={styles.leaveText}>Leave</Text>
                  </Touchable>
                ) : null}
              </>
            ) : (
              <View style={styles.row1}>
                <Icon.shield size={13} color={T.mutedSoft} />
                <Text style={styles.editableText}>Team locked · members can no longer change</Text>
              </View>
            )}
          </View>
        ) : null}
      </View>
    );
  }
  return null;
};

// MentorBlock is defined above; expose its styles via the shared sheet below.

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  row1: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  row1Top: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  hero: { paddingHorizontal: 18, paddingBottom: 20, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 13 },
  heroBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSubject: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: '#fff' },
  heroFrom: { fontSize: 9.5, fontFamily: FONTS.mono, color: 'rgba(255,255,255,0.78)' },
  heroStatus: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  heroStatusText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    color: '#fff',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  heroTitle: {
    fontFamily: FONTS.serif,
    fontSize: 24,
    color: '#fff',
    letterSpacing: -0.4,
    lineHeight: 28,
  },
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    padding: 15,
  },
  progCard: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ringText: { fontSize: 12.5, fontFamily: FONTS.monoBold, color: T.ink },
  progTitle: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: T.ink },
  progDates: { fontSize: 11, color: T.muted, marginTop: 3, fontFamily: FONTS.mono },
  gradeBig: { fontSize: 20, fontFamily: FONTS.monoBold, color: T.ink },
  gradeMax: { fontSize: 12, color: T.mutedSoft },
  aboutText: { fontSize: 13.5, color: T.ink, lineHeight: 22, marginTop: 8 },
  instructionsBox: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 12,
    padding: 11,
    backgroundColor: T.surfaceAlt,
    borderRadius: 11,
  },
  instructionsText: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  metaRow: { flexDirection: 'row', gap: 14, flexWrap: 'wrap', marginTop: 12 },
  metaLine: { fontSize: 11.5, color: T.muted },
  // mentor block
  mentorHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 9,
    flexWrap: 'wrap',
  },
  scopePill: {
    backgroundColor: PT.soft,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 999,
  },
  scopePillText: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    color: PT.ink,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  logLink: { fontSize: 11, fontFamily: FONTS.sansSemibold, color: T.muted },
  mentorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mentorNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  mentorName: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  pendingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: ST.warningSoft,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
  },
  pendingText: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    color: ST.warning,
    textTransform: 'uppercase',
  },
  mentorRole: { fontSize: 11.5, color: T.muted },
  srcPill: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  srcPillText: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  changeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  changeText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  noMentorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 11,
    backgroundColor: PT.soft,
    borderWidth: 1,
    borderColor: `${PT.solid}66`,
    borderStyle: 'dashed',
    borderRadius: 12,
    flexWrap: 'wrap',
  },
  noMentorIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noMentorTitle: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: T.ink },
  noMentorSub: { fontSize: 11, color: T.muted },
  addMentorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: PT.solid,
  },
  addMentorText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold },
  mentorMuted: { fontSize: 12, color: T.muted },
  mentorNoteRow: { flexDirection: 'row', gap: 6, marginTop: 9 },
  mentorNote: { flex: 1, fontSize: 11, color: T.mutedSoft, lineHeight: 17 },
  // nomination history (student-sourced): every request + its approval status
  nomHistory: { marginTop: 12 },
  nomRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  nomDivider: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  nomName: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  nomEmail: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  nomMeta: { fontSize: 10.5, color: T.mutedSoft, marginTop: 2 },
  nomPill: { flexShrink: 0, paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999 },
  nomPillText: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  // group
  inviteHead: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 7 },
  inviteIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: `${ORANGE.solid}22`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteTitle: { flex: 1, fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink, lineHeight: 18 },
  inviteBody: { fontSize: 12.5, color: T.muted, lineHeight: 19 },
  // Column so each member gets a full-width row and its name column can wrap to two
  // lines inside the card instead of overflowing the tile on very long names.
  rosterRow: { gap: 10, marginTop: 12 },
  rosterMember: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Invited-but-not-yet-accepted classmates read as secondary, not as team members.
  rosterPending: { opacity: 0.5 },
  rosterName: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  rosterRole: { fontSize: 10, color: T.mutedSoft },
  inviteBtns: { flexDirection: 'row', gap: 10, marginTop: 14 },
  acceptBtn: {
    flex: 1,
    height: 42,
    borderRadius: 11,
    backgroundColor: PT.solid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 18,
  },
  acceptText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold },
  declineBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.muted },
  closedNote: { marginTop: 13, fontSize: 12, color: T.mutedSoft, fontStyle: 'italic' },
  formTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  closedBody: { flex: 1, fontSize: 12.5, color: T.muted, lineHeight: 19 },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 11 },
  groupSource: { marginLeft: 'auto', fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 9 },
  memberDivider: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  memberName: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  memberRole: { fontSize: 11, color: T.mutedSoft },
  memberPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  memberPillText: { fontSize: 10, fontFamily: FONTS.monoBold },
  waitingBox: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 11,
    padding: 10,
    backgroundColor: ST.warningSoft,
    borderRadius: 10,
  },
  waitingText: { flex: 1, fontSize: 11.5, color: T.ink, lineHeight: 18 },
  // "Rejected" tile — same fill/border as the Leave button (danger-tinted surface + red
  // border); title in the Leave red; names/notes in the Waiting tile's ink so only the
  // heading reads as "danger".
  rejectedBox: {
    marginTop: 11,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: `${ST.danger}55`,
    backgroundColor: `${ST.danger}0C`,
  },
  rejectedTitle: {
    fontSize: 12.5,
    fontFamily: FONTS.sansBold,
    color: ST.danger,
    marginBottom: 6,
  },
  rejectedRow: { paddingVertical: 7 },
  rejectedDivider: { borderTopWidth: 1, borderTopColor: `${ST.danger}22` },
  rejectedName: { fontSize: 12, lineHeight: 18, color: T.ink, fontFamily: FONTS.sansSemibold },
  rejectedNote: { color: T.ink, fontFamily: FONTS.sans },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 13,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  memberCount: { fontSize: 12.5, fontFamily: FONTS.mono, color: T.muted },
  inviteMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: PT.solid,
  },
  inviteMoreText: { fontSize: 13, fontFamily: FONTS.sansSemibold },
  mentorDivider: { marginTop: 13, paddingTop: 13, borderTopWidth: 1, borderTopColor: T.lineSoft },
  groupFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 13,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
    flexWrap: 'wrap',
  },
  editableText: { fontSize: 11.5, color: T.muted },
  leaveBtn: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: `${ST.danger}55`,
    backgroundColor: `${ST.danger}0C`,
  },
  leaveText: { fontSize: 12.5, fontFamily: FONTS.sansBold, color: ST.danger },
  // steps
  stepCard: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  stepHead: {
    flexDirection: 'row',
    // Top-align so the status chip (e.g. GRADED) sits on the checkpoint-name line and a
    // long name can wrap to two lines WITHOUT the chip dropping down onto the marks.
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
  stepTitle: {
    fontSize: 14,
    fontFamily: FONTS.sansBold,
    color: T.ink,
    flexShrink: 1,
    lineHeight: 18,
  },
  gatePill: {
    backgroundColor: ORANGE.soft,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
  },
  gatePillText: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    color: ORANGE.ink,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  // flexWrap + the parent's minWidth:0 keep the due/marks/score meta inside the title
  // column so a long graded row (e.g. "112/100") wraps instead of overflowing onto the
  // "GRADED" status pill beside it.
  stepMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 3,
    flexWrap: 'wrap',
  },
  stepMeta: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  availPill: { flexShrink: 0, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999 },
  availPillText: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stepBody: { paddingHorizontal: 14, paddingBottom: 14, paddingLeft: 53 },
  stepDesc: { fontSize: 12.5, color: T.muted, lineHeight: 19 },
  stepInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginTop: 9,
    flexWrap: 'wrap',
  },
  stepInfo: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  // flexShrink + minWidth:0 let this block collapse onto its own line (the parent
  // stepInfoRow wraps) instead of overflowing the tile when there are many formats.
  stepFormatRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    flexShrink: 1,
    minWidth: 0,
  },
  stepFormatIcon: { marginTop: 1.5 },
  stepFormats: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
  },
  // Rubric criteria chips ("Cr 1 · 50%") on the step card — mirrors web.
  stepRubricRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 11 },
  stepRubricChip: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  stepRubricChipText: { fontSize: 11, fontFamily: FONTS.mono, color: T.muted },
  gradedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginTop: 11,
    padding: 10,
    backgroundColor: ST.successSoft,
    borderRadius: 10,
    flexWrap: 'wrap',
  },
  gradedMarks: { fontSize: 13, fontFamily: FONTS.monoBold, color: ST.success },
  gradedFb: { flex: 1, fontSize: 11.5, color: T.muted },
  fbLink: { fontSize: 12, fontFamily: FONTS.sansBold, color: PT.ink },
  submittedBox: {
    flexDirection: 'row',
    // Centres the tick and the View/edit link against the message block, whether it
    // renders on one line or wraps to two. No flexWrap — the link must stay on the
    // same row, not get pushed under the text.
    alignItems: 'center',
    gap: 9,
    marginTop: 11,
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: PT.soft,
    borderRadius: 10,
  },
  // flex:1 → the message gets whatever width is left after the tick + link, so it wraps
  // at the device's own width instead of at a hardcoded break.
  submittedText: { flex: 1, fontSize: 12, lineHeight: 17, color: T.ink },
  submittedAction: { flexShrink: 0 },
  submitStepBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 42,
    paddingHorizontal: 18,
    borderRadius: 11,
    backgroundColor: PT.solid,
  },
  submitStepText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold },
  blockedText: { fontSize: 12, color: T.muted, fontStyle: 'italic' },
  opensBox: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 11,
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
  },
  opensText: { flex: 1, fontSize: 11.5, color: T.muted, lineHeight: 18 },
  closedBox: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: T.surfaceAlt,
    borderRadius: 10,
  },
  closedText: {
    flex: 1,
    fontSize: 12,
    color: T.muted,
    lineHeight: 18,
    fontFamily: FONTS.sansSemibold,
  },
});
