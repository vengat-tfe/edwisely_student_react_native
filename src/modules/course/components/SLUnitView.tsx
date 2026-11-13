// Self-learning MODULE page — the rail as a checklist (Learn / Practice / Apply / Assessment
// with its tries and catch-up rounds / Then), with the next step pinned to the bottom.
// Prototype layout (unitView / row / group / unitCta), groups and copy from the web rail
// (handoff §7). Also exports the shared top bar + footer the step and course-end pages reuse.
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import {
  blocksByRole,
  catchupRounds,
  catchupStepOf,
  contentSub,
  courseEndPart,
  DECISION_LABEL,
  defaultBlock,
  fmtDur,
  isDue,
  isGraded,
  isOpen,
  isStuckish,
  kindLabel,
  learnDone,
  moduleLabel,
  partTitle,
  pctRound,
  questionsLabel,
  ROLE_LABEL,
  roleOf,
  rulesOf,
  statusOf,
  triesUsed,
  unitMeta,
  unitParts,
  unitRulesOf,
} from '../selflearn/flow';
import type { SLBlock, SLPart, SLPath } from '../selflearn/types';
import { FONTS, ST, T, type Tone } from '../theme';
import {
  mBody,
  mk,
  mTitle,
  SLButton,
  SLChip,
  SLStepIcon,
  slStyles,
  type SLIconState,
} from './SLAtoms';

// ───── Step addressing inside a module ─────

export type SLStepRef =
  | { kind: 'block'; blockId: number }
  | { kind: 'result'; attemptId: number; from?: 'stuck' }
  | { kind: 'stuck' }
  | { kind: 'cleared' };

/** Where a module opens when no step is chosen (§7.3). */
export const defaultStepOf = (part: SLPart): SLStepRef => {
  const b = defaultBlock(part);
  if (b) return { kind: 'block', blockId: b.id };
  return statusOf(part) === 'cleared' ? { kind: 'cleared' } : { kind: 'stuck' };
};

// ───── Shared chrome: top bar + pinned footer ─────

export const SLTopBar = ({
  kicker,
  title,
  onBack,
  kickColor = T.mutedSoft,
  topInset,
  right,
}: {
  kicker: string;
  title: string;
  onBack: () => void;
  kickColor?: string;
  topInset: number;
  right?: ReactNode;
}): JSX.Element => (
  <View style={[styles.topBar, { paddingTop: topInset + 12 }]}>
    <Touchable accessibilityLabel="Back" onPress={onBack} style={styles.topBack}>
      <Icon.chevronLeft size={17} color={T.ink} />
    </Touchable>
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={mk(kickColor)} numberOfLines={1}>
        {kicker}
      </Text>
      <Text style={styles.topTitle} numberOfLines={1}>
        {title}
      </Text>
    </View>
    {right}
  </View>
);

export const SLFooter = ({
  bottomInset,
  children,
}: {
  bottomInset: number;
  children: ReactNode;
}): JSX.Element => (
  <View style={[styles.footer, { paddingBottom: 16 + bottomInset }]}>{children}</View>
);

// ───── Checklist row + group (prototype row / group) ─────

export const SLRow = ({
  state,
  title,
  sub,
  onPress,
  disabled,
  tone,
}: {
  state: SLIconState;
  title: string;
  sub?: string;
  onPress?: () => void;
  disabled?: boolean;
  tone: Tone;
}): JSX.Element => {
  const strong = state === 'current' || state === 'warn' || state === 'stuck';
  const bg =
    state === 'current'
      ? tone.soft
      : state === 'warn'
        ? `${ST.warning}12`
        : state === 'stuck'
          ? `${ST.danger}0d`
          : 'transparent';
  return (
    <Touchable
      accessibilityLabel={title}
      disabled={disabled || !onPress}
      onPress={onPress ?? (() => undefined)}
      style={[styles.row, { backgroundColor: bg }, disabled ? { opacity: 0.55 } : null]}
    >
      <SLStepIcon state={state} tone={tone} size={22} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={[
            styles.rowTitle,
            {
              fontFamily: strong ? FONTS.sansBold : FONTS.sansMedium,
              color: state === 'locked' || state === 'todo' ? T.muted : T.ink,
            },
          ]}
        >
          {title}
        </Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
      {!disabled && onPress ? <Icon.chevronRight size={15} color={T.mutedSoft} /> : null}
    </Touchable>
  );
};

export const SLGroup = ({
  label,
  right,
  accent,
  children,
}: {
  label: string;
  right?: string | null;
  accent?: string | null;
  children: ReactNode;
}): JSX.Element => (
  <View style={[styles.group, { borderColor: accent ? `${accent}55` : T.line }]}>
    <View style={styles.groupHead}>
      <Text style={mk(accent ?? T.muted)}>{label}</Text>
      <View style={{ flex: 1 }} />
      {right ? <Text style={styles.groupRight}>{right}</Text> : null}
    </View>
    {children}
  </View>
);

// ───── The module's pinned next action (prototype unitCta) ─────

export interface SLCta {
  label: string;
  col: string;
  act: () => void;
}

export interface UnitNavProps {
  path: SLPath;
  tone: Tone;
  /** Open a step of a module (null = the module's default step). */
  openStep: (partId: number, step: SLStepRef | null) => void;
  goPart: (partId: number) => void;
  goPath: () => void;
  goFinal: () => void;
}

export const unitCta = (p: UnitNavProps, part: SLPart): SLCta => {
  const { path, tone } = p;
  const s = statusOf(part);
  const units = unitParts(path);
  const i = units.findIndex((u) => u.id === part.id);
  const prev = units[i - 1];
  const next = units[i + 1];
  if (s === 'locked' && prev)
    return { label: `Go to Module ${prev.unit_no}`, col: tone.solid, act: () => p.goPart(prev.id) };
  const step = defaultStepOf(part);
  const open = (): void => p.openStep(part.id, step);
  if (step.kind === 'block') {
    const b = part.blocks.find((x) => x.id === step.blockId);
    const role = b ? roleOf(b) : 'learn';
    if (s === 'evaluating') return { label: 'View status', col: ST.warning, act: open };
    if (role === 'learn') {
      const [done] = learnDone(part);
      return {
        label: done ? `Continue · ${b?.title ?? ''}` : `Start with ${b?.title ?? ''}`,
        col: tone.solid,
        act: open,
      };
    }
    if (role === 'practice') return { label: 'Start the practice set', col: tone.solid, act: open };
    if (role === 'assessment')
      return { label: 'Take the module assessment', col: tone.solid, act: open };
    if (role === 'retest') return { label: 'Start the focused retest', col: ST.warning, act: open };
    if (role === 'catchup') {
      const st = b ? catchupStepOf(part, b.id) : null;
      return {
        label: st ? `Continue catch-up · ${st.k} of ${st.n}` : 'Continue catch-up',
        col: ST.warning,
        act: open,
      };
    }
    if (role === 'reassessment')
      return { label: 'Take the reassessment', col: ST.warning, act: open };
    return { label: 'Continue', col: tone.solid, act: open };
  }
  if (step.kind === 'stuck') return { label: 'See what’s next', col: ST.danger, act: open };
  if (next && statusOf(next) !== 'locked')
    return {
      label:
        statusOf(next) === 'cleared' ? moduleLabel(next) : `Continue to Module ${next.unit_no}`,
      col: tone.solid,
      act: () => p.goPart(next.id),
    };
  if (!next && courseEndPart(path) && path.flow?.course_end?.status !== 'locked')
    return { label: 'Course-end assessment', col: tone.solid, act: p.goFinal };
  return { label: 'Back to your path', col: tone.solid, act: p.goPath };
};

// ───── The module page ─────

const blockState = (part: SLPart, b: SLBlock, current: number | null): SLIconState => {
  if (!isOpen(b)) return 'locked';
  if (b.progress.pending_evaluation || b.progress.evaluation_failed) return 'warn';
  if (b.progress.completed) return 'done';
  return b.id === current ? 'current' : 'todo';
};

/** The topics a catch-up practice covers — on its card, like the web (ISS_046). */
const practiceTopics = (b: SLBlock): string =>
  (b.catchup_practice?.topics ?? []).map((t) => t.name).join(', ');

export const UnitView = (p: UnitNavProps & { partId: number; insets: EdgeInsets }): JSX.Element => {
  const { path, tone, insets } = p;
  const units = unitParts(path);
  const N = units.length;
  const part = units.find((u) => u.id === p.partId) ?? units[0];
  if (!part) return <></>;
  const rules = rulesOf(path);
  const ur = unitRulesOf(path, part);
  const s = statusOf(part);
  const m = unitMeta(part, rules);
  const flow = part.flow;
  const current = flow?.current_block_id ?? null;
  const learn = blocksByRole(part, 'learn');
  const practice = blocksByRole(part, 'practice');
  const apply = blocksByRole(part, 'apply');
  const [learned] = learnDone(part);
  const locked = s === 'locked';
  const idx = units.findIndex((u) => u.id === part.id);
  const nextU = units[idx + 1];
  const used = triesUsed(part);
  const k = unitCta(p, part);
  const openBlock = (b: SLBlock): void => p.openStep(part.id, { kind: 'block', blockId: b.id });

  const rowFor = (b: SLBlock, sub?: string): JSX.Element => (
    <SLRow
      key={b.id}
      state={blockState(part, b, current)}
      title={b.title}
      sub={sub ?? contentSub(b)}
      onPress={isOpen(b) ? () => openBlock(b) : undefined}
      disabled={!isOpen(b)}
      tone={tone}
    />
  );

  let body: ReactNode;
  if (locked) {
    const prev = units[idx - 1];
    body = (
      <>
        <View style={slStyles.card}>
          <SLStepIcon state="locked" tone={tone} size={40} />
          <Text style={[mk(T.mutedSoft), { marginTop: 12 }]}>Module {part.unit_no} · locked</Text>
          <Text style={[mTitle(20), { marginTop: 4, marginBottom: 6 }]}>
            {prev ? `Opens when ${moduleLabel(prev)} is cleared` : 'Not open yet'}
          </Text>
          <Text style={mBody()}>
            Modules open in order so each one builds on the last.{' '}
            {rules.policy === 'advance'
              ? `If a module won’t clear after ${ur.budget} attempts, your college lets you move on.`
              : 'Your college keeps the next module closed until the one before it is cleared.'}
          </Text>
        </View>
        <SLGroup label="What’s inside" right={`${learn.length + practice.length + 1} steps`}>
          {learn.map((b) => (
            <SLRow
              key={b.id}
              state="locked"
              title={b.title}
              sub={contentSub(b)}
              disabled
              tone={tone}
            />
          ))}
          {practice.map((b) => (
            <SLRow
              key={b.id}
              state="locked"
              title="Practice set"
              sub="Not marked"
              disabled
              tone={tone}
            />
          ))}
          <SLRow
            state="locked"
            title="Module assessment"
            sub="Opens with the module"
            disabled
            tone={tone}
          />
        </SLGroup>
      </>
    );
  } else {
    // Assessment group: each decided try, with the catch-up round it led to right after it.
    const rounds = catchupRounds(part);
    const decided = flow?.attempts ?? [];
    const decidedIds = new Set(decided.map((a) => a.attempt_id));
    const timeOf = (attemptId: number): number =>
      part.blocks.flatMap((b) => b.progress.attempts).find((a) => a.attempt_id === attemptId)
        ?.time_spent_sec ?? 0;
    const assessRows: ReactNode[] = [];
    let round = 0;
    decided.forEach((a, j) => {
      assessRows.push(
        <SLRow
          key={`a${a.attempt_id}`}
          state={a.pct >= ur.pass ? 'done' : a.pct >= ur.floor ? 'warn' : 'fail'}
          title={`Attempt ${j + 1} · ${ROLE_LABEL[a.role] ?? 'Assessment'}`}
          sub={`${pctRound(a.pct)}% · ${DECISION_LABEL[a.decision] ?? a.decision}${timeOf(a.attempt_id) ? ` · ${fmtDur(timeOf(a.attempt_id))}` : ''}`}
          onPress={() => p.openStep(part.id, { kind: 'result', attemptId: a.attempt_id })}
          tone={tone}
        />,
      );
      if (a.decision === 'catchup') {
        const steps = rounds[round] ?? [];
        round += 1;
        const shown = steps.some((b) => isOpen(b) || b.progress.completed);
        if (steps.length && shown) {
          const done = steps.filter((b) => b.progress.completed).length;
          assessRows.push(
            <View key={`r${round}`} style={styles.round}>
              <View style={styles.roundHead}>
                <Text style={mk(done === steps.length ? T.muted : ST.warning)}>
                  Catch-up · round {round}
                </Text>
                <View style={{ flex: 1 }} />
                <Text style={styles.groupRight}>
                  {done}/{steps.length}
                </Text>
              </View>
              {steps.map((b, x) =>
                rowFor(
                  b,
                  `Step ${x + 1} of ${steps.length} · ${b.block_kind === 'assessment' ? `Practice${b.catchup_practice?.question_count ? ` · ${b.catchup_practice.question_count} questions` : ''}${practiceTopics(b) ? ` · ${practiceTopics(b)}` : ''}` : kindLabel(b)}${b.progress.time_spent_sec ? ` · ${fmtDur(b.progress.time_spent_sec)} spent` : ''}`,
                ),
              )}
            </View>,
          );
        }
      }
    });
    // Submitted but not decided yet (being evaluated).
    part.blocks
      .filter(isGraded)
      .forEach((b) =>
        b.progress.attempts
          .filter((a) => a.status === 'submitted' && !decidedIds.has(a.attempt_id))
          .forEach((a) =>
            assessRows.push(
              <SLRow
                key={`u${a.attempt_id}`}
                state="warn"
                title={`Attempt ${decided.length + 1} · ${ROLE_LABEL[roleOf(b)] ?? 'Assessment'}`}
                sub={
                  b.progress.evaluation_failed
                    ? 'Submitted · evaluating, taking longer'
                    : 'Submitted · evaluating'
                }
                onPress={() => p.openStep(part.id, { kind: 'result', attemptId: a.attempt_id })}
                tone={tone}
              />,
            ),
          ),
      );
    const cur = current ? part.blocks.find((b) => b.id === current) : undefined;
    const assessment = part.blocks.find((b) => roleOf(b) === 'assessment');
    if (s === 'cleared')
      assessRows.push(
        <SLRow
          key="cleared"
          state="done"
          title="Module cleared"
          sub={`Best ${pctRound(flow?.best_pct)}%`}
          onPress={() => p.openStep(part.id, { kind: 'cleared' })}
          tone={tone}
        />,
      );
    else if (s === 'retest_due' && cur)
      assessRows.push(
        <SLRow
          key="retest"
          state="warn"
          title="Focused retest"
          sub={`Attempt ${used + 1} of ${ur.budget}`}
          onPress={() => openBlock(cur)}
          tone={tone}
        />,
      );
    else if (s === 'catchup')
      assessRows.push(
        <SLRow
          key="reassess"
          state="locked"
          title="Reassessment"
          sub="After the catch-up"
          disabled
          tone={tone}
        />,
      );
    else if (s === 'reassess_due' && cur)
      assessRows.push(
        <SLRow
          key="reassess"
          state="warn"
          title="Reassessment"
          sub={`Attempt ${used + 1} of ${ur.budget}`}
          onPress={() => openBlock(cur)}
          tone={tone}
        />,
      );
    else if (isStuckish(s) || s === 'carried') {
      const title =
        s === 'carried'
          ? 'Moved on · not cleared'
          : s === 'blocked'
            ? 'Blocked · needs review'
            : s === 'review_requested'
              ? rules.policy === 'block'
                ? 'Blocked · review requested'
                : 'Review requested'
              : 'Stuck · no attempts left';
      assessRows.push(
        <SLRow
          key="stuck"
          state="stuck"
          title={title}
          sub={`${flow?.attempts_used ?? 0} attempts`}
          onPress={() => p.openStep(part.id, defaultStepOf(part))}
          tone={tone}
        />,
      );
    } else if (decided.length === 0 && assessment && s !== 'evaluating')
      assessRows.push(
        <SLRow
          key="assess"
          state={isDue(part, assessment) && current === assessment.id ? 'current' : 'todo'}
          title="Module assessment"
          sub={`${questionsLabel(assessment)} questions · pass ${ur.pass}%`}
          onPress={() => openBlock(assessment)}
          tone={tone}
        />,
      );

    // Moves with every try: 1/3 and 2/3 tries must not look the same (ISS_029).
    const testFrac = s === 'cleared' ? 1 : ur.budget ? Math.min(1, used / ur.budget) : 0;
    const segs: [number, string, number][] = [
      [
        learn.length ? learned / learn.length : 0,
        learned === learn.length ? ST.success : tone.solid,
        2,
      ],
      ...(practice.length
        ? ([[practice.every((b) => b.progress.completed) ? 1 : 0, ST.success, 1]] as [
            number,
            string,
            number,
          ][])
        : []),
      [testFrac, s === 'cleared' ? ST.success : m.fg, 1],
    ];
    const isActive = m.k === 'active';
    body = (
      <>
        <View
          style={[
            slStyles.card,
            {
              backgroundColor: isActive ? T.surface : m.bg,
              borderColor: isActive ? T.line : `${m.bd}55`,
            },
          ]}
        >
          <View style={styles.statusRow}>
            <SLChip label={m.label} fg={m.fg} bg={isActive ? m.bg : T.surface} />
            <View style={{ flex: 1 }} />
            <Text style={styles.tries}>
              {used}/{ur.budget} tries
            </Text>
          </View>
          <View style={styles.segs}>
            {segs.map(([v, col, flex], j) => (
              <View key={j} style={[styles.seg, { flex }]}>
                <View
                  style={{
                    width: `${v * 100}%`,
                    height: '100%',
                    backgroundColor: col,
                    borderRadius: 3,
                  }}
                />
              </View>
            ))}
          </View>
          <View style={styles.segLabels}>
            <Text style={[styles.segLabel, { flex: 2 }]}>
              LEARN {learned}/{learn.length}
            </Text>
            {practice.length ? <Text style={[styles.segLabel, { flex: 1 }]}>PRACTICE</Text> : null}
            <Text style={[styles.segLabel, { flex: 1 }]}>TEST</Text>
          </View>
        </View>

        {learn.length ? (
          <SLGroup label="Learn" right={`${learned}/${learn.length}`}>
            {learn.map((b) => rowFor(b))}
          </SLGroup>
        ) : null}

        {practice.length ? (
          <SLGroup label="Practice" right="not marked">
            {practice.map((b) =>
              rowFor(
                b,
                `${b.assessment?.question_count ? `${b.assessment.question_count} questions · ` : ''}not marked`,
              ),
            )}
          </SLGroup>
        ) : null}

        {apply.length ? (
          <SLGroup label="Apply">
            {apply.map((b) => rowFor(b, `${kindLabel(b)} · optional`))}
          </SLGroup>
        ) : null}

        <SLGroup label="Assessment" right={`${used}/${ur.budget} tries`}>
          {assessRows}
        </SLGroup>

        <SLGroup label="Then">
          {nextU ? (
            <SLRow
              state={
                statusOf(nextU) === 'locked'
                  ? 'locked'
                  : statusOf(nextU) === 'cleared'
                    ? 'done'
                    : 'todo'
              }
              title={moduleLabel(nextU)}
              sub={statusOf(nextU) === 'locked' ? 'Opens when this module clears' : 'Open'}
              onPress={() => p.goPart(nextU.id)}
              tone={tone}
            />
          ) : courseEndPart(path) ? (
            <SLRow
              state={
                path.flow?.course_end?.status === 'passed'
                  ? 'done'
                  : path.flow?.course_end?.status === 'locked'
                    ? 'locked'
                    : 'todo'
              }
              title="Course-end assessment"
              sub={
                path.flow?.course_end?.status === 'passed'
                  ? 'Passed'
                  : path.flow?.course_end?.status === 'locked'
                    ? 'After all modules clear'
                    : 'Open'
              }
              onPress={p.goFinal}
              tone={tone}
            />
          ) : (
            <SLRow state="todo" title="Back to your path" onPress={p.goPath} tone={tone} />
          )}
        </SLGroup>
      </>
    );
  }

  return (
    <>
      <SLTopBar
        // A part titled just "Module 1" would say it twice (ISS_001).
        kicker={`${partTitle(part) ? `Module ${part.unit_no} of ${N}` : `${part.unit_no} of ${N}`}${part.progress.time_spent_sec >= 60 ? ` · ${fmtDur(part.progress.time_spent_sec)} spent` : ''}`}
        title={partTitle(part) || `Module ${part.unit_no}`}
        onBack={p.goPath}
        topInset={insets.top}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={slStyles.stack}
        showsVerticalScrollIndicator={false}
      >
        {body}
      </ScrollView>
      <SLFooter bottomInset={insets.bottom}>
        <SLButton label={k.label} color={k.col} onPress={k.act} arrow style={{ flex: 1 }} />
      </SLFooter>
    </>
  );
};

const styles = StyleSheet.create({
  // top bar (padding 12/14, surface, bottom hairline)
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: T.surface,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
  },
  topBack: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { fontSize: 15.5, fontFamily: FONTS.sansBold, color: T.ink, letterSpacing: -0.2 },
  // footer (padding 10/14/16)
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingTop: 10,
    paddingHorizontal: 14,
    backgroundColor: T.surface,
    borderTopWidth: 1,
    borderTopColor: T.line,
  },
  // row (padding 11/13, gap 11, top hairline)
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderTopWidth: 1,
    borderTopColor: T.lineSoft,
  },
  rowTitle: { fontSize: 13, lineHeight: 17 },
  rowSub: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    marginTop: 2,
    letterSpacing: 0.3,
  },
  // group (r14, header padding 10/13/8)
  group: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    paddingHorizontal: 13,
    paddingBottom: 8,
  },
  groupRight: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  // a catch-up round framed inside the Assessment group (web "Catch-up · round k" box)
  round: {
    marginHorizontal: 10,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: T.surface,
  },
  roundHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 9,
    paddingHorizontal: 12,
    paddingBottom: 7,
  },
  // status card
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tries: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  segs: { flexDirection: 'row', gap: 4, marginTop: 11 },
  seg: { height: 6, borderRadius: 3, backgroundColor: T.surfaceAlt, overflow: 'hidden' },
  segLabels: { flexDirection: 'row', gap: 4, marginTop: 5 },
  segLabel: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
});
