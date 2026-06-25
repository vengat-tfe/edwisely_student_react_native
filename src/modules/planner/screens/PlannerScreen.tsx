// My Planner — 1:1 with the prototype's PlannerScreen. Two tabs (Tasks / Weekly
// goals). Tasks: day buckets, add-task with native date+time pickers, check-off,
// completed section. Goals: ring cards with log-progress, add/edit (editor box),
// inline delete-confirm, progress log, goal activity, past goals. No API (fake).
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateTimeModal, Touchable } from '@core/components';
import { hideLoader, showAlert, showConfirm, showLoader, showToast } from '@core/utils';

import {
  Bar,
  OverduePill,
  PageHeader,
  PlannerSkeleton,
  PrimaryButton,
  Ring,
  Stepper,
} from '../components';
import { usePlannerMutations, useTasks, useWeeklyGoals } from '../hooks/usePlanner';
import { Icon } from '../Icons';
import { FONTS, inkOn, ORANGE, PRIMARY, ST, T } from '../theme';
import type {
  Goal,
  GoalDraft,
  GoalHistoryEntry,
  GoalLogAction,
  GoalLogEntry,
  PlanItem,
  PlannerTab,
  WeeklyGoalsVM,
} from '../types';

// Smooth expand/collapse for the inline progress-log "sheet" so the toggle gives
// instant feedback instead of popping in late while the (large) screen re-renders.
// Android needs the experimental flag; it's absent on the New Architecture / iOS.
if (Platform.OS === 'android') {
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
}
const animateNext = (): void =>
  LayoutAnimation.configureNext(
    LayoutAnimation.create(
      180,
      LayoutAnimation.Types.easeInEaseOut,
      LayoutAnimation.Properties.opacity,
    ),
  );

/** Server error message (carried in ApiError.details for in-body errors). */
const errText = (e: unknown): string => {
  const d = (e as { details?: unknown })?.details;
  return typeof d === 'string' && d ? d : 'Something went wrong — please try again';
};
/** Minutes-since-midnight for a "HH:MM" string. */
const hmMinutes = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
/** Current minutes-since-midnight. */
const nowMinutes = (): number => {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
};
/** Map a HH:MM time to the API's time_of_day enum. */
const todFromTime = (t: string): string | null => {
  if (!t) return null;
  const h = Number(t.split(':')[0]);
  if (Number.isNaN(h)) return null;
  return h < 12 ? 'morning' : h < 16 ? 'afternoon' : h < 20 ? 'evening' : 'night';
};

const ErrorRetry = ({ label, onRetry }: { label: string; onRetry: () => void }): JSX.Element => (
  <View style={{ alignItems: 'center', gap: 12, paddingVertical: 40 }}>
    <Text style={{ fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink }}>{label}</Text>
    <Touchable
      accessibilityLabel="Retry"
      onPress={onRetry}
      style={{
        borderWidth: 1,
        borderColor: PRIMARY,
        backgroundColor: `${PRIMARY}0E`,
        paddingVertical: 8,
        paddingHorizontal: 18,
        borderRadius: 9,
      }}
    >
      <Text style={{ fontFamily: FONTS.sansSemibold, fontSize: 13, color: PRIMARY }}>Retry</Text>
    </Touchable>
  </View>
);

const DAYS = ['Today', 'Tomorrow', 'This week', 'Later'] as const;
const TIME_FILLS = [
  { label: 'Morning', v: '08:00' },
  { label: 'Afternoon', v: '14:00' },
  { label: 'Evening', v: '18:00' },
  { label: 'Night', v: '21:00' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const dateLabel = (iso: string): string => {
  const d = dateFromISO(iso); // parse from parts (avoids UTC off-by-one on the label)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
const isoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Build Date objects from parts — NEVER `new Date("2026-06-18")` (parsed as UTC, so
// the picker can show the previous day on iOS) or `new Date("...T08:00")` (no seconds
// is rejected by some engines).
const dateFromISO = (s: string): Date => {
  const [y, mo, d] = s.split('-').map(Number);
  return new Date(y ?? 1970, (mo ?? 1) - 1, d ?? 1);
};
const dateFromTime = (t: string): Date => {
  const [h, mi] = t.split(':').map(Number);
  const x = new Date();
  x.setHours(h ?? 0, mi ?? 0, 0, 0);
  return x;
};
const startOfDay = (d: Date): Date => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const addDays = (d: Date, n: number): Date => {
  const x = new Date(d);
  x.setDate(d.getDate() + n);
  return x;
};
const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();
/** Monday=0 … Sunday=6. */
const monDow = (d: Date): number => (d.getDay() + 6) % 7;
const isOverdue = (p: PlanItem): boolean => {
  if (p.done) return false;
  if (p.overdue) return true;
  const s = `${p.target ?? ''} ${p.facultyDue ?? ''}`.toLowerCase();
  return s.includes('yesterday') || s.includes('overdue') || s.includes('days ago');
};

const LOG_BATCH = 4;
/**
 * Per-goal progress log. Its OWN open state (not screen-level) is the key fix for the
 * "lag on expand": toggling it re-renders ONLY this small block, so the goal cards and
 * task lists don't re-render at all → it opens instantly. Rows then reveal in small
 * batches so even a long log fills in step-by-step instead of one heavy frame.
 */
const ProgressLog = ({
  history,
  target,
}: {
  history: Goal['history'];
  target: number;
}): JSX.Element => {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(LOG_BATCH);
  const rows = [...history].reverse();

  const toggle = (): void => {
    animateNext();
    const next = !open;
    setOpen(next);
    if (next) setShown(LOG_BATCH); // restart the staggered reveal each time it opens
  };

  // Reveal the rest a batch at a time after the first paint (keeps the open snappy).
  useEffect(() => {
    if (!open || shown >= rows.length) return;
    const id = setTimeout(() => setShown((n) => Math.min(rows.length, n + LOG_BATCH)), 90);
    return () => clearTimeout(id);
  }, [open, shown, rows.length]);

  return (
    <View style={styles.logWrap}>
      <Touchable accessibilityLabel="Progress log" onPress={toggle} style={styles.logToggle}>
        <Icon.clock size={12} color={T.mutedSoft} />
        <Text style={styles.logToggleText}>Progress log</Text>
        <Text style={styles.logCount}>{history.length}</Text>
        <Icon.chevronDown
          size={12}
          color={T.mutedSoft}
          style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
        />
      </Touchable>
      {open ? (
        <View style={{ marginTop: 9, gap: 7 }}>
          {rows.slice(0, shown).map((h, hi) => (
            // eslint-disable-next-line react/no-array-index-key
            <View key={hi} style={styles.logPoint}>
              <View style={styles.logDot} />
              <Text style={styles.logN}>
                {h.n}/{target}
              </Text>
              <Text style={styles.logTs}>{h.ts}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
};

export const PlannerScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const onBack = (): void => navigation.goBack();

  // ── server state ──
  const goalsQ = useWeeklyGoals();
  const tasksQ = useTasks();
  const m = usePlannerMutations();

  const wg: WeeklyGoalsVM | undefined = goalsQ.data;
  const goals: Goal[] = wg?.goals ?? [];
  const goalLog: GoalLogEntry[] = wg?.activity ?? [];
  const suggestions: { label: string; target: number }[] = wg?.suggestions ?? [];
  const history: GoalHistoryEntry[] = wg?.history ?? [];
  const pastHit = wg?.hit ?? 0;
  const pastTotal = wg?.total ?? 0;
  const plan: PlanItem[] = tasksQ.data ?? [];

  // SYNCHRONOUS in-flight guard — blocks a same-frame double-tap before the global
  // loader overlay (which also blocks touches) has rendered.
  const busyRef = useRef(false);
  /**
   * Run one action behind the GLOBAL blocking loader, with a success toast (API
   * message) and an OK alert on failure. `onOk` runs extra success work (e.g. close
   * the add-form). The loader's minimum visible time is handled by <LoaderHost/>.
   */
  const run = (
    label: string,
    fn: () => Promise<{ message?: string }>,
    fallback: string,
    onOk?: () => void,
  ): void => {
    if (busyRef.current) return;
    busyRef.current = true;
    Keyboard.dismiss(); // so the overlay isn't competing with the soft keyboard
    showLoader(label);
    void fn()
      .then((r) => {
        showToast(r.message || fallback);
        onOk?.();
      })
      .catch((e) => showAlert(errText(e)))
      .finally(() => {
        busyRef.current = false;
        hideLoader();
      });
  };

  // ── goal mutations (server-first; the hook refetches to sync the activity log) ──
  const addGoal = (label: string, target: number): void =>
    run(
      'Saving goal…',
      () => m.setGoal.mutateAsync({ title: label.trim(), targetCount: target }),
      'Goal added',
    );
  const editGoal = (id: string, label: string, target: number): void =>
    run(
      'Saving goal…',
      () => m.setGoal.mutateAsync({ goalId: Number(id), title: label.trim(), targetCount: target }),
      'Goal updated',
    );
  const deleteGoal = (id: string): void =>
    run('Deleting goal…', () => m.deleteGoal.mutateAsync(Number(id)), 'Goal deleted');
  const logGoalProgress = (id: string): void =>
    run('Logging progress…', () => m.logGoal.mutateAsync({ id: Number(id) }), 'Progress logged');

  // ── task mutations ──
  const toggleDone = (id: string): void => {
    if (busyRef.current) return;
    const item = plan.find((x) => x.id === id);
    if (!item) return;
    const status = item.done ? 'incomplete' : 'completed';
    run(
      item.done ? 'Updating task…' : 'Completing…',
      () => m.updateStatus.mutateAsync({ id: Number(id), status }),
      status === 'completed' ? 'Task completed' : 'Task updated',
    );
  };
  const removeItem = (id: string): void =>
    run('Removing task…', () => m.deleteTask.mutateAsync(Number(id)), 'Task deleted');

  // ── ui state ──
  const [tab, setTab] = useState<PlannerTab>('tasks');
  const [adding, setAdding] = useState<string | null>(null);
  const [txt, setTxt] = useState('');
  const [time, setTime] = useState('');
  const [date, setDate] = useState('');
  const [pick, setPick] = useState<'date' | 'time' | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [adder, setAdder] = useState<GoalDraft | null>(null);
  const [gEdit, setGEdit] = useState<GoalDraft | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [showAllLog, setShowAllLog] = useState(false);
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  // Wraps all scroll content; the open editor measures its position against this node.
  const contentRef = useRef<View>(null);
  // The currently-open inline editor (add task / add or edit goal) — only one mounts
  // at a time, so a single ref always points at whichever is open.
  const formRef = useRef<View>(null);

  // When an inline editor opens, its input mounts below existing content and
  // auto-focuses — on a long list it would open off-screen. Measure the form's real
  // offset inside the scroll content and scroll it to the top of the viewport (above
  // the keyboard). Keyed on stable open/close identifiers (not the draft objects) so
  // typing doesn't re-trigger a scroll.
  const adderOpen = adder != null;
  const editingId = gEdit?.id ?? null;
  useEffect(() => {
    if (!adding && !adderOpen && !editingId) return undefined;
    // Let the form mount + lay out before measuring.
    const t = setTimeout(() => {
      const form = formRef.current;
      const content = contentRef.current;
      if (!form || !content) return;
      // New Arch (Fabric) measureLayout takes the host-component ref directly, not a
      // findNodeHandle number.
      form.measureLayout(
        content,
        (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }),
        () => undefined,
      );
    }, 180);
    return () => clearTimeout(t);
  }, [adding, adderOpen, editingId]);

  // ── real-date anchors (Mon–Sun weeks; "later" = next week onward) ──
  const today0 = startOfDay(new Date());
  const tomorrow = addDays(today0, 1);
  const thisSunday = addDays(today0, 6 - monDow(today0)); // end of this week
  const nextMonday = addDays(thisSunday, 1);
  // "This week" starts the day AFTER tomorrow — Today/Tomorrow have their own sections.
  const thisWeekMin = addDays(today0, 2);

  const bucket = (p: PlanItem): string => {
    // Mirrors the backend rules. null due → Today; date compared by its parts only
    // (due_datetime has no Z, so never parse it as UTC).
    if (!p.dueISO) return 'Today';
    const [y, mo, d] = p.dueISO.substring(0, 10).split('-').map(Number);
    const dd = startOfDay(new Date(y ?? 1970, (mo ?? 1) - 1, d ?? 1));
    if (dd.getTime() <= today0.getTime()) return 'Today'; // includes overdue
    if (sameDay(dd, tomorrow)) return 'Tomorrow';
    return dd.getTime() <= thisSunday.getTime() ? 'This week' : 'Later';
  };
  const resetForm = (): void => {
    setTxt('');
    setTime('');
    setDate('');
    setPick(null);
  };
  // Open the add-form for a section. Today/Tomorrow auto-fill the date (no picker);
  // This week / Later open a date picker with a min/max bound (set on the picker).
  const openAdd = (sectionDay: string): void => {
    if (adding === sectionDay) {
      setAdding(null);
      resetForm();
      return;
    }
    resetForm();
    if (sectionDay === 'Today') setDate(isoDate(today0));
    else if (sectionDay === 'Tomorrow') setDate(isoDate(tomorrow));
    setAdding(sectionDay);
  };
  // Add task requires text + a date (date is auto-filled for Today/Tomorrow, picked
  // for This week/Later). Time stays optional.
  const canAdd = !!txt.trim() && !!date;
  const submit = (day: string): void => {
    if (busyRef.current || !canAdd) return;
    // Today bucket: a chosen time must be later than the current time.
    if (day === 'Today' && time && hmMinutes(time) <= nowMinutes()) {
      showToast('Pick a time later than now for today');
      return;
    }
    // due_datetime is IST-local, no Z (e.g. "2026-06-18T18:00"); time_of_day from the time.
    const dueDatetime = date ? `${date}T${time || '23:59'}` : undefined;
    run(
      'Adding task…',
      () =>
        m.insertTask.mutateAsync({ title: txt.trim(), dueDatetime, timeOfDay: todFromTime(time) }),
      'Task added',
      () => {
        setAdding(null);
        resetForm();
      },
    );
  };

  const active = plan.filter((p) => !p.done);
  const done = plan.filter((p) => p.done);
  const taskFlag = (p: PlanItem): 'overdue' | 'pending' | null => {
    if (p.done) return null;
    if (isOverdue(p)) return 'overdue';
    if (p.dueISO) return new Date(p.dueISO).getTime() < Date.now() ? 'overdue' : 'pending';
    return null;
  };

  // ── task row ──
  const renderRow = (p: PlanItem, showDivider: boolean): JSX.Element => {
    const flag = taskFlag(p);
    const accent = flag === 'overdue' ? ST.danger : flag === 'pending' ? ST.warning : 'transparent';
    const clockColor = p.done ? T.mutedSoft : flag === 'overdue' ? ST.danger : PRIMARY;
    return (
      <View
        key={p.id}
        style={[styles.row, { borderBottomWidth: showDivider ? 1 : 0, borderLeftColor: accent }]}
      >
        <Touchable
          accessibilityLabel={p.done ? 'Mark not done' : 'Mark done'}
          onPress={() => toggleDone(p.id)}
          style={[
            styles.check,
            p.done
              ? { backgroundColor: ST.success, borderColor: 'transparent' }
              : { borderColor: flag === 'overdue' ? ST.danger : T.line },
          ]}
        >
          {p.done ? <Icon.check size={12} color="#fff" /> : null}
        </Touchable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={[
              styles.rowTitle,
              p.done ? { textDecorationLine: 'line-through', color: T.muted } : null,
            ]}
          >
            {p.title}
          </Text>
          <View style={styles.rowMeta}>
            {p.target || p.dueISO ? (
              <View style={styles.metaItem}>
                <Icon.clock size={11} color={clockColor} />
                <Text style={[styles.metaClock, { color: clockColor }]}>{p.target}</Text>
              </View>
            ) : null}
            {flag === 'overdue' ? <OverduePill /> : null}
            {flag === 'pending' ? (
              <View style={styles.pendingPill}>
                <Icon.clock size={10} color={ST.warning} />
                <Text style={styles.pendingText}>Pending</Text>
              </View>
            ) : null}
            {p.done && p.doneAt ? (
              <View style={styles.donePill}>
                <Icon.check size={9} color={ST.success} />
                <Text style={styles.doneText}>{p.doneAt}</Text>
              </View>
            ) : null}
            <View style={p.facultyDue ? styles.facultyTag : styles.selfTag}>
              <Text style={p.facultyDue ? styles.facultyTagText : styles.selfTagText}>
                {p.facultyDue ? 'Faculty' : 'Self-set'}
              </Text>
            </View>
          </View>
        </View>
        <Touchable
          accessibilityLabel="Remove"
          onPress={() =>
            showConfirm({
              title: 'Remove task',
              message: `Remove “${p.title}”?`,
              confirmText: 'Yes',
              cancelText: 'No',
              destructive: true,
              onConfirm: () => removeItem(p.id),
            })
          }
          style={styles.rowX}
        >
          <Icon.x size={13} color={T.mutedSoft} />
        </Touchable>
      </View>
    );
  };

  // ── add-task form ──
  const renderAddForm = (day: string): JSX.Element => (
    <View ref={formRef} style={styles.addForm}>
      <View>
        <TextInput
          autoFocus
          value={txt}
          onChangeText={setTxt}
          multiline
          // Done just closes the keyboard (no submit); text wraps to the next line.
          blurOnSubmit
          returnKeyType="done"
          maxLength={500}
          placeholder="What do you want to get done?"
          placeholderTextColor={T.mutedSoft}
          style={styles.addInput}
        />
        <Text style={styles.charCount}>{txt.length}/500</Text>
      </View>
      <View style={styles.addRow}>
        {day === 'Today' || day === 'Tomorrow' ? (
          // Auto-filled date for these sections — fixed, no picker.
          <View style={[styles.pickBtn, styles.pickFixed]}>
            <Icon.clock size={12} color={PRIMARY} />
            <Text style={[styles.pickText, { color: T.ink }]}>{date ? dateLabel(date) : day}</Text>
          </View>
        ) : (
          <Touchable
            accessibilityLabel="Pick date"
            onPress={() => setPick('date')}
            style={[styles.pickBtn, { borderColor: date ? PRIMARY : T.line }]}
          >
            <Icon.clock size={12} color={date ? PRIMARY : T.muted} />
            <Text style={[styles.pickText, { color: date ? T.ink : T.muted }]}>
              {date ? dateLabel(date) : 'Date'}
            </Text>
          </Touchable>
        )}
        <Touchable
          accessibilityLabel="Pick time"
          onPress={() => setPick('time')}
          style={[styles.pickBtn, { borderColor: time ? PRIMARY : T.line }]}
        >
          <Icon.clock size={12} color={time ? PRIMARY : T.muted} />
          <Text style={[styles.pickText, { color: time ? T.ink : T.muted }]}>{time || 'Time'}</Text>
        </Touchable>
        <Text style={styles.optionalNote}>deadline optional</Text>
      </View>
      <View style={styles.fillRow}>
        {TIME_FILLS.map((t) => {
          const on = time === t.v;
          // Today: a preset earlier than (or equal to) now can't be selected.
          const past = day === 'Today' && hmMinutes(t.v) <= nowMinutes();
          return (
            <Touchable
              key={t.v}
              accessibilityLabel={t.label}
              onPress={() => {
                if (!past) setTime(t.v);
              }}
              style={[
                styles.fillChip,
                {
                  borderColor: on ? PRIMARY : T.line,
                  backgroundColor: on ? `${PRIMARY}12` : T.surface,
                  opacity: past ? 0.4 : 1,
                },
              ]}
            >
              <Text style={[styles.fillText, { color: on ? PRIMARY : T.muted }]}>{t.label}</Text>
            </Touchable>
          );
        })}
      </View>
      <View style={styles.addActions}>
        <PrimaryButton
          label="Add task"
          onPress={() => submit(day)}
          disabled={!canAdd}
          height={32}
          fontSize={12.5}
        />
        <Touchable
          accessibilityLabel="Cancel"
          onPress={() => {
            setAdding(null);
            resetForm();
          }}
          style={styles.cancelBtn}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Touchable>
      </View>
    </View>
  );

  // ── goal editor box (add + edit) ──
  const renderGoalEditor = (
    state: GoalDraft,
    setState: (d: GoalDraft) => void,
    onSave: () => void,
    onCancel: () => void,
    saveLabel: string,
    // Lower bound for the target — when editing, can't drop below logged progress.
    min = 1,
  ): JSX.Element => (
    <View ref={formRef} style={styles.goalEditor}>
      <View>
        <Text style={styles.editorLabel}>What do you want to achieve?</Text>
        <TextInput
          autoFocus
          value={state.label}
          onChangeText={(v) => setState({ ...state, label: v })}
          placeholder="e.g. Revise 2 chapters of DBMS"
          placeholderTextColor={T.mutedSoft}
          maxLength={500}
          multiline
          blurOnSubmit
          returnKeyType="done"
          style={styles.editorInput}
        />
        <Text style={styles.charCount}>{state.label.length}/500</Text>
      </View>
      <View style={styles.editorRow}>
        <View>
          <Text style={styles.editorLabel}>Times this week</Text>
          <Stepper
            value={state.target}
            min={min}
            onChange={(v) => setState({ ...state, target: v })}
          />
        </View>
        <PrimaryButton
          label={saveLabel}
          onPress={onSave}
          disabled={!state.label.trim()}
          height={38}
          fontSize={13}
        />
        <Touchable accessibilityLabel="Cancel" onPress={onCancel} style={styles.editorCancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Touchable>
      </View>
    </View>
  );

  const logTone = (a: GoalLogAction): string =>
    a === 'added' ? ST.success : a === 'deleted' ? ST.danger : PRIMARY;
  const LogIcon = ({ a }: { a: GoalLogAction }): JSX.Element =>
    a === 'added' ? (
      <Icon.plus size={12} color={ST.success} />
    ) : a === 'deleted' ? (
      <Icon.x size={12} color={ST.danger} />
    ) : (
      <Icon.edit size={12} color={PRIMARY} />
    );

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: insets.top }}>
        <PageHeader
          title="My planner"
          subtitle="Your tasks and weekly goals in one place"
          onBack={onBack}
        />
      </View>

      {/* tab switcher */}
      <View style={styles.tabWrap}>
        <View style={styles.tabBar}>
          {(
            [
              { k: 'tasks', label: 'Tasks', n: active.length },
              { k: 'goals', label: 'Weekly goals', n: goals.length },
            ] as const
          ).map((t) => {
            const on = tab === t.k;
            return (
              <Touchable
                key={t.k}
                accessibilityLabel={t.label}
                onPress={() => setTab(t.k)}
                style={[styles.tab, on ? styles.tabOn : null]}
              >
                <Text style={[styles.tabText, on ? styles.tabTextOn : null]}>{t.label}</Text>
                <Text style={[styles.tabCount, { color: on ? PRIMARY : T.mutedSoft }]}>{t.n}</Text>
              </Touchable>
            );
          })}
        </View>
      </View>

      <KeyboardAwareScrollView
        ref={scrollRef}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
      >
        <View ref={contentRef} style={{ gap: 16 }}>
          {/* ════ TASKS ════ */}
          {tab === 'tasks' ? (
            tasksQ.isPending ? (
              <PlannerSkeleton />
            ) : tasksQ.isError ? (
              <ErrorRetry label="Couldn’t load your tasks" onRetry={() => void tasksQ.refetch()} />
            ) : (
              <>
                {DAYS.map((day) => {
                  const items = active.filter((p) => bucket(p) === day);
                  const empty = items.length === 0 && adding !== day;
                  return (
                    <View key={day}>
                      <View style={styles.dayHead}>
                        <Text style={styles.dayTitle}>
                          {day} <Text style={styles.dayCount}>{items.length}</Text>
                        </Text>
                        <Touchable
                          accessibilityLabel={`Add to ${day}`}
                          onPress={() => openAdd(day)}
                          style={styles.addLink}
                        >
                          <Icon.plus size={13} color={PRIMARY} />
                          <Text style={styles.addLinkText}>Add</Text>
                        </Touchable>
                      </View>
                      {empty ? (
                        <View style={styles.emptyCard}>
                          <Text style={styles.emptyText}>Nothing here yet.</Text>
                        </View>
                      ) : (
                        <View style={styles.listCard}>
                          {items.map((p, i) =>
                            renderRow(p, i < items.length - 1 || adding === day),
                          )}
                          {adding === day ? renderAddForm(day) : null}
                        </View>
                      )}
                    </View>
                  );
                })}

                <View>
                  <Touchable
                    accessibilityLabel="Toggle completed"
                    onPress={() => setShowDone((v) => !v)}
                    style={styles.sectionToggle}
                  >
                    <Text style={styles.dayTitle}>
                      <Icon.check size={14} color={ST.success} /> Completed{' '}
                      <Text style={styles.dayCount}>{done.length}</Text>
                    </Text>
                    <Text style={styles.toggleAction}>{showDone ? 'Hide' : 'Show'}</Text>
                  </Touchable>
                  {showDone ? (
                    done.length === 0 ? (
                      <View style={[styles.emptyCard, { marginTop: 9 }]}>
                        <Text style={styles.emptyText}>Tick tasks off and they collect here.</Text>
                      </View>
                    ) : (
                      <View style={[styles.listCard, { marginTop: 9 }]}>
                        {done.map((p, i) => renderRow(p, i < done.length - 1))}
                      </View>
                    )
                  ) : null}
                </View>
              </>
            )
          ) : null}

          {/* ════ WEEKLY GOALS ════ */}
          {tab === 'goals' ? (
            goalsQ.isPending ? (
              <PlannerSkeleton goals />
            ) : goalsQ.isError ? (
              <ErrorRetry label="Couldn’t load your goals" onRetry={() => void goalsQ.refetch()} />
            ) : (
              <>
                <View style={styles.goalsHead}>
                  <View style={{ minWidth: 0 }}>
                    <Text style={styles.goalsTitle}>This week</Text>
                    <Text style={styles.goalsSub}>
                      Resets Sunday
                      {goals[0]?.daysLeft != null
                        ? ` · ${goals[0].daysLeft} day${goals[0].daysLeft === 1 ? '' : 's'} left`
                        : ''}
                    </Text>
                  </View>
                  {!adder ? (
                    <PrimaryButton
                      label="Add a goal"
                      leading={<Icon.plus size={13} color={inkOn(PRIMARY)} />}
                      onPress={() => {
                        setAdder({ label: '', target: 5 });
                        setGEdit(null);
                      }}
                      height={34}
                      fontSize={12.5}
                    />
                  ) : null}
                </View>

                {goals.length === 0 && !adder ? (
                  <View style={styles.goalsEmpty}>
                    <View style={styles.goalsEmptyIcon}>
                      <Icon.target size={20} color={T.mutedSoft} />
                    </View>
                    <Text style={styles.goalsEmptyTitle}>No goals set for this week</Text>
                    <Text style={styles.goalsEmptySub}>Add one below or pick a suggestion.</Text>
                  </View>
                ) : null}

                <View style={{ gap: 12 }}>
                  {goals.map((g) => {
                    const pct = Math.round((g.done / g.target) * 100);
                    const complete = g.done >= g.target;
                    if (gEdit && gEdit.id === g.id) {
                      return (
                        <View key={g.id}>
                          {renderGoalEditor(
                            gEdit,
                            setGEdit,
                            () => {
                              editGoal(g.id, gEdit.label, gEdit.target);
                              setGEdit(null);
                            },
                            () => setGEdit(null),
                            'Save changes',
                            // Can't set the weekly target below what's already logged.
                            Math.max(1, g.done),
                          )}
                        </View>
                      );
                    }
                    return (
                      <View
                        key={g.id}
                        style={[
                          styles.goalCard,
                          complete
                            ? { backgroundColor: ST.successSoft, borderColor: `${ST.success}66` }
                            : null,
                        ]}
                      >
                        <View style={styles.goalTop}>
                          <Ring
                            value={pct}
                            size={52}
                            stroke={6}
                            color={complete ? ST.success : PRIMARY}
                            track={T.surfaceAlt}
                          >
                            <Text style={styles.ringText}>
                              {g.done}/{g.target}
                            </Text>
                          </Ring>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.goalLabel}>{g.label}</Text>
                            <View style={{ marginTop: 8 }}>
                              <Bar
                                value={pct}
                                color={complete ? ST.success : pct < 60 ? ST.warning : PRIMARY}
                                height={6}
                                track={T.surfaceAlt}
                              />
                            </View>
                          </View>
                        </View>
                        <View style={styles.goalActions}>
                          {complete ? (
                            <View style={styles.metaItem}>
                              <Icon.check size={13} color={ST.success} />
                              <Text style={styles.smashed}>Goal smashed</Text>
                            </View>
                          ) : (
                            <PrimaryButton
                              label="Log progress"
                              leading={<Icon.plus size={12} color={inkOn(PRIMARY)} />}
                              onPress={() => logGoalProgress(g.id)}
                              // No background actions while this goal's delete-confirm is open.
                              disabled={confirmDel === g.id}
                              height={30}
                              fontSize={12}
                            />
                          )}
                          <View style={styles.goalBtns}>
                            {confirmDel === g.id ? null : (
                              <Touchable
                                accessibilityLabel="Edit goal"
                                onPress={() => {
                                  setGEdit({ id: g.id, label: g.label, target: g.target });
                                  setAdder(null);
                                }}
                                style={styles.ghostBtn}
                              >
                                <Icon.edit size={12} color={T.muted} />
                                <Text style={styles.ghostText}>Edit</Text>
                              </Touchable>
                            )}
                            {confirmDel === g.id ? (
                              <View style={styles.confirmRow}>
                                <Touchable
                                  accessibilityLabel="Confirm delete"
                                  onPress={() => {
                                    deleteGoal(g.id);
                                    setConfirmDel(null);
                                  }}
                                  style={styles.confirmBtn}
                                >
                                  <Text style={styles.confirmText}>Confirm</Text>
                                </Touchable>
                                <Touchable
                                  accessibilityLabel="Cancel delete"
                                  onPress={() => setConfirmDel(null)}
                                  style={styles.delCancelBtn}
                                >
                                  <Text style={styles.cancelText}>Cancel</Text>
                                </Touchable>
                              </View>
                            ) : (
                              <Touchable
                                accessibilityLabel="Delete goal"
                                onPress={() => setConfirmDel(g.id)}
                                style={styles.ghostBtn}
                              >
                                <Icon.x size={12} color={ST.danger} />
                                <Text style={[styles.ghostText, { color: ST.danger }]}>Delete</Text>
                              </Touchable>
                            )}
                          </View>
                        </View>
                        {g.history.length > 0 ? (
                          <ProgressLog history={g.history} target={g.target} />
                        ) : null}
                      </View>
                    );
                  })}
                </View>

                {adder
                  ? renderGoalEditor(
                      adder,
                      setAdder,
                      () => {
                        addGoal(adder.label, adder.target);
                        setAdder(null);
                      },
                      () => setAdder(null),
                      'Add goal',
                    )
                  : null}

                {/* suggested goals */}
                <View>
                  <Text style={styles.eyebrow}>Suggested goals · tap to customise</Text>
                  <View style={{ gap: 9 }}>
                    {suggestions.map((p, i) => (
                      <Touchable
                        key={i}
                        accessibilityLabel={p.label}
                        onPress={() => {
                          setAdder({ label: p.label, target: p.target });
                          setGEdit(null);
                        }}
                        style={styles.preset}
                      >
                        <Text style={styles.presetLabel}>{p.label}</Text>
                        <View style={styles.metaItem}>
                          <Text style={styles.presetX}>×{p.target}</Text>
                          <Icon.plus size={13} color={PRIMARY} />
                        </View>
                      </Touchable>
                    ))}
                  </View>
                </View>

                {/* goal activity */}
                <View>
                  <Text style={styles.eyebrow}>Goal activity</Text>
                  <View style={styles.listCard}>
                    {goalLog.length === 0 ? (
                      <View style={{ padding: 14 }}>
                        <Text style={[styles.emptyText, { textAlign: 'center' }]}>
                          No changes yet.
                        </Text>
                      </View>
                    ) : null}
                    {(showAllLog ? goalLog : goalLog.slice(0, 5)).map((e, i) => (
                      <View
                        key={e.id}
                        style={[
                          styles.logEntry,
                          { borderBottomWidth: i < goalLog.length - 1 ? 1 : 0 },
                        ]}
                      >
                        <View
                          style={[
                            styles.logEntryIcon,
                            { backgroundColor: `${logTone(e.action)}1A` },
                          ]}
                        >
                          <LogIcon a={e.action} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.logEntryTitle}>
                            <Text style={{ fontFamily: FONTS.sansBold, color: logTone(e.action) }}>
                              {e.action === 'added'
                                ? 'Added'
                                : e.action === 'deleted'
                                  ? 'Deleted'
                                  : 'Modified'}
                            </Text>{' '}
                            · {e.label}
                          </Text>
                          {e.detail ? <Text style={styles.logEntryDetail}>{e.detail}</Text> : null}
                        </View>
                        <Text style={styles.logTs}>{e.ts}</Text>
                      </View>
                    ))}
                  </View>
                  {goalLog.length > 5 ? (
                    <Touchable
                      accessibilityLabel="Toggle all activity"
                      onPress={() => setShowAllLog((v) => !v)}
                      style={{ marginTop: 8 }}
                    >
                      <Text style={styles.linkText}>
                        {showAllLog ? 'Show less' : `Show all (${goalLog.length})`}
                      </Text>
                    </Touchable>
                  ) : null}
                </View>

                {/* past goals */}
                <View>
                  <Touchable
                    accessibilityLabel="Toggle past goals"
                    onPress={() => setShowPast((v) => !v)}
                    style={[styles.sectionToggle, { marginBottom: 9 }]}
                  >
                    <Text style={styles.eyebrow}>
                      Past goals · {pastHit}/{pastTotal} hit
                    </Text>
                    <Text style={styles.toggleAction}>{showPast ? 'Hide' : 'Show'}</Text>
                  </Touchable>
                  {showPast ? (
                    <View style={styles.listCard}>
                      {history.map((g, i) => (
                        <View
                          key={i}
                          style={[
                            styles.pastRow,
                            { borderBottomWidth: i < history.length - 1 ? 1 : 0 },
                          ]}
                        >
                          <View
                            style={[
                              styles.pastIcon,
                              { backgroundColor: g.hit ? ST.successSoft : `${ST.warning}1A` },
                            ]}
                          >
                            {g.hit ? (
                              <Icon.check size={14} color={ST.success} />
                            ) : (
                              <Icon.clock size={13} color={ST.warning} />
                            )}
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.pastLabel}>{g.label}</Text>
                            <Text style={styles.pastWeek}>{g.week}</Text>
                          </View>
                          <Text style={[styles.pastScore, { color: g.hit ? ST.success : T.muted }]}>
                            {g.done}/{g.target}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              </>
            )
          ) : null}
        </View>
      </KeyboardAwareScrollView>

      {/* cross-platform date / time picker for the add-task form. The DATE picker is
          only reachable from "This week" (min today → max this Sunday) and "Later"
          (min next Monday); Today/Tomorrow auto-fill without a picker. */}
      <DateTimeModal
        visible={!!pick}
        mode={pick ?? 'date'}
        value={
          pick === 'date'
            ? date
              ? dateFromISO(date)
              : adding === 'Later'
                ? nextMonday
                : adding === 'This week'
                  ? thisWeekMin
                  : today0
            : time
              ? dateFromTime(time)
              : new Date()
        }
        minimumDate={
          pick === 'date'
            ? adding === 'Later'
              ? nextMonday
              : adding === 'This week'
                ? thisWeekMin
                : undefined
            : undefined
        }
        maximumDate={
          pick === 'date' && adding === 'This week'
            ? // guard against an inverted range late in the week (min > Sunday)
              thisSunday.getTime() >= thisWeekMin.getTime()
              ? thisSunday
              : thisWeekMin
            : undefined
        }
        onConfirm={(d) => {
          setPick(null);
          if (pick === 'date') {
            setDate(isoDate(d));
          } else {
            // Today: reject a time at/earlier than now.
            if (adding === 'Today' && d.getHours() * 60 + d.getMinutes() <= nowMinutes()) {
              showToast('Pick a time later than now for today');
              return;
            }
            setTime(
              `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
            );
          }
        }}
        onCancel={() => setPick(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  // tabs
  tabWrap: { paddingTop: 11, paddingHorizontal: 16, paddingBottom: 6, backgroundColor: T.bg },
  tabBar: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: T.surfaceAlt,
    padding: 4,
    borderRadius: 10,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
  },
  tabOn: { backgroundColor: T.surface },
  tabText: { fontFamily: FONTS.sansMedium, fontSize: 13, color: T.muted },
  tabTextOn: { fontFamily: FONTS.sansSemibold, color: T.ink },
  tabCount: { fontFamily: FONTS.monoBold, fontSize: 11.5 },
  // day section
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // Extra gap so the header "Add" isn't a fat-finger away from the first row's ✕.
    marginBottom: 13,
  },
  dayTitle: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  dayCount: { fontFamily: FONTS.monoBold, fontSize: 12, color: T.mutedSoft },
  // Padded so "Add" is a proper tap target, separated from the row ✕ below.
  addLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingLeft: 8,
  },
  addLinkText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5, color: PRIMARY },
  emptyCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    padding: 16,
  },
  emptyText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.mutedSoft, textAlign: 'center' },
  listCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    overflow: 'hidden',
  },
  // task row
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomColor: T.lineSoft,
    borderLeftWidth: 3,
  },
  check: {
    width: 19,
    height: 19,
    borderRadius: 6,
    marginTop: 1,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontFamily: FONTS.sansSemibold, fontSize: 13.5, color: T.ink, lineHeight: 18 },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaClock: { fontFamily: FONTS.mono, fontSize: 11 },
  pendingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ST.warningSoft,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  pendingText: {
    fontFamily: FONTS.monoBold,
    fontSize: 10,
    color: ST.warning,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  donePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ST.successSoft,
    paddingVertical: 1,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  doneText: { fontFamily: FONTS.monoBold, fontSize: 10, color: ST.success },
  facultyTag: {
    backgroundColor: ORANGE.soft,
    paddingVertical: 1,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  facultyTagText: { fontFamily: FONTS.monoBold, fontSize: 10, color: ORANGE.ink },
  selfTag: {
    backgroundColor: T.surfaceAlt,
    paddingVertical: 1,
    paddingHorizontal: 7,
    borderRadius: 5,
  },
  selfTagText: { fontFamily: FONTS.mono, fontSize: 10, color: T.mutedSoft },
  // Bigger, thumb-friendly tap target with breathing room from the "Add" control
  // above it (iOS: the ✕ and Add used to sit too close). No upward hitSlop — that
  // would reach back toward the Add link; separation comes from dayHead marginBottom.
  rowX: { padding: 10, marginLeft: 8 },
  charCount: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: T.mutedSoft,
    textAlign: 'right',
    marginTop: 4,
  },
  // add form
  addForm: { padding: 14, backgroundColor: T.surfaceAlt, gap: 8 },
  addInput: {
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 9,
    minHeight: 40,
    maxHeight: 120,
    textAlignVertical: 'top',
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: T.ink,
    backgroundColor: T.bg,
  },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 9,
    backgroundColor: T.surface,
  },
  pickFixed: { borderColor: PRIMARY, backgroundColor: `${PRIMARY}0E` },
  pickText: { fontFamily: FONTS.mono, fontSize: 12 },
  optionalNote: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  fillRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  fillChip: { borderWidth: 1, borderRadius: 7, paddingVertical: 3, paddingHorizontal: 9 },
  fillText: { fontFamily: FONTS.sans, fontSize: 11 },
  addActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cancelBtn: { marginLeft: 'auto', paddingVertical: 6, paddingHorizontal: 4 },
  cancelText: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted },
  // completed / section toggles
  sectionToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  toggleAction: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: PRIMARY },
  // goals
  goalsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  goalsTitle: { fontFamily: FONTS.sansBold, fontSize: 15, color: T.ink },
  goalsSub: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft, marginTop: 1 },
  goalsEmpty: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  goalsEmptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  goalsEmptyTitle: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  goalsEmptySub: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, marginTop: 3 },
  goalCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 14,
    paddingVertical: 15,
    paddingHorizontal: 16,
  },
  goalTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ringText: { fontFamily: FONTS.monoBold, fontSize: 12, color: T.ink },
  goalLabel: { fontFamily: FONTS.sansBold, fontSize: 14, color: T.ink },
  goalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    flexWrap: 'wrap',
  },
  smashed: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: ST.success },
  goalBtns: { marginLeft: 'auto', flexDirection: 'row', gap: 4 },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  ghostText: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, color: T.muted },
  confirmRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  confirmBtn: {
    backgroundColor: ST.danger,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 11,
  },
  confirmText: { fontFamily: FONTS.sansBold, fontSize: 11.5, color: '#fff' },
  // matches ghostBtn/confirmBtn height so the actions row doesn't grow on Delete
  delCancelBtn: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 11,
    justifyContent: 'center',
  },
  // goal editor
  goalEditor: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: `${PRIMARY}66`,
    borderRadius: 13,
    paddingVertical: 15,
    paddingHorizontal: 16,
    gap: 11,
  },
  editorLabel: { fontFamily: FONTS.sans, fontSize: 11, color: T.mutedSoft, marginBottom: 5 },
  editorInput: {
    minHeight: 40,
    maxHeight: 120,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: T.ink,
    backgroundColor: T.bg,
  },
  editorRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' },
  editorCancel: { height: 38, justifyContent: 'center', paddingHorizontal: 4 },
  // progress log
  logWrap: { marginTop: 12, borderTopWidth: 1, borderTopColor: T.lineSoft, paddingTop: 10 },
  logToggle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  logToggleText: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, color: T.muted },
  logCount: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.mutedSoft },
  logPoint: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: PRIMARY },
  logN: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.ink },
  logTs: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft, marginLeft: 'auto' },
  // eyebrow + activity
  eyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 9,
  },
  preset: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 15,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: T.line,
    backgroundColor: T.surface,
  },
  presetLabel: { fontFamily: FONTS.sansMedium, fontSize: 13, color: T.ink, flex: 1 },
  presetX: { fontFamily: FONTS.monoBold, fontSize: 12, color: T.muted },
  logEntry: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 11,
    paddingHorizontal: 15,
    borderBottomColor: T.lineSoft,
  },
  logEntryIcon: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  logEntryTitle: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.ink },
  logEntryDetail: { fontFamily: FONTS.mono, fontSize: 11, color: T.mutedSoft, marginTop: 2 },
  linkText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: PRIMARY },
  // past goals
  pastRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomColor: T.lineSoft,
  },
  pastIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastLabel: { fontFamily: FONTS.sansMedium, fontSize: 13, color: T.ink },
  pastWeek: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.mutedSoft },
  pastScore: { fontFamily: FONTS.monoBold, fontSize: 12.5 },
});
