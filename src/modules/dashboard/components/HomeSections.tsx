// Home sections (set 2): Personality nudge, Live survey, Daily challenge, Your
// momentum, Your plan — transcribed 1:1 from the prototype. Each takes `go` for
// navigation/toast; data comes from the FAKE dashboardApi via props.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Touchable } from '@core/components';
import { ensureOnline, hideLoader, showLoader, showToast } from '@core/utils';
import { plannerApi } from '@modules/planner';

import { GradientFill, HexDecor, HexIcon, SubHead } from './primitives';
import { dashboardKeys } from '../hooks/useDashboard';
import { Icon } from '../Icons';
import { C, FONTS, inkOn, ST, T } from '../theme';
import type { ChallengeItem, LiveActivity, MomentumItem, PlanData, PlanTask } from '../types';

type Go = (target: string, msg?: string) => void;

// ── Personality check-in nudge (dismissible) ──
export const PersonalitySection = ({ go }: { go: Go }): JSX.Element | null => {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;
  return (
    <Touchable
      accessibilityLabel="Personality check-in"
      onPress={() => go('personality')}
      style={[styles.banner, { borderColor: `${C.teal.solid}33` }]}
    >
      <GradientFill colors={[C.teal.solid, C.teal.ink]} />
      <HexDecor size={120} top={-30} right={30} opacity={0.1} />
      <View style={styles.bannerIconLg}>
        <Icon.sparkles size={20} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.bannerTitleRow}>
          <Text style={styles.bannerTitle}>Personality check-in is open</Text>
          <Text style={styles.newBadge}>NEW</Text>
        </View>
        <Text style={styles.bannerDesc}>
          Re-take the Big Five to see how you’ve grown. ~6 minutes, edit anytime.
        </Text>
      </View>
      <Touchable
        accessibilityLabel="Dismiss"
        onPress={() => setDismissed(true)}
        style={styles.bannerDismiss}
      >
        <Icon.x size={15} color="#fff" />
      </Touchable>
    </Touchable>
  );
};

// ── Live activity banner (real `live_activity` data; nothing renders when none is live) ──
export const SurveySection = ({
  live,
  go,
  onOpen,
}: {
  live: LiveActivity | null;
  go: Go;
  // Open the live activity in its own flow (subjective / case study); falls back to go('wall').
  onOpen?: () => void;
}): JSX.Element | null => {
  if (!live) return null;
  const sub = [live.subject, live.questions ? `${live.questions} questions` : '', 'tap to open']
    .filter(Boolean)
    .join(' · ');
  return (
    <Touchable
      accessibilityLabel={live.title}
      onPress={() => (onOpen ? onOpen() : go('wall', `Opening ${live.kind} activity`))}
      style={[
        styles.banner,
        { borderColor: `${C.orange.solid}55`, paddingVertical: 14, paddingHorizontal: 15 },
      ]}
    >
      <GradientFill colors={[C.orange.solid, C.orange.ink]} />
      <HexDecor size={90} top={-20} right={-16} opacity={0.1} />
      <View style={styles.surveyIcon}>
        <Icon.chat size={19} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.liveRow}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>{(live.phaseLabel || 'Ongoing').toUpperCase()}</Text>
        </View>
        <Text style={styles.surveyTitle} numberOfLines={1}>
          {live.kind} · {live.title}
        </Text>
        <Text style={styles.surveySub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <Icon.arrowRight size={18} color="rgba(255,255,255,0.9)" />
    </Touchable>
  );
};

// ── Daily challenge ──
export const ChallengeSection = ({
  challenge,
  go,
}: {
  challenge: ChallengeItem;
  go: Go;
}): JSX.Element => (
  <View>
    <SubHead label="Daily challenge" action="All challenges" onAction={() => go('challenges')} />
    <View style={[styles.card, styles.challengeCard, { borderColor: `${C.teal.solid}40` }]}>
      <GradientFill colors={[C.teal.soft, T.surface]} />
      <HexIcon size={46} colors={[C.teal.solid, C.teal.ink]}>
        <Icon.flame size={20} color="#fff" />
      </HexIcon>
      <View style={{ flex: 1 }}>
        <View style={styles.challengeTitleRow}>
          <Text style={styles.challengeTitle}>{challenge.title}</Text>
          <Text style={styles.diffBadge}>{challenge.difficulty}</Text>
        </View>
        <Text style={styles.challengeMeta}>
          {challenge.kind} · +{challenge.xp} XP · {challenge.solved} solved
          {challenge.daysLeft > 0 ? ` · ${challenge.daysLeft}d left` : ''}
        </Text>
      </View>
      <Touchable
        accessibilityLabel={challenge.answered ? 'Solved' : 'Solve'}
        onPress={() => go('challenges', 'Starting daily challenge')}
        style={styles.solveBtn}
      >
        <Text style={styles.solveText}>{challenge.answered ? 'Solved' : 'Solve'}</Text>
        <Icon.arrowRight size={14} color={inkOn(C.teal.solid)} />
      </Touchable>
    </View>
  </View>
);

// ── Your momentum (3 stat cards vs last week) ──
export const MomentumSection = ({ items }: { items: MomentumItem[] }): JSX.Element => (
  <View>
    <SubHead label="Your momentum" />
    <Text style={styles.momentumSub}>vs last week</Text>
    <View style={styles.momentumGrid}>
      {items.map((m, i) => {
        const delta = m.now - m.prev;
        const up = delta >= 0;
        const c = m.good ? ST.success : ST.warning;
        return (
          <View key={i} style={[styles.card, styles.momentumCard]}>
            <Text style={styles.momentumLabel}>{m.label}</Text>
            <View style={styles.momentumValueRow}>
              <Text style={styles.momentumValue}>
                {m.now}
                {m.unit}
              </Text>
              <View style={styles.momentumDelta}>
                {up ? <Icon.arrowUp size={10} color={c} /> : <Icon.arrowDown size={10} color={c} />}
                <Text style={[styles.momentumDeltaText, { color: c }]}>
                  {Math.abs(delta)}
                  {m.unit}
                </Text>
              </View>
            </View>
            <Text style={styles.momentumWas}>
              was {m.prev}
              {m.unit}
            </Text>
          </View>
        );
      })}
    </View>
  </View>
);

// ── Your plan & today's to-do ──
export const PlanSection = ({ plan, go }: { plan: PlanData; go: Go }): JSX.Element => {
  const qc = useQueryClient();
  const [done, setDone] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(plan.tasks.map((t) => [t.id, t.done])),
  );
  // Re-sync local checkbox state when the server task set/flags change (e.g. pull-to-
  // refresh) so a refetch doesn't leave the checkboxes stale. Keyed on a signature of
  // the tasks (id + done) — an optimistic toggle only mutates `done`, not `plan.tasks`,
  // so it survives until a real refetch confirms it.
  const taskSig = plan.tasks.map((t) => `${t.id}:${t.done ? 1 : 0}`).join(',');
  useEffect(() => {
    setDone(Object.fromEntries(plan.tasks.map((t) => [t.id, t.done])));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resync only on server-data change
  }, [taskSig]);
  // Optimistic toggle → persist via the SAME endpoint MyPlanner uses to mark a task
  // completed/incomplete (/my-planner/postTask, action:"updateStatus"). A global
  // blocking loader ("Completing…" / "Reverting…") holds the UI during the call;
  // revert + toast on failure. Reused from the planner module's public API so the
  // request/behaviour matches MyPlanner exactly.
  const toggleTask = (t: PlanTask): void => {
    const taskId = Number(t.id);
    if (!Number.isFinite(taskId)) return; // guard before the optimistic flip
    // Gate offline BEFORE the loader so there's no loader flash + no double offline
    // message (the API layer would also block, but this avoids the flicker).
    if (!ensureOnline()) return;
    const next = !done[t.id];
    setDone((d) => ({ ...d, [t.id]: next }));
    showLoader(next ? 'Completing…' : 'Reverting…');
    plannerApi
      .updateTaskStatus(taskId, next ? 'completed' : 'incomplete')
      .then(() => {
        // Completing/reverting a task changes the planner ring AND the `tasks_due` KPI in the
        // stats row → silently revalidate both so the count updates without an app restart.
        void qc.invalidateQueries({ queryKey: dashboardKeys.section('my_planner') });
        void qc.invalidateQueries({ queryKey: dashboardKeys.section('stats') });
      })
      .catch(() => {
        setDone((d) => ({ ...d, [t.id]: !next }));
        showToast('Could not update the task');
      })
      .finally(() => hideLoader());
  };
  return (
    <View>
      <SubHead label="Your plan" action="Planner" onAction={() => go('planner')} />
      <View style={styles.card}>
        <View style={styles.planGoalRow}>
          <Icon.target size={22} color={C.orange.solid} />
          <View style={{ flex: 1 }}>
            <Text style={styles.planGoal} numberOfLines={1}>
              {plan.goalLabel}
            </Text>
            <Text style={styles.planGoalSub}>weekly goal</Text>
          </View>
          <Text style={styles.planGoalCount}>
            {plan.weekDone}/{plan.weekGoal}
          </Text>
        </View>
        <View style={styles.planProgressTrack}>
          <View
            style={[
              styles.planProgressFill,
              {
                width: `${plan.weekGoal > 0 ? Math.min(100, Math.round((plan.weekDone / plan.weekGoal) * 100)) : 0}%`,
              },
            ]}
          />
        </View>
        <Text style={styles.planTodoLabel}>TODAY’S TO-DO</Text>
        <View>
          {plan.tasks.map((t) => {
            const on = done[t.id];
            return (
              <Touchable
                key={t.id}
                accessibilityLabel={t.title}
                onPress={() => toggleTask(t)}
                style={styles.taskRow}
              >
                <View
                  style={[
                    styles.checkbox,
                    on ? { backgroundColor: C.orange.solid, borderColor: C.orange.solid } : null,
                  ]}
                >
                  {on ? <Icon.check size={12} color="#fff" /> : null}
                </View>
                <Text style={[styles.taskText, on ? styles.taskDone : null]} numberOfLines={1}>
                  {t.title}
                </Text>
                <Text style={styles.taskTag}>{t.self ? 'self' : 'faculty'}</Text>
              </Touchable>
            );
          })}
        </View>
        <Touchable
          accessibilityLabel="Add a task"
          onPress={() => go('planner')}
          style={styles.addTask}
        >
          <Icon.plus size={14} color={C.orange.solid} />
          <Text style={styles.addTaskText}>Add a task</Text>
        </Touchable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { backgroundColor: T.surface, borderWidth: 1, borderColor: T.line, borderRadius: 16 },
  // banners (personality / survey)
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 15,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  bannerIconLg: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  bannerTitle: { fontSize: 14, fontFamily: FONTS.sansBold, color: '#fff', letterSpacing: -0.2 },
  newBadge: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.4,
    color: '#fff',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 999,
    overflow: 'hidden',
  },
  bannerDesc: { fontSize: 11.5, color: 'rgba(255,255,255,0.92)', marginTop: 2, lineHeight: 17 },
  bannerDismiss: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  surveyIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' },
  liveText: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.95)',
  },
  surveyTitle: { fontSize: 14.5, fontFamily: FONTS.sansBold, color: '#fff', marginTop: 2 },
  surveySub: { fontSize: 11.5, color: 'rgba(255,255,255,0.9)', marginTop: 1 },
  // challenge
  challengeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 15,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  challengeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' },
  challengeTitle: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  diffBadge: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: C.teal.ink,
    backgroundColor: '#fff',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
    overflow: 'hidden',
  },
  challengeMeta: { fontSize: 11.5, color: T.muted, marginTop: 2 },
  solveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 16,
    borderRadius: 9,
    backgroundColor: C.teal.solid,
  },
  solveText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: inkOn(C.teal.solid) },
  // momentum
  momentumSub: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    marginTop: -6,
    marginBottom: 9,
    letterSpacing: 0.3,
  },
  momentumGrid: { flexDirection: 'row', gap: 9 },
  momentumCard: { flex: 1, paddingVertical: 12, paddingHorizontal: 12 },
  momentumLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
    lineHeight: 12,
  },
  momentumValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  momentumValue: { fontSize: 21, fontFamily: FONTS.monoBold, color: T.ink, letterSpacing: -0.5 },
  momentumDelta: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  momentumDeltaText: { fontSize: 10.5, fontFamily: FONTS.monoBold },
  momentumWas: { fontSize: 9.5, color: T.mutedSoft, marginTop: 3 },
  // plan
  planGoalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingTop: 15,
    paddingHorizontal: 15,
  },
  planGoal: { fontSize: 14, fontFamily: FONTS.sansBold, color: T.ink },
  planGoalSub: {
    fontSize: 11,
    fontFamily: FONTS.monoMedium,
    color: T.mutedSoft,
    letterSpacing: 0.2,
    marginTop: 2,
  },
  planGoalCount: { fontSize: 19, fontFamily: FONTS.monoBold, color: T.ink },
  // Horizontal progress bar (replaces the circular ring) — matches the web weekly-goal design.
  planProgressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: T.surfaceAlt,
    marginTop: 12,
    marginBottom: 13,
    marginHorizontal: 15,
    overflow: 'hidden',
  },
  planProgressFill: { height: '100%', borderRadius: 999, backgroundColor: C.orange.solid },
  planTodoLabel: {
    // Bold + accent-colored so the heading stands out (Inter Bold, larger).
    fontSize: 12.5,
    fontFamily: FONTS.sansBold,
    color: C.orange.ink,
    letterSpacing: 0.3,
    marginBottom: 8,
    paddingHorizontal: 15,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 9,
    paddingHorizontal: 15,
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskText: { flex: 1, fontSize: 12.5, color: T.ink },
  taskDone: { color: T.mutedSoft, textDecorationLine: 'line-through' },
  taskTag: { fontSize: 9, fontFamily: FONTS.monoBold, color: T.mutedSoft },
  addTask: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    marginTop: 10,
    marginHorizontal: 15,
    marginBottom: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: `${C.orange.solid}66`,
    backgroundColor: C.orange.soft,
  },
  addTaskText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: C.orange.ink },
});
