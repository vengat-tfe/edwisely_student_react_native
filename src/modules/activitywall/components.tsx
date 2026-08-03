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

import { Icon, type IconName } from './Icons';
import type { FacultyItem } from './types';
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
}: {
  onPick: (label: string) => void;
  onCancel: () => void;
}): JSX.Element {
  const [date, setDate] = useState<Date | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  // The native inline iOS calendar doesn't shrink to its parent's width on its own — it renders
  // at its own intrinsic size, which overflows a narrower card (e.g. an Insights & actions item).
  // Measure the card and force the picker to that exact width.
  const [cardWidth, setCardWidth] = useState<number | null>(null);
  const today = new Date();

  // ⚠️ Native date picker — cross-platform: Android shows a dialog (dismisses
  // itself), iOS shows an inline calendar we keep until the user taps Done.
  const onChange = (e: DateTimePickerEvent, selected?: Date): void => {
    if (Platform.OS !== 'ios') setShowPicker(false);
    if (e.type === 'set' && selected) setDate(selected);
  };

  const Quick = ({ label }: { label: string }): JSX.Element => (
    <Touchable onPress={() => onPick(label)} style={styles.dcQuick}>
      <Text style={styles.dcQuickText}>{label}</Text>
    </Touchable>
  );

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
      {showPicker ? (
        <DateTimePicker
          value={date ?? today}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          minimumDate={today}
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
 * A DeadlineChooser label ("Today" / "Tomorrow" / "This weekend") or an explicit "dd/mm/yyyy"
 * date → the planner's { dueDatetime (IST, no Z), bucketHint }. Shared by the Activity Wall and
 * the dashboard faculty feed so "add to plan" behaves identically in both.
 */
export const planDeadline = (
  label: string,
): { dueISO: string | null; bucketHint: 'today' | 'tomorrow' | 'this_week' | 'later' } => {
  const now = new Date();
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const iso = (d: Date): string =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(
      2,
      '0',
    )}T23:59`;
  const dow = today0.getDay();
  const daysToSun = dow === 0 ? 0 : 7 - dow;
  if (label === 'Today') return { dueISO: iso(today0), bucketHint: 'today' };
  if (label === 'Tomorrow') {
    const d = new Date(today0);
    d.setDate(d.getDate() + 1);
    return { dueISO: iso(d), bucketHint: 'tomorrow' };
  }
  if (label === 'This weekend') {
    const d = new Date(today0);
    d.setDate(d.getDate() + daysToSun);
    return { dueISO: iso(d), bucketHint: 'this_week' };
  }
  const [dd, mm, yyyy] = label.split('/').map(Number);
  if (dd && mm && yyyy) {
    const d = new Date(yyyy, mm - 1, dd);
    const diff = Math.round((d.getTime() - today0.getTime()) / 86400000);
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

interface PhaseStyle {
  fg: string;
  bg: string;
  pulse?: boolean;
}
// phase → pill colour. The pill TEXT is the API's `phase_label`.
const PHASE: Record<string, PhaseStyle> = {
  ongoing: { fg: ST.warning, bg: ST.warningSoft, pulse: true },
  upcoming: { fg: TEAL.ink, bg: TEAL.soft },
  awaiting_results: { fg: T.muted, bg: T.surfaceAlt },
  completed: { fg: T.muted, bg: T.surfaceAlt },
  // Window passed and the student never attempted — an amber "UNATTEMPTED" pill (matching
  // web), shown instead of the misleading "Completed" activity-lifecycle label.
  not_attempted: { fg: ST.warning, bg: ST.warningSoft },
  // Results are out and graded (backend `graded: true`) — a green "GRADED" pill, matching web.
  graded: { fg: ST.success, bg: ST.successSoft },
  // Student has submitted but results aren't out yet — a neutral grey "SUBMITTED" pill, shown
  // even while the activity is still open (matches web).
  submitted: { fg: T.muted, bg: T.surfaceAlt },
};

function StatusPill({ phase, label }: { phase: string; label: string }): JSX.Element {
  const s = PHASE[phase] ?? { fg: T.muted, bg: T.surfaceAlt };
  return (
    <View style={[styles.pill, { backgroundColor: s.bg }]}>
      {s.pulse ? (
        <PulseDot size={6} color={s.fg} />
      ) : (
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: s.fg }} />
      )}
      <Text style={[styles.pillText, { color: s.fg }]}>{label}</Text>
    </View>
  );
}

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
  if (a.status === 'ongoing') {
    return {
      text: end ? `Open · closes ${dayLabel(end)} · ${timeLabel(end)}` : 'Open now',
      fg: ST.warning,
      bg: ST.warningSoft,
      pulse: true,
      label: 'Open now',
    };
  }
  if (a.status === 'upcoming' && start) {
    const sameDay = !!end && startOfDay(start) === startOfDay(end);
    return {
      // Same day → the day once + a time range ("Today · 22:00–22:30"). Spanning days → each end
      // labelled ("Fri 09:00 → Sat 00:30"). No end → just the start ("Starts Today · 22:00").
      text: !end
        ? `Starts ${schedDay(start)} · ${time24(start)}`
        : sameDay
          ? `${schedDay(start)} · ${time24(start)}–${time24(end)}`
          : `${schedDay(start)} ${time24(start)} → ${schedDay(end)} ${time24(end)}`,
      fg: tone.ink,
      bg: tone.soft,
      label: 'Scheduled',
    };
  }
  if (end && (a.status === 'awaiting_results' || a.status === 'completed')) {
    // No eyebrow label — a single line like web (the "ENDED" header read as "two ended").
    // Relative day words ("Today"/"Yesterday") read lower-case in the "closes/ended" clause.
    const rel = (dt: Date): string => {
      const l = dayLabel(dt);
      return l === 'Today' || l === 'Yesterday' || l === 'Tomorrow' ? l.toLowerCase() : l;
    };
    // Case Studies show the full window ("Starts … · closes …") with NO score, matching web. The
    // mobile card is narrower than the web, so the verbose "…at…today at…" wrapped to two lines —
    // drop the "at" and the repeated day (shown once) to keep it on ONE line. Spanning days still
    // label the close day.
    if (a.featureId === 34 && start) {
      const sameDay = startOfDay(start) === startOfDay(end);
      return {
        text: sameDay
          ? `Starts ${dayLabel(start)} ${time24(start)} · closes ${time24(end)}`
          : `Starts ${dayLabel(start)} ${time24(start)} · closes ${rel(end)} ${time24(end)}`,
        fg: T.muted,
        bg: T.surfaceAlt,
        label: '',
      };
    }
    // Other assessments — WHEN it closed, plus the score once graded AND results are released.
    const pct = a.graded && a.resultsReleased ? a.scorePercentage : null;
    const scored = pct != null ? ` · scored ${Math.round(pct)}%` : '';
    return {
      text: `Ended ${rel(end)} at ${time24(end)}${scored}`,
      fg: T.muted,
      bg: T.surfaceAlt,
      label: '',
    };
  }
  return null;
}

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
  // Graded → Submitted → activity phase. Details:
  //  • "Graded" needs results ACTUALLY released — a backend `graded:true` while results are still
  //    unreleased (results_released:0) isn't visible to the student, so it's NOT "Graded" yet.
  //  • "Submitted" is a WHILE-OPEN reassurance ("your work is in"), so it shows only while the
  //    activity is 'ongoing'. Once the window ends the pill falls through to the activity phase
  //    ("Awaiting Results" / "Completed") until results release flips it to "Graded".
  // Projects (27) run through this SAME path — backend status pill + backend button only.
  const gradedState = a.graded && a.resultsReleased;
  const submittedState = a.submitted && !gradedState && a.status === 'ongoing';
  // Window closed (completed OR awaiting_results) and the student never attempted → "Unattempted",
  // and NO action button. This wins over the activity's own "Completed"/"Graded" state and over a
  // stray backend `view_results` button (an unattempted student has no result to view). A student
  // who DID attempt/submit, or one the activity was reopened for, is excluded (they keep their
  // real state + button).
  const notAttempted =
    !a.attempted &&
    !a.submitted &&
    !a.reopened &&
    (a.buttonPhase == null || a.buttonPhase === 'view_results') &&
    (a.status === 'completed' || a.status === 'awaiting_results');
  // No "add to planner" (+) once the student has submitted — planning a done activity is
  // pointless. Uses the raw `submitted` flag so the + drops even if a CTA (e.g. View
  // Results) is present.
  const canPlan = !a.submitted && (a.status === 'ongoing' || a.status === 'upcoming');
  const time = timeInfo(a, tone);
  const ring = a.status === 'ongoing' ? ST.warning : null;
  // Ongoing activities normally show no status pill (their state lives in the time pill), but a
  // submitted one shows the "SUBMITTED" pill even while still open — matches web.
  const showStatus = a.status !== 'ongoing' || submittedState;

  // ── Case Study selection-window override ──
  // For a case study with a non-null selection window, the card text / button / status
  // follow the SELECTION timing (not the backend phase). Ticks every second so it flips
  // live at the window boundaries.
  const csWindow = a.featureId === 34 && !!a.selectionStart && !!a.selectionEnd;
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!csWindow) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [csWindow]);
  const csSel = ((): {
    open: boolean;
    timeText: string;
    statusPhase: string;
    statusLabel: string;
    show: boolean;
  } | null => {
    if (!csWindow) return null;
    const ss = parseDT(a.selectionStart);
    const se = parseDT(a.selectionEnd);
    const st = parseDT(a.start);
    if (!ss || !se) return null;
    // Before the window opens → Upcoming, "Selection opens …".
    if (nowMs < ss.getTime()) {
      return {
        open: false,
        timeText: `Selection opens ${schedDay(ss)} · ${time24(ss)}`,
        statusPhase: 'upcoming',
        statusLabel: 'Upcoming',
        show: true,
      };
    }
    // Window open → actionable picker, "Selection ends …" (no status pill).
    if (nowMs < se.getTime()) {
      return {
        open: true,
        timeText: `Selection ends ${schedDay(se)} · ${time24(se)}`,
        statusPhase: 'ongoing',
        statusLabel: '',
        show: false,
      };
    }
    // Window closed but the case study hasn't STARTED yet → still Upcoming, show the start time.
    // (The backend can report "completed" here — it isn't, it just hasn't begun.)
    if (st && nowMs < st.getTime()) {
      return {
        open: false,
        timeText: `Starts ${schedDay(st)} · ${time24(st)}`,
        statusPhase: 'upcoming',
        statusLabel: 'Upcoming',
        show: true,
      };
    }
    // Started → the backend phase drives the card.
    return null;
  })();
  const displayTime = csSel
    ? { text: csSel.timeText, label: 'Scheduled', fg: tone.ink, bg: tone.soft, pulse: false }
    : time;
  const displayShowStatus = csSel ? csSel.show : showStatus;

  // In the open selection window the button is "Open" (actionable → navigate to the picker);
  // otherwise the button carries the backend CTA (Start Test / Resume Test / View Results).
  const displayAction = csSel?.open ? 'Open' : a.action;
  // Tappable only when the backend gave a button_phase (Start/Resume/View Results), or the
  // case-study selection window is open. An unattempted student gets no CTA (no "View Results"
  // to view) — the card is just the "Unattempted" pill. `awaiting_results` is ALSO never
  // actionable: results aren't released, so there's nothing to view — the card shows only the
  // "Awaiting Results" status pill (a submitted student's backend button_phase/label here reads
  // as a status like "Awaiting Results", not a real action, so it must not render as a button).
  const actionable = csSel
    ? csSel.open
    : a.buttonPhase != null && !notAttempted && a.status !== 'awaiting_results';
  const actionTone = actionable ? PRIMARY : T.surfaceAlt;
  const actionColor = actionable ? inkOn(PRIMARY) : T.muted;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: T.surface,
          borderColor: a.status === 'ongoing' ? '#C2810C55' : T.line,
          borderLeftColor: tone.solid,
        },
      ]}
    >
      {/* head */}
      <View style={styles.cardHead}>
        <View style={styles.iconWrap}>
          <View
            style={[
              styles.typeBadge,
              { backgroundColor: tone.soft },
              ring ? { borderWidth: 1.5, borderColor: ring } : null,
            ]}
          >
            <Ic size={17} color={tone.solid} />
          </View>
          {ring ? (
            <PulseDot size={10} color={ring} style={[styles.ringDot, { borderColor: T.surface }]} />
          ) : null}
        </View>
        <View style={styles.headText}>
          <View style={styles.typeRow}>
            <Text style={[styles.typeText, { color: tone.ink }]}>{a.type}</Text>
            {/* Only show the separator + subject when there IS a subject — announcements often have
                none, which otherwise left a dangling "·" after the type. */}
            {a.course ? (
              <Text style={styles.courseText} numberOfLines={1}>
                · {a.course}
              </Text>
            ) : null}
          </View>
          <Text style={styles.title}>{a.title}</Text>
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
        {a.featureId === 26 ? (
          // High-priority announcements get the IMPORTANT badge; the "Completed" lifecycle pill is
          // never meaningful for a notification, so it's not shown.
          isImportant(a.priority) ? (
            <View style={styles.importantBadge}>
              <View style={styles.importantDot} />
              <Text style={styles.importantText}>IMPORTANT</Text>
            </View>
          ) : null
        ) : displayShowStatus ? (
          // Every activity phase (Upcoming / Awaiting Results / Completed …) shows as the top-right
          // pill. For a case study in its selection window, the selection-derived status wins over
          // the backend phase (which can wrongly say "completed" before it starts).
          <StatusPill
            phase={
              csSel
                ? csSel.statusPhase
                : notAttempted
                  ? 'not_attempted'
                  : gradedState
                    ? 'graded'
                    : submittedState
                      ? 'submitted'
                      : a.status
            }
            label={
              csSel
                ? csSel.statusLabel
                : notAttempted
                  ? 'Unattempted'
                  : gradedState
                    ? 'Graded'
                    : submittedState
                      ? a.studentPhaseLabel || 'Submitted'
                      : a.phaseLabel
            }
          />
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

      {/* meta + actions */}
      <View style={styles.metaRow}>
        <View style={styles.metaLeft}>
          {/* Only the faculty name in the meta row — duration ("30 min") and question count
              ("3 Qs") are intentionally not shown on the wall (matches web). */}
          <View style={styles.fromWrap}>
            <Icon.user size={11} color={T.mutedSoft} />
            <Text style={styles.fromText} numberOfLines={1}>
              {a.from}
            </Text>
          </View>
        </View>
        <View style={styles.actions}>
          {canPlan ? (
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
          {a.featureId === 26 ? (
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
          ) : actionable ? (
            // Show a button ONLY when there's a real action (Start/Resume/View Results/Open).
            // Non-actionable cards (Upcoming/Awaiting Results/Completed/Submitted) show only the
            // top pill — the button itself never carries the student phase.
            <Touchable
              onPress={() => onAction(csSel?.open ? { ...a, action: 'Open' } : a)}
              style={[styles.actionBtn, { backgroundColor: actionTone }]}
            >
              <Text style={[styles.actionText, { color: actionColor }]}>{displayAction}</Text>
            </Touchable>
          ) : null}
        </View>
      </View>

      {picking && !added ? (
        <DeadlineChooser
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
  courseText: { flexShrink: 1, fontSize: 10.5, color: T.mutedSoft },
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
  timeText: { fontSize: 13.5, fontFamily: FONTS.monoBold, lineHeight: lh(13.5, 1.2), marginTop: 1 },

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
  fromText: { fontSize: 10.5, color: T.mutedSoft, flexShrink: 1 },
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
});
