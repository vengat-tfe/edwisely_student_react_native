// Self-learning UNIT page — a checklist of every step in the unit (Learn / Practice /
// Catch-up / Assessment / Then), with the next step pinned to the bottom. 1:1 with the
// prototype's unitView / row / group / unitCta. Also exports the shared top bar + footer
// the step and course-end pages reuse.
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { Icon } from '../Icons';
import {
  allCleared,
  best,
  budget,
  defaultStep,
  learnItems,
  SL_DECISION_LABEL,
  SL_KIND_LABEL,
  SL_RULES,
  unitMeta,
} from '../selflearn/engine';
import type {
  SLCourse,
  SLRemedKind,
  SLState,
  SLStep,
  SLUnit,
  SLUnitState,
} from '../selflearn/types';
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

export const SL_REMED_LABEL: Record<SLRemedKind, string> = {
  read: 'Read',
  watch: 'Watch',
  practice: 'Practice',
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
      {!disabled ? <Icon.chevronRight size={15} color={T.mutedSoft} /> : null}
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

// ───── The unit's pinned next action (prototype unitCta) ─────

export interface SLCta {
  label: string;
  col: string;
  act: () => void;
}

export interface UnitNavProps {
  course: SLCourse;
  state: SLState;
  tone: Tone;
  openStep: (ui: number, step: SLStep) => void;
  goUnit: (ui: number) => void;
  goPath: () => void;
  goFinal: (step?: SLStep) => void;
}

export const unitCta = (p: UnitNavProps, ui: number): SLCta => {
  const { course: cu, state: S, tone } = p;
  const cuu = cu.units[ui] as SLUnit;
  const u = S.units[ui] as SLUnitState;
  const st = defaultStep(cuu, u);
  const items = learnItems(cuu);
  const nextU = cu.units[ui + 1];
  const nextS = S.units[ui + 1];
  if (st === 'locked')
    return { label: `Go to Unit ${ui}`, col: tone.solid, act: () => p.goUnit(ui - 1) };
  if (st.startsWith('learn:')) {
    const it = items.find((x) => `learn:${x.id}` === st);
    const any = items.some((x) => u.learned[x.id]);
    return {
      label: any ? `Continue · ${it?.title ?? ''}` : `Start with ${it?.title ?? ''}`,
      col: tone.solid,
      act: () => p.openStep(ui, st),
    };
  }
  if (st === 'practice')
    return { label: 'Start the practice set', col: tone.solid, act: () => p.openStep(ui, st) };
  if (st === 'assess')
    return { label: 'Take the unit assessment', col: tone.solid, act: () => p.openStep(ui, st) };
  if (st === 'retest')
    return { label: 'Start the focused retest', col: ST.warning, act: () => p.openStep(ui, st) };
  if (st.startsWith('remed:')) {
    const k = Number(st.split(':')[1]);
    return {
      label: `Continue catch-up · ${k + 1} of ${u.remediation?.steps.length ?? 0}`,
      col: ST.warning,
      act: () => p.openStep(ui, st),
    };
  }
  if (st === 'reassess')
    return { label: 'Take the reassessment', col: ST.warning, act: () => p.openStep(ui, st) };
  if (st === 'stuck')
    return {
      label: u.status === 'carried' ? 'See your options' : 'See what to try next',
      col: ST.danger,
      act: () => p.openStep(ui, st),
    };
  if (nextU && nextS && nextS.status !== 'locked')
    return {
      label:
        nextS.status === 'cleared'
          ? `Unit ${nextU.no} · ${nextU.name}`
          : `Continue to Unit ${nextU.no}`,
      col: tone.solid,
      act: () => p.goUnit(ui + 1),
    };
  if (!nextU && allCleared(S))
    return { label: 'Course-end assessment', col: tone.solid, act: () => p.goFinal() };
  return { label: 'Back to your path', col: tone.solid, act: p.goPath };
};

// ───── The unit page ─────

export const UnitView = (p: UnitNavProps & { ui: number; insets: EdgeInsets }): JSX.Element => {
  const { course: cu, state: S, tone, ui, insets } = p;
  const N = cu.units.length;
  const cuu = cu.units[ui] as SLUnit;
  const u = S.units[ui] as SLUnitState;
  const m = unitMeta(u, S.policy);
  const items = learnItems(cuu);
  const learned = items.filter((it) => u.learned[it.id]).length;
  const locked = u.status === 'locked';
  const st = defaultStep(cuu, u);
  const tries = budget(u);
  const nextU = cu.units[ui + 1];
  const nextS = S.units[ui + 1];
  const k = unitCta(p, ui);

  let body: ReactNode;
  if (locked) {
    const prev = cu.units[ui - 1] as SLUnit;
    body = (
      <>
        <View style={slStyles.card}>
          <SLStepIcon state="locked" tone={tone} size={40} />
          <Text style={[mk(T.mutedSoft), { marginTop: 12 }]}>Unit {cuu.no} · locked</Text>
          <Text style={[mTitle(20), { marginTop: 4, marginBottom: 6 }]}>
            Opens when Unit {prev.no} · {prev.name} is cleared
          </Text>
          <Text style={mBody()}>
            Units open in order so each one builds on the last.{' '}
            {S.policy === 'advance'
              ? 'If a unit won’t clear after three attempts, your college lets you move on and come back to it.'
              : 'Your college keeps the next unit closed until the one before it is cleared.'}
          </Text>
        </View>
        <SLGroup label="What’s inside" right={`${items.length + 2} steps`}>
          {items.map((it) => (
            <SLRow key={it.id} state="locked" title={it.title} sub={it.sub} disabled tone={tone} />
          ))}
          <SLRow
            state="locked"
            title="Practice set"
            sub="4 questions · not marked"
            disabled
            tone={tone}
          />
          <SLRow
            state="locked"
            title="Unit assessment"
            sub={`6 questions · pass ${SL_RULES.pass}%`}
            disabled
            tone={tone}
          />
        </SLGroup>
      </>
    );
  } else {
    const assessRows: ReactNode[] = u.attempts.map((a, k2) => (
      <SLRow
        key={`r${k2}`}
        state={a.pct >= SL_RULES.pass ? 'done' : a.pct >= SL_RULES.retestFloor ? 'warn' : 'fail'}
        title={`Attempt ${k2 + 1} · ${SL_KIND_LABEL[a.kind]}`}
        sub={`${a.pct}% · ${SL_DECISION_LABEL[a.decision]}`}
        onPress={() => p.openStep(ui, `result:${k2}`)}
        tone={tone}
      />
    ));
    if (u.next === 'assess')
      assessRows.push(
        <SLRow
          key="assess"
          state={st === 'assess' ? 'current' : 'todo'}
          title="Unit assessment"
          sub={`6 questions · pass ${SL_RULES.pass}%`}
          onPress={() => p.openStep(ui, 'assess')}
          tone={tone}
        />,
      );
    else if (u.next === 'retest')
      assessRows.push(
        <SLRow
          key="retest"
          state="warn"
          title={`Focused retest · ${u.weak.join(', ')}`}
          sub={`4 questions · attempt ${u.attempts.length + 1} of ${tries}`}
          onPress={() => p.openStep(ui, 'retest')}
          tone={tone}
        />,
      );
    else if (u.next === 'remediation')
      assessRows.push(
        <SLRow
          key="reassess"
          state="locked"
          title="Reassessment"
          sub="Opens after the catch-up"
          disabled
          tone={tone}
        />,
      );
    else if (u.next === 'reassess')
      assessRows.push(
        <SLRow
          key="reassess"
          state="warn"
          title="Reassessment"
          sub={`New questions · attempt ${u.attempts.length + 1} of ${tries}`}
          onPress={() => p.openStep(ui, 'reassess')}
          tone={tone}
        />,
      );
    else if (u.next === 'stuck')
      assessRows.push(
        <SLRow
          key="stuck"
          state="stuck"
          title={
            u.status === 'carried'
              ? 'Moved on · not cleared'
              : S.policy === 'block'
                ? u.request === 'pending'
                  ? 'Blocked · review requested'
                  : 'Blocked · needs review'
                : 'Stuck · what to try next'
          }
          sub={`${u.attempts.length} attempts`}
          onPress={() => p.openStep(ui, 'stuck')}
          tone={tone}
        />,
      );
    if (u.status === 'cleared')
      assessRows.push(
        <SLRow
          key="cleared"
          state="done"
          title="Unit cleared"
          sub={`Best ${best(u)}%`}
          onPress={() => p.openStep(ui, 'cleared')}
          tone={tone}
        />,
      );
    const rem = u.remediation;
    const remedAll = !!rem && rem.steps.every((s) => s.done);
    const isActive = m.k === 'active';
    const segs: [number, string][] = [
      [
        items.length ? learned / items.length : 0,
        learned === items.length ? ST.success : tone.solid,
      ],
      [u.practiced ? 1 : 0, ST.success],
      [
        u.status === 'cleared' ? 1 : u.attempts.length ? 0.5 : 0,
        u.status === 'cleared' ? ST.success : m.fg,
      ],
    ];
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
              {u.attempts.length}/{tries} tries
            </Text>
          </View>
          <View style={styles.segs}>
            {segs.map(([v, col], j) => (
              <View key={j} style={[styles.seg, { flex: j === 0 ? 2 : 1 }]}>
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
              LEARN {learned}/{items.length}
            </Text>
            <Text style={[styles.segLabel, { flex: 1 }]}>PRACTICE</Text>
            <Text style={[styles.segLabel, { flex: 1 }]}>TEST</Text>
          </View>
        </View>

        <SLGroup label="Learn" right={`${learned}/${items.length}`}>
          {items.map((it) => (
            <SLRow
              key={it.id}
              state={u.learned[it.id] ? 'done' : st === `learn:${it.id}` ? 'current' : 'todo'}
              title={it.title}
              sub={it.sub}
              onPress={() => p.openStep(ui, `learn:${it.id}`)}
              tone={tone}
            />
          ))}
        </SLGroup>

        <SLGroup label="Practice" right="not marked">
          <SLRow
            state={u.practiced ? 'done' : st === 'practice' ? 'current' : 'todo'}
            title="Practice set"
            sub="4 questions · instant feedback"
            onPress={() => p.openStep(ui, 'practice')}
            tone={tone}
          />
        </SLGroup>

        {rem ? (
          <SLGroup
            label="Catch-up"
            right={`${rem.steps.filter((s) => s.done).length}/${rem.steps.length}`}
            accent={remedAll ? null : ST.warning}
          >
            {rem.steps.map((s, j) => (
              <SLRow
                key={`rm${j}`}
                state={s.done ? 'done' : st === `remed:${j}` ? 'warn' : 'todo'}
                title={s.title}
                sub={`${SL_REMED_LABEL[s.kind]} · ${s.mins} min`}
                onPress={() => p.openStep(ui, `remed:${j}`)}
                tone={tone}
              />
            ))}
          </SLGroup>
        ) : null}

        <SLGroup label="Assessment" right={`${SL_RULES.pass}% clears`}>
          {assessRows}
        </SLGroup>

        <SLGroup label="Then">
          {nextU && nextS ? (
            <SLRow
              state={
                nextS.status === 'locked' ? 'locked' : nextS.status === 'cleared' ? 'done' : 'todo'
              }
              title={`Unit ${nextU.no} · ${nextU.name}`}
              sub={nextS.status === 'locked' ? 'Opens when this unit clears' : 'Open'}
              onPress={() => p.goUnit(ui + 1)}
              tone={tone}
            />
          ) : (
            <SLRow
              state={allCleared(S) ? (S.final.passed ? 'done' : 'todo') : 'locked'}
              title="Course-end assessment"
              sub={allCleared(S) ? (S.final.passed ? 'Passed' : 'Open') : 'After all units clear'}
              onPress={() => p.goFinal()}
              tone={tone}
            />
          )}
        </SLGroup>
      </>
    );
  }

  return (
    <>
      <SLTopBar
        kicker={`Unit ${cuu.no} of ${N}`}
        title={cuu.name}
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
  // status card
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tries: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  segs: { flexDirection: 'row', gap: 4, marginTop: 11 },
  seg: { height: 6, borderRadius: 3, backgroundColor: T.surfaceAlt, overflow: 'hidden' },
  segLabels: { flexDirection: 'row', gap: 4, marginTop: 5 },
  segLabel: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
});
