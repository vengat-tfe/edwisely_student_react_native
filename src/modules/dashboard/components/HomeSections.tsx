// Home sections (set 2): Personality nudge, Live survey, Daily challenge, Your
// momentum, Your plan — transcribed 1:1 from the prototype. Each takes `go` for
// navigation/toast; data comes from the FAKE dashboardApi via props.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';

import { DateTimeModal, Touchable } from '@core/components';
import { ensureOnline, hideLoader, showLoader, showToast } from '@core/utils';
import { plannerApi } from '@modules/planner';
import type { CodingCardVM } from '@modules/challenges';

import { GradientFill, HexDecor, SubHead } from './primitives';
import { dashboardKeys } from '../hooks/useDashboard';
import { Icon } from '../Icons';
import { C, FONTS, inkOn, ST, T } from '../theme';
import type {
  ChallengeTab,
  ChallengesDeck,
  LiveActivity,
  MomentumItem,
  PlanData,
  PlanTask,
} from '../types';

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
// Question-of-the-day/week eyebrow + empty-state copy, keyed off the tab's frequency.
const qodLabel = (freq: string): string =>
  freq === 'weekly' ? 'QUESTION OF THE WEEK' : 'QUESTION OF THE DAY';
const emptyCopy = (freq: string): string =>
  freq === 'weekly'
    ? 'No question available this week — check back later!'
    : 'No question available today — check back tomorrow!';

export const ChallengeSection = ({
  challenge,
  go,
  onSolve,
  coding,
  codingEnabled,
  onSolveCoding,
}: {
  challenge: ChallengesDeck;
  go: Go;
  // "Solve now" → open the daily question directly (not the challenges hub).
  onSolve?: () => void;
  /** The weekly coding challenge, or null when the college has no coding flow / nothing
   *  is assigned. Deliberately NOT `challenge.coding`: that comes from this section's own
   *  payload, which carries no id to navigate with and still advertises the pre-handoff
   *  80 XP. This one comes from the challenges module's own endpoint. */
  coding?: CodingCardVM | null;
  /** The college has the coding flow at all (`coding_enabled`). Decides whether the
   *  Coding TAB exists; `coding` being null then only decides what's inside it. */
  codingEnabled?: boolean;
  onSolveCoding?: (codingChallengeId: number) => void;
}): JSX.Element => {
  // Aptitude (daily) · Coding (weekly), the tab bar restored. Without the coding flow
  // this collapses back to the single daily card the section has shown since 0a18c20.
  const [active, setActive] = useState<'aptitude' | 'coding'>('aptitude');
  const showTabs = codingEnabled === true;
  const tab = showTabs ? active : 'aptitude';
  const q: ChallengeTab = challenge.aptitude;
  const noun = q.frequency === 'weekly' ? 'challenge' : 'question';
  const every = q.frequency === 'weekly' ? 'week' : 'day';
  return (
    <View>
      <SubHead label="Challenges" action="All challenges" onAction={() => go('challenges')} />
      <View style={[styles.card, { overflow: 'hidden' }]}>
        {showTabs ? (
          <View style={styles.chTabs}>
            {(
              [
                { key: 'aptitude', label: q.label || 'Aptitude', freq: 'DAILY', icon: 'target' },
                { key: 'coding', label: 'Coding', freq: 'WEEKLY', icon: 'code' },
              ] as const
            ).map(({ key, label, freq, icon }) => {
              const on = key === tab;
              const TabIcon = Icon[icon];
              return (
                <Touchable
                  key={key}
                  accessibilityLabel={label}
                  onPress={() => setActive(key)}
                  style={[styles.chTab, on ? styles.chTabActive : null]}
                >
                  <View style={styles.chTabTop}>
                    <TabIcon size={14} color={on ? C.teal.ink : T.muted} />
                    <Text style={[styles.chTabLabel, { color: on ? T.ink : T.muted }]}>
                      {label}
                    </Text>
                  </View>
                  <Text style={styles.chTabFreq}>{freq}</Text>
                </Touchable>
              );
            })}
          </View>
        ) : null}

        {tab === 'coding' ? (
          <CodingTabBody coding={coding ?? null} onSolve={onSolveCoding} />
        ) : (
          <>
            <View style={styles.chEyebrowBar}>
              <Text style={styles.chEyebrowText}>{qodLabel(q.frequency)}</Text>
            </View>
            {q.hasQuestion ? (
              <View style={styles.chCardBody}>
                <View style={styles.chChipRow}>
                  {q.badge ? (
                    <View style={styles.chDiffChip}>
                      <Text style={styles.chDiffText}>{q.badge}</Text>
                    </View>
                  ) : null}
                  {/* XP chip only when the API actually sends an XP reward (> 0) — it defaults to 0
                  when omitted, and "+0 XP" shouldn't be shown. */}
                  {q.xp > 0 ? (
                    <View style={styles.chXpChip}>
                      <Icon.zap size={12} color={C.orange.solid} />
                      <Text style={styles.chXpText}>+{q.xp} XP</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.chQuestion}>{q.title}</Text>
                <Touchable
                  accessibilityLabel={q.answered ? 'Solved' : 'Solve now'}
                  onPress={() => (onSolve ? onSolve() : go('challenges', 'Opening challenge'))}
                  style={[styles.chSolveBtn, q.answered ? { backgroundColor: C.orange.ink } : null]}
                >
                  <Icon.target size={16} color={inkOn(C.orange.solid)} />
                  <Text style={styles.chSolveText}>{q.answered ? 'Solved' : 'Solve now'}</Text>
                </Touchable>
                <Text style={styles.chFooter}>
                  A fresh {q.label.toLowerCase()} {noun} every {every}
                </Text>
              </View>
            ) : (
              <Text style={styles.chEmpty}>{emptyCopy(q.frequency)}</Text>
            )}
          </>
        )}
      </View>
    </View>
  );
};

/** The Coding tab's contents. Driven by the CHALLENGES module's payload, not this
 *  section's own `challenge.coding` — that one carries no assignment id to open and
 *  still reports the pre-handoff 80 XP. */
const CodingTabBody = ({
  coding,
  onSolve,
}: {
  coding: CodingCardVM | null;
  onSolve?: (codingChallengeId: number) => void;
}): JSX.Element => {
  if (!coding) {
    return <Text style={styles.chEmpty}>No coding challenge assigned right now.</Text>;
  }
  return (
    <>
      <View style={[styles.chEyebrowBar, { backgroundColor: C.teal.soft }]}>
        <Text style={[styles.chEyebrowText, { color: C.teal.ink }]}>WEEKLY CODING CHALLENGE</Text>
      </View>
      <View style={styles.chCardBody}>
        <View style={styles.chChipRow}>
          {coding.xp > 0 ? (
            <View style={[styles.chXpChip, { backgroundColor: C.teal.soft }]}>
              <Icon.zap size={12} color={C.teal.solid} />
              <Text style={[styles.chXpText, { color: C.teal.ink }]}>+{coding.xp} XP</Text>
            </View>
          ) : null}
          {coding.daysLeft != null ? (
            <View style={styles.chDiffChip}>
              <Text style={styles.chDiffText}>
                {coding.daysLeft} day{coding.daysLeft === 1 ? '' : 's'} left
              </Text>
            </View>
          ) : null}
          {coding.streak > 0 ? (
            <View style={styles.chDiffChip}>
              <Text style={styles.chDiffText}>{coding.streak}-week streak</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.chQuestion}>{coding.title || coding.topic}</Text>
        <Touchable
          accessibilityLabel={coding.isAttempted ? 'View submission' : 'Solve now'}
          onPress={() => onSolve?.(coding.id)}
          style={[
            styles.chSolveBtn,
            { backgroundColor: coding.isAttempted ? C.teal.ink : C.teal.solid },
          ]}
        >
          <Icon.code size={16} color={inkOn(C.teal.solid)} />
          <Text style={[styles.chSolveText, { color: inkOn(C.teal.solid) }]}>
            {/* One graded submit per challenge — an attempted one opens read-only. */}
            {coding.isAttempted ? 'View submission' : 'Solve now'}
          </Text>
        </Touchable>
        <Text style={styles.chFooter}>A fresh coding challenge every week</Text>
      </View>
    </>
  );
};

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

// ── Inline "Add a task" form (mirrors the Planner screen's form + validation) ──
const nowMin = (): number => {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
};
const hmMin = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
const to12h = (t: string): string => {
  const [h, m] = t.split(':').map(Number);
  const hr = h ?? 0;
  return `${((hr + 11) % 12) + 1}:${String(m ?? 0).padStart(2, '0')} ${hr < 12 ? 'AM' : 'PM'}`;
};
const todOf = (t: string): string | null => {
  const h = Number(t.split(':')[0]);
  if (Number.isNaN(h)) return null;
  return h < 12 ? 'morning' : h < 16 ? 'afternoon' : h < 20 ? 'evening' : 'night';
};
const isoOf = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ddmmyyyyOf = (iso: string): string => {
  const [y, mo, d] = iso.split('-');
  return `${d}-${mo}-${y}`;
};
const QUICK_TIMES = [
  { label: 'Morning', v: '08:00' },
  { label: 'Afternoon', v: '14:00' },
  { label: 'Evening', v: '18:00' },
  { label: 'Night', v: '21:00' },
];

const AddTaskForm = ({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: () => void;
}): JSX.Element => {
  const [txt, setTxt] = useState('');
  const [date, setDate] = useState(''); // ISO 'YYYY-MM-DD' or ''
  const [time, setTime] = useState(''); // 'HH:MM' or ''
  const [timeSrc, setTimeSrc] = useState<'chip' | 'custom' | null>(null);
  const [pick, setPick] = useState<'date' | 'time' | null>(null);
  const busyRef = useRef(false);
  // The home widget is the "Today" list — an empty or today's date is treated as today, so past
  // presets (Morning/Afternoon once they've passed) are disabled.
  const isToday = !date || date === isoOf(new Date());
  const canAdd = !!txt.trim();

  const submit = (): void => {
    if (busyRef.current || !canAdd || !ensureOnline()) return;
    const isChip = timeSrc === 'chip' && !!time;
    const isCustom = timeSrc === 'custom' && !!time;
    if (isToday && isCustom && hmMin(time) <= nowMin()) {
      showToast('Pick a time later than now for today');
      return;
    }
    busyRef.current = true;
    showLoader('Adding task…');
    plannerApi
      .insertTask({
        title: txt.trim(),
        dueDatetime: date ? `${date}T${isCustom ? time : '23:59'}` : undefined,
        timeOfDay: isChip ? todOf(time) : null,
        bucketHint: 'today',
      })
      .then(() => {
        showToast('Task added');
        onAdded();
        onClose();
      })
      .catch(() => showToast('Could not add the task'))
      .finally(() => {
        busyRef.current = false;
        hideLoader();
      });
  };

  return (
    <View style={styles.addForm}>
      <TextInput
        autoFocus
        value={txt}
        onChangeText={setTxt}
        multiline
        blurOnSubmit
        returnKeyType="done"
        maxLength={250}
        placeholder="What do you want to get done?"
        placeholderTextColor={T.mutedSoft}
        style={styles.addInput}
      />
      <View style={styles.addPickRow}>
        <Touchable
          accessibilityLabel="Pick date"
          onPress={() => {
            Keyboard.dismiss();
            setPick('date');
          }}
          style={[styles.pickBtn, { borderColor: date ? C.orange.solid : T.line }]}
        >
          <Text style={[styles.pickText, { color: date ? T.ink : T.muted }]}>
            {date ? ddmmyyyyOf(date) : 'dd-mm-yyyy'}
          </Text>
          <Icon.calendar size={13} color={date ? C.orange.solid : T.muted} />
        </Touchable>
        <Touchable
          accessibilityLabel="Pick time"
          onPress={() => {
            Keyboard.dismiss();
            if (!date) {
              showToast('Please select a date first');
              return;
            }
            setPick('time');
          }}
          style={[styles.pickBtn, { borderColor: time ? C.orange.solid : T.line }]}
        >
          <Text style={[styles.pickText, { color: time ? T.ink : T.muted }]}>
            {time ? to12h(time) : '--:-- --'}
          </Text>
          <Icon.clock size={13} color={time ? C.orange.solid : T.muted} />
        </Touchable>
      </View>
      <View style={styles.quickRow}>
        <Text style={styles.quickWord}>Quick:</Text>
        {QUICK_TIMES.map((q) => {
          const on = timeSrc === 'chip' && time === q.v;
          const past = isToday && hmMin(q.v) <= nowMin();
          return (
            <Touchable
              key={q.v}
              accessibilityLabel={q.label}
              onPress={() => {
                Keyboard.dismiss();
                if (!past) {
                  setTime(q.v);
                  setTimeSrc('chip');
                }
              }}
              style={[
                styles.fillChip,
                {
                  borderColor: on ? C.orange.solid : T.line,
                  backgroundColor: on ? `${C.orange.solid}12` : T.surface,
                  opacity: past ? 0.4 : 1,
                },
              ]}
            >
              <Text style={[styles.fillText, { color: on ? C.orange.ink : T.muted }]}>
                {q.label}
              </Text>
            </Touchable>
          );
        })}
      </View>
      <View style={styles.addActions}>
        <Touchable
          accessibilityLabel="Add task"
          onPress={submit}
          disabled={!canAdd}
          style={[styles.addSubmit, { opacity: canAdd ? 1 : 0.5 }]}
        >
          <Text style={styles.addSubmitText}>Add task</Text>
        </Touchable>
        <Touchable accessibilityLabel="Cancel" onPress={onClose} style={styles.addCancel}>
          <Text style={styles.addCancelText}>Cancel</Text>
        </Touchable>
      </View>
      <DateTimeModal
        visible={pick !== null}
        mode={pick ?? 'date'}
        value={new Date()}
        minimumDate={pick === 'date' ? new Date() : undefined}
        onConfirm={(d) => {
          const p = pick;
          setPick(null);
          if (p === 'date') {
            setDate(isoOf(d));
          } else {
            if (isToday && d.getHours() * 60 + d.getMinutes() <= nowMin()) {
              showToast('Pick a time later than now for today');
              return;
            }
            setTime(
              `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
            );
            setTimeSrc('custom');
          }
        }}
        onCancel={() => setPick(null)}
      />
    </View>
  );
};

// ── Your plan & today's to-do ──
export const PlanSection = ({
  plan,
  go,
  onEditGoal,
}: {
  plan: PlanData;
  go: Go;
  // Pencil on the weekly-goal row → open the Planner's Weekly-goals tab.
  onEditGoal?: () => void;
}): JSX.Element => {
  const [adding, setAdding] = useState(false);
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

  // "+ Log" → log one unit of weekly-goal progress (same endpoint as My Planner), then refetch the
  // planner so the ring/count update.
  const logGoalProgress = (): void => {
    if (!plan.goalId || !ensureOnline()) return;
    showLoader('Logging…');
    plannerApi
      .logGoal(plan.goalId)
      .then((r) => {
        showToast(r.message || 'Progress logged');
        void qc.invalidateQueries({ queryKey: dashboardKeys.section('my_planner') });
      })
      .catch(() => showToast('Could not log progress'))
      .finally(() => hideLoader());
  };
  return (
    <View>
      <SubHead label="My planner" action="Open planner" onAction={() => go('planner')} />
      <View style={[styles.card, styles.planCard]}>
        <View style={styles.goalBand}>
          {plan.hasGoal ? (
            <>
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
                {onEditGoal ? (
                  <Touchable
                    accessibilityLabel="Edit weekly goal"
                    onPress={onEditGoal}
                    style={styles.goalEdit}
                  >
                    <Icon.pencil size={14} color={T.mutedSoft} />
                  </Touchable>
                ) : null}
              </View>
              <View style={styles.planProgressRow}>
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
                {plan.goalId ? (
                  <Touchable
                    accessibilityLabel="Log progress"
                    onPress={logGoalProgress}
                    style={styles.logBtn}
                  >
                    <Icon.plus size={12} color={C.orange.solid} />
                    <Text style={styles.logText}>Log</Text>
                  </Touchable>
                ) : null}
              </View>
            </>
          ) : (
            // No weekly goal set → prompt to add one (matches web), instead of a fake "0/0".
            <>
              <View style={styles.planGoalRow}>
                <Icon.target size={22} color={C.orange.solid} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.planGoal} numberOfLines={1}>
                    No weekly goal set
                  </Text>
                  <Text style={styles.planGoalSub}>set one to track your week</Text>
                </View>
                {onEditGoal ? (
                  <Touchable
                    accessibilityLabel="Add goal"
                    onPress={onEditGoal}
                    style={styles.addGoalBtn}
                  >
                    <Icon.plus size={13} color={C.orange.solid} />
                    <Text style={styles.addGoalText}>Add goal</Text>
                  </Touchable>
                ) : null}
              </View>
            </>
          )}
        </View>
        <Text style={styles.planTodoLabel}>TO-DO</Text>
        <View>
          {plan.tasks.map((t) => {
            const on = done[t.id];
            const overdue = !!t.overdue && !on;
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
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.taskText, on ? styles.taskDone : null]} numberOfLines={2}>
                    {t.title}
                  </Text>
                  {t.due || overdue ? (
                    <View style={styles.taskMetaRow}>
                      {t.due ? <Text style={styles.taskDue}>due {t.due}</Text> : null}
                      {overdue ? (
                        <View style={styles.overdueBadge}>
                          <Icon.flag size={9} color={ST.danger} />
                          <Text style={styles.overdueText}>OVERDUE</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </Touchable>
            );
          })}
        </View>
        {adding ? (
          <AddTaskForm
            onClose={() => setAdding(false)}
            onAdded={() => {
              // New task changes the planner list AND the `tasks_due` KPI → refetch both.
              void qc.invalidateQueries({ queryKey: dashboardKeys.section('my_planner') });
              void qc.invalidateQueries({ queryKey: dashboardKeys.section('stats') });
            }}
          />
        ) : (
          <Touchable
            accessibilityLabel="Add a task"
            onPress={() => setAdding(true)}
            style={styles.addTask}
          >
            <Icon.plus size={14} color={C.orange.solid} />
            <Text style={styles.addTaskText}>Add a task</Text>
          </Touchable>
        )}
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
  // challenge — single "Question of the day" card
  // challenge tabs (Aptitude/Coding) — restored; deleted in 0a18c20 when the section
  // was collapsed to a single daily card.
  chTabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: T.line },
  chTab: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  chTabActive: { borderBottomColor: C.teal.solid, backgroundColor: `${C.teal.solid}0D` },
  chTabTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chTabLabel: { fontSize: 13.5, fontFamily: FONTS.sansBold },
  chTabFreq: { fontSize: 9, fontFamily: FONTS.monoBold, color: T.mutedSoft, letterSpacing: 0.5 },
  chEyebrowBar: { backgroundColor: C.orange.soft, paddingVertical: 12, paddingHorizontal: 16 },
  chEyebrowText: {
    fontSize: 11,
    fontFamily: FONTS.monoBold,
    color: C.orange.ink,
    letterSpacing: 0.5,
  },
  chCardBody: { padding: 16, gap: 13 },
  chChipRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chDiffChip: {
    backgroundColor: T.surfaceAlt,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  chDiffText: { fontSize: 12.5, fontFamily: FONTS.sansMedium, color: T.muted },
  chXpChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: C.orange.soft,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  chXpText: { fontSize: 12.5, fontFamily: FONTS.monoBold, color: C.orange.ink },
  chQuestion: { fontSize: 15, fontFamily: FONTS.sansSemibold, color: T.ink, lineHeight: 23 },
  chSolveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    height: 50,
    borderRadius: 12,
    backgroundColor: C.orange.solid,
    marginTop: 2,
  },
  chSolveText: { fontSize: 15, fontFamily: FONTS.sansBold, color: inkOn(C.orange.solid) },
  chFooter: { fontSize: 12.5, color: T.mutedSoft, textAlign: 'center' },
  chEmpty: {
    fontSize: 12.5,
    color: T.muted,
    textAlign: 'center',
    lineHeight: 19,
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 28,
  },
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
  goalEdit: { padding: 4, marginLeft: -2 },
  addGoalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.orange.solid,
  },
  addGoalText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: C.orange.ink },
  // planner card: clip the tinted goal band to the rounded top corners.
  planCard: { overflow: 'hidden' },
  // Tinted band behind the weekly-goal area (matches web — a subtle shaded header, not a divider).
  goalBand: { backgroundColor: T.surfaceAlt, paddingBottom: 13 },
  // Progress bar + "+ Log" button row (matches web weekly-goal design).
  planProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    marginBottom: 6,
    marginHorizontal: 15,
  },
  planProgressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: T.surface,
    overflow: 'hidden',
  },
  planProgressFill: { height: '100%', borderRadius: 999, backgroundColor: C.orange.solid },
  logBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.orange.solid,
    backgroundColor: T.surface,
  },
  logText: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: C.orange.ink },
  planTodoLabel: {
    // Bold + accent-colored so the heading stands out (Inter Bold, larger).
    fontSize: 12.5,
    fontFamily: FONTS.sansBold,
    color: C.orange.ink,
    letterSpacing: 0.3,
    marginTop: 14,
    marginBottom: 8,
    paddingHorizontal: 15,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
  taskText: { fontSize: 12.5, color: T.ink, lineHeight: 17 },
  taskDone: { color: T.mutedSoft, textDecorationLine: 'line-through' },
  taskMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
    flexWrap: 'wrap',
  },
  taskDue: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.muted },
  overdueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: ST.dangerSoft,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  overdueText: { fontSize: 9, fontFamily: FONTS.monoBold, color: ST.danger, letterSpacing: 0.3 },
  // inline add-task form
  addForm: {
    marginTop: 10,
    marginHorizontal: 15,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: `${C.orange.solid}40`,
    borderRadius: 12,
    padding: 12,
    gap: 10,
    backgroundColor: T.surface,
  },
  addInput: {
    fontSize: 13,
    color: T.ink,
    minHeight: 44,
    textAlignVertical: 'center',
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: C.orange.solid,
    borderRadius: 9,
    paddingHorizontal: 12,
  },
  addPickRow: { flexDirection: 'row', gap: 9 },
  pickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 9,
  },
  pickText: { fontSize: 12.5, fontFamily: FONTS.mono },
  quickRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  quickWord: { fontSize: 11, fontFamily: FONTS.mono, color: T.mutedSoft },
  fillChip: { paddingVertical: 7, paddingHorizontal: 13, borderWidth: 1, borderRadius: 999 },
  fillText: { fontSize: 12, fontFamily: FONTS.sansSemibold },
  addActions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2 },
  addSubmit: {
    flex: 1,
    height: 40,
    borderRadius: 999,
    backgroundColor: C.orange.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSubmitText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: inkOn(C.orange.solid) },
  addCancel: { paddingHorizontal: 12, height: 40, justifyContent: 'center' },
  addCancelText: { fontSize: 12.5, color: T.muted },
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
