// Shared bits for the Activity Wall flow — 1:1 with the prototype: the serif
// PageHeader, the filter WallDropdown (anchored menu in a transparent Modal so it
// isn't touch-clipped by the filter bar on Android), the FacultyActivity card, the
// DeadlineChooser (cross-platform native date picker) and the status/type/time helpers.
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';

import { Touchable } from '@core/components';
import { ensureOnline } from '@core/utils';
import { FEEDBACK_FEATURE_IDS } from '@modules/feedbacks';

import { Icon, type IconName } from './Icons';
import type { FacultyItem, StatusPillKey } from './types';
import { FONTS, inkOn, ORANGE, PRIMARY, ST, T, TEAL, toneOf, type ToneKey } from './theme';

const lh = (size: number, ratio: number): number => Math.round(size * ratio);

// Fixed width of the WallDropdown menu (used to right-align it under its trigger). Wide enough
// to show full type/test names on one line (was 220 → some names wrapped/looked truncated).
const MENU_WIDTH = 268;

/* ───────────────────────── Page header ───────────────────────── */
export function PageHeader({
  title,
  subtitle,
  onBack,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
}): JSX.Element {
  return (
    <View style={styles.header}>
      <Touchable onPress={onBack} style={styles.backBtn}>
        <Icon.chevronLeft size={17} color={T.muted} />
      </Touchable>
      <View style={styles.headerText}>
        <Text style={styles.hTitle}>{title}</Text>
        {subtitle ? <Text style={styles.hSub}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

/* ───────────────────────── Pulsing dot ───────────────────────── */
// ⚠️ The prototype's `l1-fade` CSS keyframe (opacity 0.35 ⇄ 1). Re-created with
// Animated so the live / open indicators breathe on both platforms.
function PulseDot({
  size,
  color,
  style,
}: {
  size: number;
  color: string;
  style?: StyleProp<ViewStyle>;
}): JSX.Element {
  const v = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1200, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.35, duration: 1200, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: v },
        style,
      ]}
    />
  );
}

/* ───────────────────────── Filter dropdown ───────────────────────── */
// Anchored menu rendered as an absolute overlay inside its (zIndexed) wrapper — NOT
// a native <Modal> (which renders inconsistently above react-native-screens). A
// full-bleed backdrop catches outside taps; Android hardware-back closes it.
export function WallDropdown({
  label,
  value,
  options,
  onPick,
  align = 'left',
  alwaysShowValue = false,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onPick: (o: string) => void;
  align?: 'left' | 'right';
  /** Semester has no "All" placeholder → always show the picked value. */
  alwaysShowValue?: boolean;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  // Where to anchor the menu, in window coordinates (measured from the trigger).
  const [anchor, setAnchor] = useState({ top: 0, left: 0 });
  const triggerRef = useRef<View>(null);
  const active = alwaysShowValue || value !== options[0];

  // The menu is a transparent Modal (not an inline absolute overlay) so it renders
  // above everything and isn't touch-clipped by the small filter bar — on Android,
  // a child overflowing its parent's bounds can't receive the scroll gesture.
  const openMenu = (): void => {
    const node = triggerRef.current;
    if (!node) {
      setOpen(true);
      return;
    }
    node.measureInWindow((x, y, w, h) => {
      const left = align === 'right' ? x + w - MENU_WIDTH : x;
      setAnchor({ top: y + h + 4, left: Math.max(8, left) });
      setOpen(true);
    });
  };

  return (
    <View ref={triggerRef} style={styles.ddWrap}>
      <Touchable
        onPress={() => (open ? setOpen(false) : openMenu())}
        style={[styles.ddTrigger, active ? styles.ddTriggerActive : null]}
      >
        <Text numberOfLines={1} style={[styles.ddLabel, active ? styles.ddLabelActive : null]}>
          {active ? value : label}
        </Text>
        <Icon.chevronDown size={12} color={active ? PRIMARY : T.muted} />
      </Touchable>
      <Modal
        transparent
        statusBarTranslucent
        visible={open}
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={StyleSheet.absoluteFill}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <View style={[styles.ddMenu, { top: anchor.top, left: anchor.left }]}>
            <ScrollView
              style={styles.ddScroll}
              showsVerticalScrollIndicator
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              bounces={false}
            >
              {options.map((o) => (
                <Touchable
                  key={o}
                  onPress={() => {
                    onPick(o);
                    setOpen(false);
                  }}
                  style={[styles.ddItem, o === value ? styles.ddItemActive : null]}
                >
                  {o === value ? <Icon.check size={13} color={PRIMARY} /> : null}
                  <Text style={styles.ddItemText}>{o}</Text>
                </Touchable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/* ───────────────────────── Deadline chooser ───────────────────────── */
const pad2 = (n: number): string => String(n).padStart(2, '0');
const fmtDate = (d: Date): string =>
  `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;

export function DeadlineChooser({
  onPick,
  onCancel,
  maxEnd,
}: {
  onPick: (label: string) => void;
  onCancel: () => void;
  /**
   * The activity's own end_time ("YYYY-MM-DD HH:MM:SS"). A target deadline PAST the moment the
   * activity closes can never be met, so it caps the calendar and hides any quick chip that
   * would land beyond it. Omit (planner insights, which have no window) for no cap.
   */
  maxEnd?: string | null;
}): JSX.Element {
  const [date, setDate] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  // The native inline iOS calendar doesn't shrink to its parent's width on its own — it renders
  // at its own intrinsic size, which overflows a narrower card (e.g. an Insights & actions item).
  // Measure the card and force the picker to that exact width.
  const [cardWidth, setCardWidth] = useState<number | null>(null);
  const today = new Date();
  const end = parseDT(maxEnd ?? null);
  // Never hand the picker a maximum BEFORE its minimum — the native Android dialog throws on
  // that, and an activity whose end has just slipped past (backend phase lag) should still
  // allow today rather than break the picker.
  const maxDate = end ? (end.getTime() < today.getTime() ? today : end) : undefined;
  // The chips are shortcuts, not choices: one that resolves past the end isn't offered at all.
  const withinEnd = (label: string): boolean => {
    if (!end) return true;
    const d = deadlineDateFor(label);
    return !d || startOfDay(d) <= startOfDay(end);
  };

  // ⚠️ Native date picker — cross-platform: Android shows a dialog (dismisses
  // itself), iOS shows an inline calendar we keep until the user taps Done.
  const onChange = (e: DateTimePickerEvent, selected?: Date): void => {
    if (Platform.OS !== 'ios') setShowPicker(false);
    if (e.type === 'set' && selected) setDate(selected);
  };

  const Quick = ({ label }: { label: string }): JSX.Element | null =>
    withinEnd(label) ? (
      <Touchable onPress={() => onPick(label)} style={styles.dcQuick}>
        <Text style={styles.dcQuickText}>{label}</Text>
      </Touchable>
    ) : null;

  return (
    <View style={styles.dc}>
      <Text style={styles.dcLabel}>Set your target deadline</Text>
      <View style={styles.dcRow} onLayout={(e) => setCardWidth(e.nativeEvent.layout.width)}>
        <Quick label="Today" />
        <Quick label="Tomorrow" />
        <Quick label="This weekend" />
        <Touchable onPress={() => setShowPicker(true)} style={styles.dcDate}>
          <Text style={styles.dcDateText}>{date ? fmtDate(date) : 'dd/mm/yyyy'}</Text>
          <Icon.calendar size={14} color={T.ink} />
        </Touchable>
        {date ? (
          <Touchable onPress={() => onPick(fmtDate(date))} style={styles.dcAdd}>
            <Text style={styles.dcAddText}>Add</Text>
          </Touchable>
        ) : null}
        <Touchable onPress={onCancel} style={styles.dcCancel}>
          <Text style={styles.dcCancelText}>Cancel</Text>
        </Touchable>
      </View>
      {end ? (
        <Text style={styles.dcHint}>
          Closes {dayLabel(end)} {timeLabel(end)} — your deadline can’t be later.
        </Text>
      ) : null}
      {showPicker ? (
        <DateTimePicker
          value={date ?? today}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          minimumDate={today}
          maximumDate={maxDate}
          onChange={onChange}
          accentColor={PRIMARY}
          style={cardWidth ? { width: cardWidth } : undefined}
        />
      ) : null}
      {showPicker && Platform.OS === 'ios' ? (
        <Touchable onPress={() => setShowPicker(false)} style={styles.dcDone}>
          <Text style={styles.dcDoneText}>Done</Text>
        </Touchable>
      ) : null}
    </View>
  );
}

/**
 * A DeadlineChooser label ("Today" / "Tomorrow" / "This weekend" / "dd/mm/yyyy") → the calendar
 * date it means, at local midnight. One implementation so the chooser hides exactly the chips
 * that `planDeadline` would place past an activity's end.
 */
const deadlineDateFor = (label: string): Date | null => {
  const now = new Date();
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = today0.getDay();
  const daysToSun = dow === 0 ? 0 : 7 - dow;
  if (label === 'Today') return today0;
  const shifted = (days: number): Date => {
    const d = new Date(today0);
    d.setDate(d.getDate() + days);
    return d;
  };
  if (label === 'Tomorrow') return shifted(1);
  if (label === 'This weekend') return shifted(daysToSun);
  const [dd, mm, yyyy] = label.split('/').map(Number);
  return dd && mm && yyyy ? new Date(yyyy, mm - 1, dd) : null;
};

/**
 * A DeadlineChooser label → the planner's { dueDatetime (IST, no Z), bucketHint }. Shared by the
 * Activity Wall and the dashboard faculty feed so "add to plan" behaves identically in both.
 *
 * `maxEnd` is the activity's end_time: the target defaults to 23:59 on the chosen day, but on the
 * activity's LAST day that would fall after it closes (e.g. 23:59 for a test ending 13:00), so
 * the deadline is clamped to the end itself. The chooser already stops the student picking a
 * later DAY; this is the same rule applied to the time of day.
 */
export const planDeadline = (
  label: string,
  maxEnd?: string | null,
): { dueISO: string | null; bucketHint: 'today' | 'tomorrow' | 'this_week' | 'later' } => {
  const now = new Date();
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = parseDT(maxEnd ?? null);
  const iso = (d: Date): string => {
    const at2359 = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59);
    const due = end && at2359.getTime() > end.getTime() ? end : at2359;
    return `${due.getFullYear()}-${pad2(due.getMonth() + 1)}-${pad2(due.getDate())}T${pad2(
      due.getHours(),
    )}:${pad2(due.getMinutes())}`;
  };
  const dow = today0.getDay();
  const daysToSun = dow === 0 ? 0 : 7 - dow;
  const d = deadlineDateFor(label);
  if (d) {
    const diff = Math.round((startOfDay(d) - today0.getTime()) / 86400000);
    const bucketHint =
      diff <= 0 ? 'today' : diff === 1 ? 'tomorrow' : diff <= daysToSun ? 'this_week' : 'later';
    return { dueISO: iso(d), bucketHint };
  }
  return { dueISO: null, bucketHint: 'today' };
};

/* ───────────────────────── Feature / phase / time helpers ───────────────────────── */
interface FeatureMeta {
  tone: ToneKey;
  icon: IconName;
}
// feature_id → icon + tone. The TEXT label comes from the API's `display_name`;
// this map only decides the icon/colour. Unknown ids fall back to a document icon.
// (Legend: backend feature table — 1 Objective … 37 Random Objective.)
const FEATURE_META: Record<number, FeatureMeta> = {
  1: { tone: 'orange', icon: 'target' }, // Objective
  2: { tone: 'teal', icon: 'play' }, // Live
  3: { tone: 'orange', icon: 'edit' }, // Subjective
  4: { tone: 'teal', icon: 'code' }, // Coding
  5: { tone: 'teal', icon: 'docs' }, // Assignment
  6: { tone: 'orange', icon: 'chat' }, // Feedback
  10: { tone: 'orange', icon: 'chat' }, // Live Survey
  21: { tone: 'orange', icon: 'help' }, // QOD
  22: { tone: 'teal', icon: 'code' }, // Gocode
  25: { tone: 'teal', icon: 'calendar' }, // Attendance
  26: { tone: 'orange', icon: 'flag' }, // Notify
  28: { tone: 'teal', icon: 'play' }, // Video Conference (Live Class)
  29: { tone: 'orange', icon: 'bulb' }, // Lesson Hooks
  32: { tone: 'teal', icon: 'zap' }, // Adaptive
  33: { tone: 'teal', icon: 'docs' }, // Documents
  34: { tone: 'teal', icon: 'layers' }, // Case Studies
  36: { tone: 'orange', icon: 'video' }, // Video Assessment
  37: { tone: 'orange', icon: 'target' }, // Random Objective
};
const featureMeta = (id: number): FeatureMeta =>
  FEATURE_META[id] ?? { tone: 'orange', icon: 'docs' };

interface PillStyle {
  fg: string;
  bg: string;
  /** solid fill (white text) — only `not_started`, the one state still needing action. */
  solid?: boolean;
  /** pulsing dot instead of a static dot. */
  pulse?: boolean;
  /** check icon instead of a dot (submitted / results_out). */
  check?: boolean;
}
// student_status_pill key → pill colour/affordance (API doc §1). The pill TEXT is the API's
// `student_status_pill_display`, rendered verbatim.
const STATUS_PILL: Record<StatusPillKey, PillStyle> = {
  upcoming: { fg: TEAL.ink, bg: TEAL.soft },
  not_started: { fg: '#fff', bg: ST.warning, solid: true, pulse: true },
  in_progress: { fg: ST.warning, bg: ST.warningSoft, pulse: true },
  submitted: { fg: ST.success, bg: ST.successSoft, check: true },
  missed: { fg: T.muted, bg: T.surfaceAlt },
  results_out: { fg: ST.success, bg: ST.successSoft, check: true },
};

function StatusPill({ pill, label }: { pill: StatusPillKey; label: string }): JSX.Element {
  const s = STATUS_PILL[pill] ?? { fg: T.muted, bg: T.surfaceAlt };
  return (
    <View style={[styles.pill, { backgroundColor: s.bg }]}>
      {s.pulse ? (
        <PulseDot size={6} color={s.fg} />
      ) : s.check ? (
        <Icon.check size={11} color={s.fg} />
      ) : (
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: s.fg }} />
      )}
      <Text style={[styles.pillText, { color: s.fg }]}>{label}</Text>
    </View>
  );
}
/** Left-rail colour off the pill (API doc §6). Returns null → fall back to the activity accent. */
const railFor = (pill: StatusPillKey | null): { color: string; dashed: boolean } | null => {
  if (pill === 'not_started' || pill === 'in_progress') return { color: ST.warning, dashed: false };
  if (pill === 'submitted' || pill === 'results_out') return { color: ST.success, dashed: false };
  if (pill === 'missed') return { color: T.mutedSoft, dashed: true };
  return null;
};

// Parse the backend's "YYYY-MM-DD HH:MM:SS" (local, no timezone) into a Date.
const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parseDT = (s: string | null): Date | null => {
  if (!s) return null;
  const [datePart, timePart] = s.split(' ');
  const [y, mo, d] = (datePart ?? '').split('-').map(Number);
  const [h, mi] = (timePart ?? '0:0').split(':').map(Number);
  if (!y || !mo || !d) return null;
  return new Date(y, mo - 1, d, h || 0, mi || 0);
};
const startOfDay = (d: Date): number =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const dayLabel = (d: Date): string => {
  const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return `${d.getDate()} ${MON3[d.getMonth()]}`;
};
// Day label for the SCHEDULED start→end range: Today/Tomorrow near, else the weekday name
// (Fri/Sat) within the week, else the date — matches the design ("Fri 9:00 AM → Sat 12:30 AM").
const WD3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const schedDay = (d: Date): string => {
  const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 1 && diff < 7) return WD3[d.getDay()] ?? '';
  return `${d.getDate()} ${MON3[d.getMonth()]}`;
};
// 24-hour "HH:MM" for the scheduled range (design shows "22:00–22:30").
const time24 = (d: Date): string =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const timeLabel = (d: Date): string => {
  const ap = d.getHours() >= 12 ? 'PM' : 'AM';
  const h = d.getHours() % 12 || 12;
  return `${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
};

interface TimeInfo {
  text: string;
  fg: string;
  bg: string;
  label: string;
  pulse?: boolean;
}
function timeInfo(a: FacultyItem, tone: { ink: string; soft: string }): TimeInfo | null {
  const start = parseDT(a.start);
  const end = parseDT(a.end);
  // Both ends of the window, correctly tensed for whichever one this phase is calling with:
  // an ongoing activity's start already happened ("Started") while its end hasn't ("Ends"); an
  // upcoming activity's start AND end are both ahead ("Starts"/"Ends"); a closed one's start AND
  // end are both behind ("Started"/"Ended"). Falls back to whichever single side is valid.
  const range = (startWord: string, endWord: string): string | null =>
    start && end
      ? `${startWord} ${dayLabel(start)} ${timeLabel(start)} · ${endWord} ${dayLabel(end)} ${timeLabel(end)}`
      : start
        ? `${startWord} ${dayLabel(start)} · ${timeLabel(start)}`
        : end
          ? `${endWord} ${dayLabel(end)} · ${timeLabel(end)}`
          : null;
  // A Live Survey (10) this student already submitted reads "View Results" — so no pulsing
  // "Open now" next to it (ISS_010); just the neutral window.
  if (a.status === 'ongoing' && a.featureId === 10 && a.submitted) {
    const span = range('Started', 'Ends');
    return span ? { text: span, fg: T.muted, bg: T.surfaceAlt, label: '' } : null;
  }
  if (a.status === 'ongoing') {
    return {
      text: range('Started', 'Ends') ?? 'Open now',
      fg: ST.warning,
      bg: ST.warningSoft,
      pulse: true,
      label: 'Open now',
    };
  }
  if (a.status === 'upcoming' && start) {
    return {
      text: range('Starts', 'Ends') ?? `Starts ${schedDay(start)} · ${time24(start)}`,
      fg: tone.ink,
      bg: tone.soft,
      label: 'Scheduled',
    };
  }
  if (end && (a.status === 'awaiting_results' || a.status === 'completed')) {
    if (a.featureId === 34 && start) {
      return {
        text: range('Started', 'Ended') ?? '',
        fg: T.muted,
        bg: T.surfaceAlt,
        label: '',
      };
    }
    // Other assessments — WHEN it started/closed, plus the score once graded AND released.
    const pct = a.graded && a.resultsReleased ? a.scorePercentage : null;
    // Feedback cards show the score as their own "40% SCORE" figure — don't repeat it here.
    const scored = pct != null && !isFeedbackResultsOut(a) ? ` · scored ${Math.round(pct)}%` : '';
    return {
      text: `${range('Started', 'Ended') ?? ''}${scored}`,
      fg: T.muted,
      bg: T.surfaceAlt,
      label: '',
    };
  }
  return null;
}

/**
 * Unit (7) / Subject (8) / General (9) Feedback: once results are out the card shows the
 * score as a big "40% SCORE" figure (matching the web card) INSTEAD of a "View Results"
 * button — there is no results screen to open for a feedback.
 */
const FEEDBACK_SCORE_FEATURES = new Set<number>([
  FEEDBACK_FEATURE_IDS.unit,
  FEEDBACK_FEATURE_IDS.subject,
  FEEDBACK_FEATURE_IDS.general,
]);
const isFeedbackResultsOut = (a: FacultyItem): boolean =>
  FEEDBACK_SCORE_FEATURES.has(a.featureId) && a.buttonPhase === 'view_results';

/* ───────────────────────── Faculty activity card ───────────────────────── */

// A notification's priority warrants the "IMPORTANT" badge when it's SET and not an explicit
// low/normal level. Backend sends 1 (high) / 0 (normal); robust to string forms too (high/urgent).
const NON_IMPORTANT_PRIORITY = new Set(['', '0', 'low', 'normal', 'medium', 'none', 'false']);
const isImportant = (p: number | string | null): boolean =>
  p != null && !NON_IMPORTANT_PRIORITY.has(String(p).trim().toLowerCase());

export function FacultyActivity({
  a,
  added,
  onAdd,
  onAction,
  onRead,
}: {
  a: FacultyItem;
  added: boolean;
  onAdd: (a: FacultyItem, target: string) => void;
  onAction: (a: FacultyItem) => void;
  /** Mark an Announcement (feature 26) as read. */
  onRead?: (a: FacultyItem) => void;
}): JSX.Element {
  const [picking, setPicking] = useState(false);
  const fm = featureMeta(a.featureId);
  const tone = toneOf(fm.tone);
  const Ic = Icon[fm.icon];
  // The pill follows the ACTIVITY phase, EXCEPT student-derived states. Priority: Unattempted →
  // ── Status pill (API doc §1): the SERVER field is the source of truth — do NOT re-derive from
  // activity_phase/student_phase (they leak "view_results" to the whole roster). Null → Announcements
  // (which use their own IMPORTANT badge instead). ──
  const pill = a.statusPill;
  const pillLabel = a.statusPillDisplay ?? '';
  const missed = pill === 'missed';
  const rail = railFor(pill);
  const time = timeInfo(a, tone);
  // Announcement (feature 26) timestamp shown next to the faculty name — the notification's start_time.
  const announceTime = ((): string | null => {
    if (a.featureId !== 26) return null;
    const d = parseDT(a.start);
    return d ? `${dayLabel(d)}, ${timeLabel(d)}` : null;
  })();
  const ring = pill === 'not_started' || pill === 'in_progress' ? ST.warning : null;
  const showStatus = pill != null;

  // ── Case Study (34) selection-window TIME countdown (display only). Per API doc §3 the SERVER
  // now drives the pill + button during the selection window; we only format the countdown text. ──
  const csWindow = a.featureId === 34 && !!a.selectionStart && !!a.selectionEnd;
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!csWindow) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [csWindow]);
  const csInfo = ((): TimeInfo | null => {
    if (!csWindow) return null;
    const ss = parseDT(a.selectionStart);
    const se = parseDT(a.selectionEnd);
    const st = parseDT(a.start);
    if (!ss || !se) return null;
    // IOS_012: until the current time crosses the selection END, show the FULL window
    // ("Selection Starts … · Ends …") — matching web + the "Open now" range format, rather
    // than only one side. Before the window OPENS the card reads "Upcoming"; once it's open
    // the selection is live ("Open now", pulsing).
    if (nowMs < se.getTime()) {
      const beforeOpen = nowMs < ss.getTime();
      return {
        text: `Selection Starts ${schedDay(ss)} · ${time24(ss)} · Selection Ends ${schedDay(se)} · ${time24(se)}`,
        label: beforeOpen ? 'Upcoming' : 'Open now',
        fg: beforeOpen ? tone.ink : ST.warning,
        bg: beforeOpen ? tone.soft : ST.warningSoft,
        pulse: !beforeOpen,
      };
    }
    // Selection closed but the case study hasn't started yet → count down to its start.
    if (st && nowMs < st.getTime())
      return {
        text: `Starts ${schedDay(st)} · ${time24(st)}`,
        label: 'Upcoming',
        fg: tone.ink,
        bg: tone.soft,
        pulse: false,
      };
    return null;
  })();
  const displayTime = csInfo ?? time;

  // IOS-021/IOS-027: a Case Study (34) that's ONGOING with its groups not yet allocated means the
  // faculty is still forming groups → show a "Groups are forming" chip and hide the Start +
  // add-to-planner actions. Guard on the selection window still being open: while students can
  // still pick a case (now < selectionEnd) the picker/Start must stay, not the forming chip.
  const selEndMs = a.selectionEnd ? (parseDT(a.selectionEnd)?.getTime() ?? null) : null;
  const selectionOpen = selEndMs != null && nowMs < selEndMs;
  const groupsForming =
    a.featureId === 34 && a.status === 'ongoing' && !a.allGroupsAllocated && !selectionOpen;
  // No "add to planner" (+) once submitted, for a done/closed activity, or while forming.
  const canPlan =
    !a.submitted && !groupsForming && (a.status === 'ongoing' || a.status === 'upcoming');

  // ── Button (API doc §2). Live (2/10) relabels Start/Resume → "Join" client-side. ──
  const bp = a.buttonPhase;
  const isLive = a.featureId === 2 || a.featureId === 10;
  // A real, tappable navigation button (Start / Resume / View Results). view_test_disabled renders
  // a disabled button; awaiting_results renders as plain text — neither is "actionable".
  // Live Survey (10): once this student has submitted, web shows "View Results" — even while the
  // session is still open — whatever button_phase says. Opens the survey results screen.
  const surveyResults = a.featureId === 10 && (bp === 'view_results' || a.submitted);
  const actionable =
    surveyResults || bp === 'start_test' || bp === 'resume_test' || bp === 'view_results';
  // Feedback with results out → the score figure replaces the View Results button.
  const feedbackScore = isFeedbackResultsOut(a);
  const displayAction = surveyResults
    ? 'View Results'
    : isLive && (bp === 'start_test' || bp === 'resume_test')
      ? 'Join'
      : a.action;
  const actionColor = inkOn(PRIMARY);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: T.surface,
          borderColor: T.line,
          // Left rail off the status pill (API doc §6); missed → muted + dashed (disabled look).
          borderLeftColor: rail ? rail.color : tone.solid,
          borderStyle: rail?.dashed ? 'dashed' : 'solid',
        },
      ]}
    >
      {/* head */}
      <View style={styles.cardHead}>
        <View style={styles.iconWrap}>
          <View
            style={[
              styles.typeBadge,
              { backgroundColor: missed ? T.surfaceAlt : tone.soft },
              ring ? { borderWidth: 1.5, borderColor: ring } : null,
            ]}
          >
            <Ic size={17} color={missed ? T.mutedSoft : tone.solid} />
          </View>
          {ring ? (
            <PulseDot size={10} color={ring} style={[styles.ringDot, { borderColor: T.surface }]} />
          ) : null}
        </View>
        <View style={styles.headText}>
          <View style={styles.typeRow}>
            <Text style={[styles.typeText, { color: missed ? T.muted : tone.ink }]}>{a.type}</Text>
            {/* Only show the separator + subject when there IS a subject — announcements often have
                none, which otherwise left a dangling "·" after the type. */}
            {a.course ? (
              <Text style={styles.courseText} numberOfLines={1}>
                · {a.course}
              </Text>
            ) : null}
            {/* Announcement IMPORTANT badge sits INLINE on the eyebrow line (right-aligned) so the
                title below can use the full card width instead of being blocked by a right column. */}
            {a.featureId === 26 && isImportant(a.priority) ? (
              <View style={[styles.importantBadge, { marginLeft: 'auto' }]}>
                <View style={styles.importantDot} />
                <Text style={styles.importantText}>IMPORTANT</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.title, missed ? { color: T.muted } : null]}>{a.title}</Text>
          {/* Announcement body under the title, when the backend sends one. */}
          {a.featureId === 26 && a.description ? (
            <Text style={styles.announceBody} numberOfLines={3}>
              {a.description}
            </Text>
          ) : null}
          {/* Attachment chips — tap to open/download the file in the device handler. */}
          {a.featureId === 26 && a.attachments.length ? (
            <View style={styles.attachRow}>
              {a.attachments.map((att, i) => (
                <Touchable
                  key={i}
                  accessibilityLabel={`Open ${att.name}`}
                  onPress={() => {
                    if (ensureOnline()) void Linking.openURL(att.url).catch(() => {});
                  }}
                  style={styles.attachChip}
                >
                  <Icon.docs size={11} color={ORANGE.ink} />
                  <Text style={styles.attachChipText} numberOfLines={1}>
                    {att.name}
                  </Text>
                </Touchable>
              ))}
            </View>
          ) : null}
        </View>
        {/* Announcements show IMPORTANT inline on the eyebrow line (above) so the title spans full
            width; the top-right slot is only the server status pill for non-announcement activities. */}
        {a.featureId !== 26 && showStatus && pill ? (
          // Top-right pill — driven entirely by the server's student_status_pill (API doc §1).
          <StatusPill pill={pill} label={pillLabel} />
        ) : null}
      </View>

      {/* time pill */}
      {displayTime ? (
        <View style={[styles.timePill, { backgroundColor: displayTime.bg }]}>
          {displayTime.pulse ? (
            <PulseDot size={9} color={displayTime.fg} />
          ) : (
            <Icon.clock size={15} color={displayTime.fg} />
          )}
          <View style={styles.flex1}>
            {displayTime.label ? (
              <Text style={[styles.timeLabel, { color: displayTime.fg }]}>{displayTime.label}</Text>
            ) : null}
            <Text style={[styles.timeText, { color: displayTime.fg }]}>{displayTime.text}</Text>
          </View>
        </View>
      ) : null}

      {/* IOS-021/IOS-027: "Groups are forming" status shown directly on the card (no Review tap). */}
      {groupsForming ? (
        <View style={styles.formingChip}>
          <Text style={styles.formingChipText}>Groups are forming</Text>
        </View>
      ) : null}

      {/* meta + actions */}
      <View style={styles.metaRow}>
        <View style={styles.metaLeft}>
          {/* Only the faculty name in the meta row — duration ("30 min") and question count
              ("3 Qs") are intentionally not shown on the wall (matches web). */}
          <View style={styles.fromWrap}>
            <Icon.user size={11} color={T.mutedSoft} />
            <Text style={styles.fromText} numberOfLines={1}>
              {a.from}
              {announceTime ? ` · ${announceTime}` : ''}
            </Text>
          </View>
        </View>
        <View style={styles.actions}>
          {groupsForming ? null : canPlan ? (
            added ? (
              <View style={styles.addedPill}>
                <Icon.check size={15} color={ST.success} />
              </View>
            ) : (
              <Touchable onPress={() => setPicking((p) => !p)} style={styles.addBtn}>
                <Icon.plus size={15} color={T.muted} />
              </Touchable>
            )
          ) : null}
          {groupsForming ? null : a.featureId === 26 ? (
            // Announcements: "Read" opens the full-view popup (title + description) and marks it
            // seen. After reading it's a muted "Read ✓" that still re-opens the popup.
            a.isRead ? (
              <Touchable
                onPress={() => onRead?.(a)}
                style={[styles.actionBtn, { backgroundColor: T.surfaceAlt }]}
              >
                <Icon.check size={13} color={ST.success} />
                <Text style={[styles.actionText, { color: T.muted }]}>Read</Text>
              </Touchable>
            ) : (
              <Touchable
                onPress={() => onRead?.(a)}
                style={[styles.actionBtn, { backgroundColor: PRIMARY }]}
              >
                <Text style={[styles.actionText, { color: inkOn(PRIMARY) }]}>Read</Text>
              </Touchable>
            )
          ) : feedbackScore ? (
            // Unit / Subject / General Feedback with results out: the score, like the web card.
            // No button — a feedback has no results screen. Nothing shown if no score came back.
            a.scorePercentage != null ? (
              <View style={styles.scoreBlock}>
                <Text style={styles.scoreValue}>{Math.round(a.scorePercentage)}%</Text>
                <Text style={styles.scoreLabel}>Score</Text>
              </View>
            ) : null
          ) : actionable ? (
            // Real CTA (Start / Resume / View Results; Live → "Join") — the only tappable button.
            <Touchable
              onPress={() => onAction(a)}
              style={[styles.actionBtn, { backgroundColor: PRIMARY }]}
            >
              <Text style={[styles.actionText, { color: actionColor }]}>{displayAction}</Text>
            </Touchable>
          ) : bp === 'view_test_disabled' ? (
            // Completed + never attempted → a DISABLED "View Test" button (renders, no-op on tap).
            <View style={[styles.actionBtn, { backgroundColor: T.surfaceAlt }]}>
              <Text style={[styles.actionText, { color: T.mutedSoft }]}>{a.action}</Text>
            </View>
          ) : bp === 'awaiting_results' ? (
            // awaiting_results → plain TEXT in the button slot, not a button.
            <Text style={[styles.actionText, { color: T.muted }]}>{a.action}</Text>
          ) : null}
        </View>
      </View>

      {picking && !added ? (
        <DeadlineChooser
          // A target deadline can't be later than the activity's own close time.
          maxEnd={a.end}
          onPick={(d) => {
            onAdd(a, d);
            setPicking(false);
          }}
          onCancel={() => setPicking(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  /* header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingRight: 16,
    paddingBottom: 12,
    paddingLeft: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, minWidth: 0 },
  hTitle: {
    fontFamily: FONTS.serif,
    fontSize: 23,
    letterSpacing: -0.4,
    lineHeight: 25,
    color: T.ink,
  },
  hSub: { fontSize: 11.5, color: T.muted, marginTop: 2, lineHeight: 16 },

  /* dropdown */
  ddWrap: { position: 'relative' },
  ddTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    maxWidth: 200,
  },
  ddTriggerActive: { borderColor: PRIMARY, backgroundColor: '#7E4A8E0E' },
  ddLabel: { flexShrink: 1, fontSize: 12.5, fontFamily: FONTS.sansMedium, color: T.ink },
  ddLabelActive: { color: PRIMARY },
  ddMenu: {
    position: 'absolute',
    width: MENU_WIDTH,
    maxHeight: 280,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 11,
    padding: 6,
    // soft elevation matching the prototype's drop shadow
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
  },
  // Bound the ScrollView itself (not just the parent View) so the list actually
  // scrolls when there are more types than fit — 280 (menu) minus 6+6 padding.
  ddScroll: { maxHeight: 268 },
  ddItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 7,
  },
  ddItemActive: { backgroundColor: T.surfaceAlt },
  ddItemText: { flex: 1, fontSize: 13, color: T.ink, fontFamily: FONTS.sans },

  /* deadline chooser */
  dc: {
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: T.surfaceAlt,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#7E4A8E55',
    gap: 8,
  },
  dcLabel: {
    fontSize: 11,
    fontFamily: FONTS.monoMedium,
    color: T.muted,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  dcRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  // Says WHY later dates aren't on offer — a calendar that silently greys out half its days
  // reads as broken.
  dcHint: { fontSize: 11, fontFamily: FONTS.sans, color: T.mutedSoft, marginTop: 6 },
  dcQuick: {
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  dcQuickText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  dcDate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  dcDateText: { fontSize: 12, fontFamily: FONTS.mono, color: T.ink },
  dcAdd: {
    backgroundColor: PRIMARY,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dcAddText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: inkOn(PRIMARY) },
  dcCancel: { marginLeft: 'auto' },
  dcCancelText: { fontSize: 12, color: T.muted },
  dcDone: {
    alignSelf: 'flex-start',
    backgroundColor: PRIMARY,
    height: 32,
    paddingHorizontal: 16,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dcDoneText: { fontSize: 13, fontFamily: FONTS.sansSemibold, color: inkOn(PRIMARY) },

  /* status pill */
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
    paddingHorizontal: 9,
    borderRadius: 999,
    flexShrink: 0,
  },
  pillText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },

  /* announcement (feature 26) */
  importantBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
    backgroundColor: ORANGE.soft,
    flexShrink: 0,
  },
  importantDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ORANGE.ink },
  importantText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: ORANGE.ink,
  },
  announceBody: {
    fontSize: 12,
    fontFamily: FONTS.sans,
    color: T.muted,
    marginTop: 4,
    lineHeight: lh(12, 1.4),
  },
  attachRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  attachChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 7,
    backgroundColor: ORANGE.soft,
  },
  attachChipText: { flexShrink: 1, fontSize: 11, fontFamily: FONTS.monoMedium, color: ORANGE.ink },

  /* card */
  card: {
    borderWidth: 1,
    borderLeftWidth: 3,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 13,
    gap: 10,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  iconWrap: { position: 'relative', flexShrink: 0 },
  typeBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringDot: { position: 'absolute', top: -3, right: -3, borderWidth: 2 },
  headText: { flex: 1, minWidth: 0 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  typeText: {
    fontSize: 9.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  courseText: { flexShrink: 1, fontSize: 10.5, fontFamily: FONTS.sans, color: T.mutedSoft },
  title: {
    fontSize: 13.5,
    fontFamily: FONTS.sansSemibold,
    color: T.ink,
    lineHeight: lh(13.5, 1.35),
    letterSpacing: -0.1,
  },

  /* time pill */
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  flex1: { flex: 1, minWidth: 0 },
  timeLabel: {
    fontSize: 8.5,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    opacity: 0.85,
  },
  timeText: { fontSize: 12, fontFamily: FONTS.monoBold, lineHeight: lh(12, 1.2), marginTop: 1 },

  /* IOS-021/IOS-027: "Groups are forming" status chip */
  formingChip: {
    alignSelf: 'flex-start',
    borderRadius: 7,
    paddingVertical: 4,
    paddingHorizontal: 9,
    backgroundColor: T.surfaceAlt,
  },
  formingChipText: { fontSize: 10.5, fontFamily: FONTS.monoBold, color: T.muted },

  /* meta + actions */
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  metaLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    minWidth: 0,
  },
  fromWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1, minWidth: 0 },
  fromText: { fontSize: 10.5, fontFamily: FONTS.sans, color: T.mutedSoft, flexShrink: 1 },
  actions: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 7 },
  addedPill: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: ST.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: 15,
    borderRadius: 9,
  },
  actionText: { fontSize: 13, fontFamily: FONTS.sansSemibold },
  // Feedback "40% SCORE" figure (web card parity) — sits in the button slot.
  scoreBlock: { alignItems: 'flex-end' },
  scoreValue: {
    fontSize: 22,
    fontFamily: FONTS.monoBold,
    color: ST.success,
    lineHeight: lh(22, 1.1),
  },
  scoreLabel: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    color: T.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 2,
  },
});
