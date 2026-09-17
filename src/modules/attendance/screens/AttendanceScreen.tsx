// Attendance flow — 1:1 with the prototype's AttendanceScreen, wired to the
// timetable/* attendance endpoints. Semester selector + three tabs (Overview /
// Class log / Requests) + a regularization request modal (native date + file picker).
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';

import { DateTimeModal, Loader, Touchable } from '@core/components';
import { showAlert, showToast } from '@core/utils';

import { AttendanceSkeleton, Bar, EInput, ELabel, PageHeader, Ring } from '../components';
import { fmtDateLabel, fromISO, REG_WINDOW, toISO } from '../data/attendance';
import {
  attendanceKeys,
  useClassesForDate,
  useClassLogsByClass,
  useClassLogsByDay,
  useDashboard,
  useRequestChange,
  useSemesters,
} from '../hooks/useAttendance';
import { Icon } from '../Icons';
import { pickProofDocument, type PickedFile } from '../pickers';
import { FONTS, gradeColor, inkOn, ORANGE, ST, T, TEAL, toneOf } from '../theme';
import type {
  ClassPeriod,
  DashboardVM,
  LogEntry,
  RegRequest,
  ReqStatus,
  SemesterOption,
} from '../types';

type Tab = 'overview' | 'log' | 'requests';
type Scope = 'full' | 'specific';
type ReqType = 'Present' | 'OD' | 'Other';

interface FormState {
  dateISO: string;
  dateLabel: string;
  scope: Scope;
  periods: string[];
  type: ReqType;
  customType: string;
  reason: string;
  doc: PickedFile | null;
}
const EMPTY_FORM: FormState = {
  dateISO: '',
  dateLabel: '',
  scope: 'full',
  periods: [],
  type: 'Present',
  customType: '',
  reason: '',
  doc: null,
};

const REQ_TONE: Record<ReqStatus, { c: string; bg: string; icon: 'check' | 'clock' | 'x' }> = {
  Approved: { c: ST.success, bg: ST.successSoft, icon: 'check' },
  Pending: { c: ST.warning, bg: ST.warningSoft, icon: 'clock' },
  Rejected: { c: ST.danger, bg: ST.dangerSoft, icon: 'x' },
};
const typeLabel = (t: string): string =>
  t === 'OD' ? 'On-Duty' : t === 'Present' ? 'Mark present' : t;

export const AttendanceScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const semestersQ = useSemesters();
  const semesters: SemesterOption[] = semestersQ.data ?? [];
  const [semIdx, setSemIdx] = useState(0);
  const [semOpen, setSemOpen] = useState(false);
  const [course, setCourse] = useState('all');
  const [tab, setTab] = useState<Tab>('overview');
  const [logView, setLogView] = useState<'class' | 'day'>('class');
  const [reqOpen, setReqOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [triedReq, setTriedReq] = useState(false);
  const [showDate, setShowDate] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const sem = semesters[Math.min(semIdx, Math.max(0, semesters.length - 1))];
  const semId = sem?.id ?? 0;

  const dashQ = useDashboard(semId);
  const dash: DashboardVM | undefined = dashQ.data;
  const A = dash?.summary ?? null;
  const byCourse = dash?.byCourse ?? [];
  const modes = dash?.modes ?? [];
  const trend = dash?.weeklyTrend ?? [];
  const modeInsightLine = dash?.modeInsight ?? '';
  const regul = dash?.requests ?? [];
  const current = A ? semId === A.currentSemId : false;
  const ring = A && A.overall >= A.threshold ? ST.success : ST.danger;

  // class logs — two paginated sources; only the active tab/view is enabled
  const byClassQ = useClassLogsByClass(tab === 'log' && logView === 'class');
  const byDayQ = useClassLogsByDay(tab === 'log' && logView === 'day');
  const activeQ = logView === 'class' ? byClassQ : byDayQ;
  const allLogs: LogEntry[] = useMemo(
    () => (activeQ.data?.pages ?? []).flatMap((p) => p.items),
    [activeQ.data],
  );
  // course filter is built from the subject_names already loaded
  const courses = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    allLogs.forEach((l) => {
      if (l.course && !seen.has(l.course)) {
        seen.add(l.course);
        out.push(l.course);
      }
    });
    return out;
  }, [allLogs]);
  const log = course === 'all' ? allLogs : allLogs.filter((l) => l.course === course);

  const byDay = useMemo(() => {
    const order: string[] = [];
    const map: Record<string, LogEntry[]> = {};
    log.forEach((l) => {
      if (!map[l.date]) {
        map[l.date] = [];
        order.push(l.date);
      }
      map[l.date]!.push(l);
    });
    return order.map((date) => {
      const rows = map[date]!;
      const present = rows.filter((r) => r.status === 'present').length;
      return { date, rows, present, absent: rows.length - present, total: rows.length };
    });
  }, [log]);

  // request form periods come from getStudentClassesForDate(date)
  const periodsQ = useClassesForDate(form.dateISO, reqOpen && form.scope === 'specific');
  const dayPeriods: ClassPeriod[] = periodsQ.data ?? [];
  const togglePeriod = (id: string): void =>
    setForm((f) => ({
      ...f,
      periods: f.periods.includes(id) ? f.periods.filter((x) => x !== id) : [...f.periods, id],
    }));

  const requestChange = useRequestChange();

  const reqErr = {
    date: form.dateISO ? null : 'Pick the date',
    periods:
      form.scope === 'specific' && form.periods.length === 0 ? 'Select at least one period' : null,
    customType:
      form.type === 'Other' && !form.customType.trim() ? 'Describe the request type' : null,
    reason: form.reason.trim() ? null : 'Add a brief reason',
  };
  const reqInvalid = Object.values(reqErr).some(Boolean);

  const submitReq = (): void => {
    if (reqInvalid) {
      setTriedReq(true);
      return;
    }
    setSubmitError(null);
    requestChange.mutate(
      {
        dateISO: form.dateISO,
        appliesTo: form.scope === 'full' ? 'full_day' : 'specific_periods',
        facultyClassHourIds: form.periods.map(Number),
        requestType:
          form.type === 'Present' ? 'mark_present' : form.type === 'OD' ? 'on_duty' : 'other',
        comments: form.reason.trim(),
        requestTypeDescription: form.type === 'Other' ? form.customType.trim() : undefined,
        attachment: form.doc,
      },
      {
        onSuccess: () => {
          // Optimistically prepend the new request to the cached dashboard (Pending)
          // so it shows instantly — no semesters→dashboard refetch chain. A later
          // visit refetches (staleTime) and reconciles with the server.
          const newReq: RegRequest = {
            id: `local-${Date.now()}`,
            date: form.dateISO,
            periods:
              form.scope === 'specific'
                ? form.periods
                    .map((id) => dayPeriods.find((p) => String(p.id) === id)?.label)
                    .filter((l): l is string => !!l)
                : [],
            type:
              form.type === 'Present'
                ? 'Present'
                : form.type === 'OD'
                  ? 'OD'
                  : form.customType.trim(),
            reason: form.reason.trim(),
            doc: form.doc?.name ?? null,
            docUrl: null,
            status: 'Pending',
            submitted: 'just now',
            note: null,
          };
          queryClient.setQueryData<DashboardVM>(
            attendanceKeys.dashboard(semId),
            (old: DashboardVM | undefined) =>
              old
                ? {
                    ...old,
                    requests: [newReq, ...old.requests],
                    requestsCount: old.requestsCount + 1,
                  }
                : old,
          );
          setForm(EMPTY_FORM);
          setTriedReq(false);
          setSubmitError(null);
          setReqOpen(false);
          showToast('Regularization request submitted');
        },
        // Show the server's reason inline in the sheet — a global popup would render
        // behind the native Modal (JS overlay) and never be seen.
        onError: (err) => {
          const details = (err as { details?: unknown })?.details;
          setSubmitError(
            typeof details === 'string' && details
              ? details
              : 'Couldn’t submit the request — please try again.',
          );
        },
      },
    );
  };

  const openDoc = (url: string): void =>
    navigation.navigate('WebView', { url, title: 'Attachment' });

  // No semesters for this student → nothing to show; alert (with the raw server
  // message, which the API error carries in `details`) and pop the page on OK.
  useEffect(() => {
    const noneFound = semestersQ.isError || (semestersQ.isSuccess && semesters.length === 0);
    if (!noneFound) return;
    const details = (semestersQ.error as { details?: unknown } | null)?.details;
    const msg =
      typeof details === 'string' && details ? details : 'No semesters found for this student';
    showAlert(msg, () => navigation.goBack());
  }, [semestersQ.isError, semestersQ.isSuccess, semestersQ.error, semesters.length, navigation]);

  const today = new Date();
  const minDate = new Date();
  minDate.setDate(today.getDate() - REG_WINDOW);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    if (tab !== 'log') return;
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 240) {
      if (activeQ.hasNextPage && !activeQ.isFetchingNextPage) void activeQ.fetchNextPage();
    }
  };

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: insets.top }}>
        <PageHeader
          title="Attendance"
          subtitle="Your overall standing, by course and mode, plus a per-class log"
          onBack={() => navigation.goBack()}
        />
      </View>

      {/* semester selector */}
      <View style={styles.semRow}>
        <Touchable
          accessibilityLabel="Select semester"
          onPress={() => setSemOpen((o) => !o)}
          style={styles.semChip}
        >
          <Text style={styles.semChipText}>{sem?.label ?? 'Semester'}</Text>
          {current ? <Text style={styles.semNow}>now</Text> : null}
          <Icon.chevronDown size={13} color={T.mutedSoft} />
        </Touchable>
        {semOpen ? (
          <>
            <Touchable
              accessibilityLabel="Close"
              onPress={() => setSemOpen(false)}
              style={styles.semScrim}
            >
              <View />
            </Touchable>
            <View style={styles.semMenu}>
              {semesters.map((s, i) => {
                const on = semIdx === i;
                return (
                  <Touchable
                    key={s.id}
                    accessibilityLabel={s.label}
                    onPress={() => {
                      setSemIdx(i);
                      setCourse('all');
                      setTab('overview');
                      setSemOpen(false);
                    }}
                    style={[
                      styles.semItem,
                      { backgroundColor: on ? T.surfaceAlt : T.surface },
                      i < semesters.length - 1 ? styles.semItemDivider : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.semItemText,
                        { fontFamily: on ? FONTS.sansBold : FONTS.sansMedium },
                      ]}
                    >
                      {s.label}
                    </Text>
                    {A && s.id === A.currentSemId ? (
                      <View style={styles.nowPill}>
                        <Text style={styles.nowPillText}>now</Text>
                      </View>
                    ) : null}
                    {on ? <Icon.check size={14} color={ORANGE.solid} /> : null}
                  </Touchable>
                );
              })}
            </View>
          </>
        ) : null}
      </View>

      {/* tabs */}
      <View style={styles.tabBarWrap}>
        <View style={styles.tabBar}>
          {(['overview', 'log', 'requests'] as const).map((k) => {
            const on = tab === k;
            const label = k === 'overview' ? 'Overview' : k === 'log' ? 'Class log' : 'Requests';
            return (
              <Touchable
                key={k}
                accessibilityLabel={label}
                onPress={() => setTab(k)}
                style={[styles.tab, on ? styles.tabOn : null]}
              >
                <Text style={[styles.tabText, { color: on ? T.ink : T.muted }]}>{label}</Text>
              </Touchable>
            );
          })}
        </View>
      </View>

      <ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 16 }}
      >
        {tab === 'overview' ? (
          !A ? (
            <AttendanceSkeleton />
          ) : (
            <>
              {/* overall ring */}
              <View style={styles.card}>
                <View style={styles.overallRow}>
                  <Ring value={A.overall} size={76} stroke={8} color={ring}>
                    <Text style={styles.overallPct} numberOfLines={1}>
                      {A.overall}%
                    </Text>
                  </Ring>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.overallTitle}>Overall attendance</Text>
                    <Text style={styles.overallSub}>
                      {A.present} of {A.total} classes attended
                    </Text>
                    <View style={styles.pillRow}>
                      {A.trend ? (
                        <View
                          style={[
                            styles.statPill,
                            {
                              backgroundColor:
                                A.trendDir === 'down' ? ST.dangerSoft : ST.successSoft,
                            },
                          ]}
                        >
                          {A.trendDir === 'down' ? (
                            <Icon.arrowDown size={10} color={ST.danger} />
                          ) : (
                            <Icon.arrowUp size={10} color={ST.success} />
                          )}
                          <Text
                            style={[
                              styles.statPillText,
                              { color: A.trendDir === 'down' ? ST.danger : ST.success },
                            ]}
                          >
                            {A.trend} this month
                          </Text>
                        </View>
                      ) : null}
                      <View style={[styles.statPill, { backgroundColor: T.surfaceAlt }]}>
                        <Text style={[styles.statPillText, { color: T.muted }]}>
                          min {A.threshold}%
                        </Text>
                      </View>
                      {A.canMiss > 0 ? (
                        <View style={[styles.statPill, { backgroundColor: T.surfaceAlt }]}>
                          <Text style={[styles.statPillText, { color: T.muted }]}>
                            can miss {A.canMiss}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
                {current && A.nearest ? (
                  <View style={[styles.noteBox, { backgroundColor: ST.warningSoft }]}>
                    <Icon.flag size={14} color={ST.warning} />
                    <Text style={styles.noteText}>
                      <Text style={{ fontFamily: FONTS.sansBold }}>{A.nearest.subject}</Text> is at{' '}
                      {A.nearest.pct}% — closest to the {A.threshold}% line.
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* weekly trend */}
              <View style={styles.card}>
                <Text style={styles.cardEyebrow}>WEEKLY TREND · LAST 6</Text>
                <View style={styles.trendRow}>
                  {trend.map((v, i) => (
                    <View key={i} style={styles.trendCol}>
                      <Text style={styles.trendVal}>{v}</Text>
                      <View
                        style={{
                          width: '100%',
                          height: v * 0.7,
                          backgroundColor: v >= A.threshold ? ORANGE.solid : ST.danger,
                          borderTopLeftRadius: 5,
                          borderTopRightRadius: 5,
                          opacity: 0.45 + 0.55 * (i / 5),
                        }}
                      />
                      <Text style={styles.trendLabel}>W{i + 1}</Text>
                    </View>
                  ))}
                </View>
              </View>

              {/* by course */}
              <View>
                <Text style={styles.sectionEyebrow}>BY COURSE</Text>
                <View style={{ gap: 11 }}>
                  {byCourse.map((c) => (
                    <View
                      key={c.id}
                      style={[
                        styles.courseCard,
                        { borderColor: c.low ? `${ST.danger}44` : T.line },
                      ]}
                    >
                      <View style={styles.courseTop}>
                        <View style={{ minWidth: 0, flex: 1 }}>
                          <Text style={styles.courseName}>{c.name}</Text>
                          <Text style={styles.courseSub}>
                            {c.present}/{c.total} attended
                          </Text>
                        </View>
                        <Text style={[styles.coursePct, { color: gradeColor(c.pct) }]}>
                          {c.pct}%
                        </Text>
                      </View>
                      <Bar value={c.pct} color={gradeColor(c.pct)} height={6} />
                    </View>
                  ))}
                </View>
              </View>

              {/* by mode */}
              <View>
                <Text style={styles.sectionEyebrow}>BY MODE OF TEACHING</Text>
                {modeInsightLine ? <Text style={styles.modeInsight}>{modeInsightLine}</Text> : null}
                <View style={styles.modeGrid}>
                  {modes.map((m) => {
                    const MI = Icon[m.icon];
                    const tone = toneOf(m.tone);
                    return (
                      <View key={m.mode} style={styles.modeCard}>
                        <View style={[styles.modeIcon, { backgroundColor: tone.soft }]}>
                          <MI size={16} color={tone.solid} />
                        </View>
                        <View>
                          <Text style={styles.modeCount}>{m.count}</Text>
                          <Text style={styles.modeLabel}>
                            {m.mode} · {m.pct}%
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            </>
          )
        ) : null}

        {tab === 'log' ? (
          <>
            <View style={styles.tabBar}>
              {(['class', 'day'] as const).map((k) => {
                const on = logView === k;
                return (
                  <Touchable
                    key={k}
                    accessibilityLabel={k === 'class' ? 'By class' : 'By day'}
                    onPress={() => setLogView(k)}
                    style={[styles.tab, on ? styles.tabOn : null]}
                  >
                    <Text style={[styles.tabText, { color: on ? T.ink : T.muted }]}>
                      {k === 'class' ? 'By class' : 'By day'}
                    </Text>
                  </Touchable>
                );
              })}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.courseFilterRow}
            >
              {[{ code: 'all', name: 'All' }, ...courses.map((c) => ({ code: c, name: c }))].map(
                (c) => {
                  const on = course === c.code;
                  return (
                    <Touchable
                      key={c.code}
                      accessibilityLabel={c.name}
                      onPress={() => setCourse(c.code)}
                      style={[
                        styles.filterChip,
                        {
                          borderColor: on ? ORANGE.solid : T.line,
                          backgroundColor: on ? ORANGE.solid : T.surface,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.filterChipText, { color: on ? inkOn(ORANGE.solid) : T.ink }]}
                      >
                        {c.code === 'all' ? 'All' : c.name}
                      </Text>
                    </Touchable>
                  );
                },
              )}
            </ScrollView>

            {activeQ.isLoading && log.length === 0 ? (
              <Loader fullscreen={false} label="Loading class log…" />
            ) : log.length === 0 ? (
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <Icon.calendar size={20} color={T.mutedSoft} />
                </View>
                <Text style={styles.emptyTitle}>No class log yet</Text>
                <Text style={styles.emptySub}>
                  {course === 'all'
                    ? 'No class records found for this semester.'
                    : `No ${course} classes in the records loaded so far.`}
                </Text>
              </View>
            ) : logView === 'day' ? (
              <View style={{ gap: 11 }}>
                {byDay.map((d) => (
                  <View key={d.date} style={styles.dayCard}>
                    <View style={styles.dayHead}>
                      <View style={styles.dayCalIcon}>
                        <Icon.calendar size={14} color={T.muted} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.dayDate}>{d.date}</Text>
                        <Text style={styles.dayCount}>
                          {d.total} {d.total === 1 ? 'class' : 'classes'}
                        </Text>
                      </View>
                      <View style={[styles.countPill, { backgroundColor: ST.successSoft }]}>
                        <Icon.check size={10} color={ST.success} />
                        <Text style={[styles.countPillText, { color: ST.success }]}>
                          {d.present}
                        </Text>
                      </View>
                      {d.absent > 0 ? (
                        <View style={[styles.countPill, { backgroundColor: `${ST.danger}14` }]}>
                          <Icon.x size={10} color={ST.danger} />
                          <Text style={[styles.countPillText, { color: ST.danger }]}>
                            {d.absent}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {d.rows.map((l, k) => {
                      const present = l.status === 'present';
                      return (
                        <View
                          key={l.id}
                          style={[styles.dayRow, k > 0 ? styles.dayRowDivider : null]}
                        >
                          <Text style={styles.dayRowTime}>{l.time}</Text>
                          <View
                            style={[
                              styles.statusDot,
                              { backgroundColor: present ? ST.success : ST.danger },
                            ]}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.dayRowCourse} numberOfLines={1}>
                              {l.course}
                            </Text>
                            <Text style={styles.dayRowMeta}>
                              {l.mode} · {l.faculty}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.dayRowStatus,
                              { color: present ? ST.success : ST.danger },
                            ]}
                          >
                            {present ? 'Present' : 'Absent'}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            ) : (
              <View style={{ gap: 9 }}>
                {log.map((l) => {
                  const present = l.status === 'present';
                  const tone = toneOf(l.tone);
                  return (
                    <View
                      key={l.id}
                      style={[
                        styles.logCard,
                        { borderLeftColor: present ? ST.success : ST.danger },
                      ]}
                    >
                      <View style={styles.logTop}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={styles.logCodeRow}>
                            <Text style={[styles.logCode, { color: tone.ink }]}>{l.code}</Text>
                            <Text style={styles.logModeTag}>{l.mode}</Text>
                          </View>
                          <Text style={styles.logCourse}>{l.course}</Text>
                          <Text style={styles.logMeta}>
                            {l.date} · {l.time} · {l.faculty}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.statusPill,
                            { backgroundColor: present ? ST.successSoft : `${ST.danger}14` },
                          ]}
                        >
                          {present ? (
                            <Icon.check size={10} color={ST.success} />
                          ) : (
                            <Icon.x size={10} color={ST.danger} />
                          )}
                          <Text
                            style={[
                              styles.statusPillText,
                              { color: present ? ST.success : ST.danger },
                            ]}
                          >
                            {present ? 'Present' : 'Absent'}
                          </Text>
                        </View>
                      </View>
                      {l.topics.length > 0 ? (
                        <View style={styles.topicsRow}>
                          {l.topics.map((tp, i) => (
                            <Text key={i} style={styles.topic}>
                              {tp}
                            </Text>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}
            {activeQ.isFetchingNextPage ? <Loader fullscreen={false} /> : null}
          </>
        ) : null}

        {tab === 'requests' ? (
          !dash ? (
            <Loader fullscreen={false} label="Loading requests…" />
          ) : (
            <>
              <View style={styles.infoBox}>
                <Icon.calendarCheck size={16} color={ORANGE.solid} style={{ marginTop: 1 }} />
                <Text style={styles.infoText}>
                  Marked absent by mistake, on official duty, or something else? Raise a request to
                  have a whole day — or specific periods — reviewed and re-marked.
                </Text>
              </View>
              <Touchable
                accessibilityLabel="Raise a request"
                onPress={() => {
                  setForm(EMPTY_FORM);
                  setTriedReq(false);
                  setSubmitError(null);
                  setReqOpen(true);
                }}
                style={styles.raiseBtn}
              >
                <Icon.plus size={15} color={inkOn(ORANGE.solid)} />
                <Text style={[styles.raiseBtnText, { color: inkOn(ORANGE.solid) }]}>
                  Raise a request
                </Text>
              </Touchable>
              <Text style={styles.sectionEyebrow}>
                {regul.length} {regul.length === 1 ? 'REQUEST' : 'REQUESTS'}
              </Text>
              {regul.length === 0 ? (
                <Text style={styles.noReq}>No requests raised yet.</Text>
              ) : null}
              <View style={{ gap: 10 }}>
                {regul.map((r) => {
                  const st = REQ_TONE[r.status];
                  const SI = Icon[st.icon];
                  return (
                    <View key={r.id} style={styles.reqCard}>
                      <View style={styles.reqTop}>
                        <Text style={styles.reqDate}>{r.date}</Text>
                        <View
                          style={[
                            styles.typePill,
                            { backgroundColor: r.type === 'OD' ? TEAL.soft : ORANGE.soft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.typePillText,
                              { color: r.type === 'OD' ? TEAL.ink : ORANGE.ink },
                            ]}
                          >
                            {typeLabel(r.type)}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }} />
                        <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                          <SI size={11} color={st.c} />
                          <Text style={[styles.statusPillText, { color: st.c }]}>{r.status}</Text>
                        </View>
                      </View>
                      <View style={styles.reqPeriodRow}>
                        <Icon.clock size={11} color={T.mutedSoft} />
                        <Text style={styles.reqPeriodText}>
                          {r.periods.length === 0 ? 'Full day' : r.periods.join('  ·  ')}
                        </Text>
                      </View>
                      <Text style={styles.reqReason}>{r.reason}</Text>
                      <View style={styles.reqFootRow}>
                        <Text style={styles.reqSubmitted}>Submitted {r.submitted}</Text>
                        {r.doc ? (
                          <Touchable
                            accessibilityLabel="View attachment"
                            onPress={() => (r.docUrl ? openDoc(r.docUrl) : undefined)}
                            style={styles.docChip}
                          >
                            <Icon.docs size={11} color={TEAL.solid} />
                            <Text style={styles.docChipText} numberOfLines={1}>
                              {r.doc}
                            </Text>
                          </Touchable>
                        ) : null}
                      </View>
                      {r.note ? (
                        <View style={styles.reviewerBox}>
                          <Icon.chat size={12} color={T.mutedSoft} style={{ marginTop: 1 }} />
                          <Text style={styles.reviewerText}>
                            <Text style={{ fontFamily: FONTS.sansBold }}>Reviewer:</Text> {r.note}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </>
          )
        ) : null}
      </ScrollView>

      {/* ── Regularization request modal ── */}
      <Modal
        visible={reqOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setReqOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Touchable
            accessibilityLabel="Close"
            onPress={() => setReqOpen(false)}
            style={StyleSheet.absoluteFill}
          >
            <View />
          </Touchable>
          <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
            <View style={styles.sheetHead}>
              <View style={styles.sheetHeadIcon}>
                <Icon.calendarCheck size={17} color={ORANGE.solid} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Regularization request</Text>
                <Text style={styles.sheetSub}>Regularize a full day or specific periods</Text>
              </View>
              <Touchable
                accessibilityLabel="Close"
                onPress={() => setReqOpen(false)}
                style={styles.sheetClose}
              >
                <Icon.x size={15} color={T.muted} />
              </Touchable>
            </View>

            <ScrollView
              contentContainerStyle={{ padding: 16, gap: 13 }}
              keyboardShouldPersistTaps="handled"
            >
              {/* date */}
              <View>
                <ELabel>Date</ELabel>
                <Touchable
                  accessibilityLabel="Pick date"
                  onPress={() => setShowDate(true)}
                  style={[
                    styles.dateField,
                    { borderColor: triedReq && reqErr.date ? ST.danger : T.line },
                  ]}
                >
                  <Icon.calendar size={15} color={T.muted} />
                  <Text
                    style={[styles.dateFieldText, { color: form.dateLabel ? T.ink : T.mutedSoft }]}
                  >
                    {form.dateLabel || 'Select a date'}
                  </Text>
                </Touchable>
                <Text style={styles.windowHint}>
                  Only the last {REG_WINDOW} days can be regularized.
                </Text>
                {triedReq && reqErr.date ? (
                  <Text style={styles.fieldErr}>{reqErr.date}</Text>
                ) : null}
                <DateTimeModal
                  visible={showDate}
                  mode="date"
                  value={form.dateISO ? fromISO(form.dateISO) : today}
                  minimumDate={minDate}
                  maximumDate={today}
                  onConfirm={(d) => {
                    setShowDate(false);
                    setForm((f) => ({
                      ...f,
                      dateISO: toISO(d),
                      dateLabel: fmtDateLabel(d),
                      periods: [],
                    }));
                  }}
                  onCancel={() => setShowDate(false)}
                />
              </View>

              {/* applies to */}
              {form.dateISO ? (
                <View>
                  <ELabel>Applies to</ELabel>
                  <View style={styles.segment}>
                    {(['full', 'specific'] as const).map((k) => {
                      const on = form.scope === k;
                      return (
                        <Touchable
                          key={k}
                          accessibilityLabel={k === 'full' ? 'Full day' : 'Specific periods'}
                          onPress={() => setForm((f) => ({ ...f, scope: k }))}
                          style={[styles.segBtn, on ? styles.segBtnOn : null]}
                        >
                          <Text style={[styles.segText, { color: on ? T.ink : T.muted }]}>
                            {k === 'full' ? 'Full day' : 'Specific periods'}
                          </Text>
                        </Touchable>
                      );
                    })}
                  </View>
                  {form.scope === 'specific' ? (
                    <View style={{ gap: 7, marginTop: 9 }}>
                      {periodsQ.isLoading ? (
                        <Loader fullscreen={false} />
                      ) : dayPeriods.length === 0 ? (
                        <Text style={styles.noPeriods}>No classes recorded on this date.</Text>
                      ) : null}
                      {dayPeriods.map((pd) => {
                        const on = form.periods.includes(String(pd.id));
                        return (
                          <Touchable
                            key={pd.id}
                            accessibilityLabel={pd.label}
                            onPress={() => togglePeriod(String(pd.id))}
                            style={[
                              styles.periodRow,
                              {
                                borderColor: on ? ORANGE.solid : T.line,
                                backgroundColor: on ? ORANGE.soft : T.surface,
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.periodCheck,
                                {
                                  borderWidth: on ? 0 : 1.5,
                                  backgroundColor: on ? ORANGE.solid : 'transparent',
                                },
                              ]}
                            >
                              {on ? <Icon.check size={12} color={inkOn(ORANGE.solid)} /> : null}
                            </View>
                            <Text style={styles.periodText}>{pd.label}</Text>
                          </Touchable>
                        );
                      })}
                      {triedReq && reqErr.periods ? (
                        <Text style={styles.fieldErr}>{reqErr.periods}</Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* request type */}
              <View>
                <ELabel>Request type</ELabel>
                <View style={styles.typeRow}>
                  {(
                    [
                      { k: 'Present', label: 'Mark present', desc: 'By mistake' },
                      { k: 'OD', label: 'On-Duty', desc: 'Official' },
                      { k: 'Other', label: 'Other', desc: 'Something else' },
                    ] as { k: ReqType; label: string; desc: string }[]
                  ).map((t) => {
                    const on = form.type === t.k;
                    return (
                      <Touchable
                        key={t.k}
                        accessibilityLabel={t.label}
                        onPress={() => setForm((f) => ({ ...f, type: t.k }))}
                        style={[
                          styles.typeBtn,
                          {
                            borderColor: on ? ORANGE.solid : T.line,
                            backgroundColor: on ? ORANGE.soft : T.surface,
                          },
                        ]}
                      >
                        <Text style={[styles.typeBtnLabel, { color: on ? ORANGE.ink : T.ink }]}>
                          {t.label}
                        </Text>
                        <Text style={styles.typeBtnDesc}>{t.desc}</Text>
                      </Touchable>
                    );
                  })}
                </View>
                {form.type === 'Other' ? (
                  <View style={{ marginTop: 9 }}>
                    <ELabel>Describe the request type</ELabel>
                    <EInput
                      value={form.customType}
                      onChange={(v) => setForm((f) => ({ ...f, customType: v }))}
                      error={triedReq ? reqErr.customType : null}
                      placeholder="e.g. Late entry, Internship, Medical leave…"
                    />
                  </View>
                ) : null}
              </View>

              {/* reason */}
              <View>
                <ELabel>Reason</ELabel>
                <EInput
                  value={form.reason}
                  onChange={(v) => setForm((f) => ({ ...f, reason: v }))}
                  error={triedReq ? reqErr.reason : null}
                  area
                  rows={3}
                  placeholder="Briefly explain why this should be regularized…"
                />
              </View>

              {/* file */}
              <View>
                <ELabel>Supporting document (medical / OD letter)</ELabel>
                {form.doc ? (
                  <View style={styles.fileChip}>
                    <View style={styles.fileBadge}>
                      <Text style={styles.fileBadgeText}>DOC</Text>
                    </View>
                    <Text style={styles.fileName} numberOfLines={1}>
                      {form.doc.name}
                    </Text>
                    <Touchable
                      accessibilityLabel="Remove file"
                      onPress={() => setForm((f) => ({ ...f, doc: null }))}
                    >
                      <Icon.x size={13} color={ST.danger} />
                    </Touchable>
                  </View>
                ) : (
                  <Touchable
                    accessibilityLabel="Attach document"
                    onPress={() =>
                      pickProofDocument((file) => setForm((f) => ({ ...f, doc: file })))
                    }
                    style={styles.attachBtn}
                  >
                    <Icon.plus size={13} color={T.muted} />
                    <Text style={styles.attachText}>Attach document</Text>
                  </Touchable>
                )}
              </View>
            </ScrollView>

            {submitError ? (
              <View style={styles.submitErrorBox}>
                <Icon.flag size={13} color={ST.danger} style={{ marginTop: 1 }} />
                <Text style={styles.submitErrorText}>{submitError}</Text>
              </View>
            ) : null}
            <View style={[styles.sheetFooter, { paddingBottom: insets.bottom + 12 }]}>
              <Touchable
                accessibilityLabel="Cancel"
                onPress={() => setReqOpen(false)}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Touchable>
              <Touchable
                accessibilityLabel="Submit"
                onPress={() => {
                  if (!requestChange.isPending) submitReq();
                }}
                style={[styles.submitBtn, requestChange.isPending ? { opacity: 0.7 } : null]}
              >
                {requestChange.isPending ? (
                  <ActivityIndicator size="small" color={inkOn(ORANGE.solid)} />
                ) : (
                  <Icon.check size={15} color={inkOn(ORANGE.solid)} />
                )}
                <Text style={[styles.submitText, { color: inkOn(ORANGE.solid) }]}>
                  {requestChange.isPending ? 'Submitting…' : 'Submit'}
                </Text>
              </Touchable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  // semester selector
  semRow: { paddingHorizontal: 16, paddingTop: 8, alignItems: 'flex-end', zIndex: 20 },
  semChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  semChipText: { fontFamily: FONTS.sansSemibold, fontSize: 11.5, color: T.muted },
  semNow: {
    fontFamily: FONTS.monoBold,
    fontSize: 8,
    color: ST.success,
    textTransform: 'uppercase',
  },
  semScrim: {
    position: 'absolute',
    top: -1000,
    left: -1000,
    right: -1000,
    bottom: -1000,
    zIndex: 24,
  },
  semMenu: {
    position: 'absolute',
    top: 34,
    right: 16,
    zIndex: 25,
    elevation: 8,
    minWidth: 160,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    overflow: 'hidden',
  },
  semItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  semItemDivider: { borderBottomWidth: 1, borderBottomColor: T.lineSoft },
  semItemText: { flex: 1, fontSize: 13, color: T.ink },
  nowPill: {
    backgroundColor: ST.successSoft,
    paddingVertical: 1,
    paddingHorizontal: 6,
    borderRadius: 5,
  },
  nowPillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 8.5,
    color: ST.success,
    textTransform: 'uppercase',
  },
  // tabs
  tabBarWrap: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  tabBar: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: T.surfaceAlt,
    padding: 4,
    borderRadius: 10,
  },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabOn: { backgroundColor: T.surface },
  tabText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
  // cards
  card: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 16,
    padding: 18,
  },
  cardEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    letterSpacing: 0.5,
    marginBottom: 14,
  },
  sectionEyebrow: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.muted,
    letterSpacing: 0.5,
    marginBottom: 11,
  },
  modeInsight: {
    fontFamily: FONTS.sans,
    fontSize: 12,
    color: T.muted,
    marginBottom: 11,
    marginTop: -4,
  },
  overallRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  // Sized to fit a 2-decimal value (e.g. "46.94%") inside the ring, not just "47%".
  overallPct: { fontSize: 14, fontFamily: FONTS.monoBold, color: T.ink },
  overallTitle: { fontSize: 15.5, fontFamily: FONTS.sansBold, color: T.ink },
  overallSub: { fontSize: 12, color: T.muted, fontFamily: FONTS.mono, marginTop: 3 },
  pillRow: { flexDirection: 'row', gap: 6, marginTop: 9, flexWrap: 'wrap' },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  statPillText: { fontSize: 10.5, fontFamily: FONTS.monoBold },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  noteText: { flex: 1, fontSize: 12, color: T.ink, lineHeight: 18 },
  trendRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 90 },
  trendCol: { flex: 1, alignItems: 'center', gap: 5, justifyContent: 'flex-end' },
  trendVal: { fontSize: 10, fontFamily: FONTS.monoBold, color: T.muted },
  trendLabel: { fontSize: 9, fontFamily: FONTS.mono, color: T.mutedSoft },
  courseCard: { backgroundColor: T.surface, borderWidth: 1, borderRadius: 12, padding: 12 },
  courseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  courseName: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  courseSub: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.mutedSoft },
  coursePct: { fontSize: 16, fontFamily: FONTS.monoBold },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modeCard: {
    width: '47.5%',
    flexGrow: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 12,
    padding: 13,
  },
  modeIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeCount: { fontSize: 15, fontFamily: FONTS.monoBold, color: T.ink },
  modeLabel: { fontSize: 11, color: T.muted },
  // log
  courseFilterRow: { gap: 7, paddingBottom: 2 },
  filterChip: {
    borderWidth: 1,
    height: 32,
    paddingHorizontal: 13,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipText: { fontFamily: FONTS.sansSemibold, fontSize: 12.5 },
  empty: { paddingVertical: 40, paddingHorizontal: 16, alignItems: 'center' },
  emptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 11,
  },
  emptyTitle: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  emptySub: { fontSize: 12, color: T.muted, marginTop: 3, textAlign: 'center', lineHeight: 18 },
  dayCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    overflow: 'hidden',
  },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    backgroundColor: T.surfaceAlt,
    flexWrap: 'wrap',
  },
  dayCalIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDate: { fontSize: 13, fontFamily: FONTS.sansBold, color: T.ink },
  dayCount: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  countPillText: { fontSize: 10, fontFamily: FONTS.monoBold },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 13,
  },
  dayRowDivider: { borderTopWidth: 1, borderTopColor: T.lineSoft },
  dayRowTime: { width: 40, fontSize: 11, fontFamily: FONTS.monoBold, color: T.ink },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  dayRowCourse: { fontSize: 12.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  dayRowMeta: { fontSize: 10, color: T.mutedSoft, fontFamily: FONTS.mono },
  dayRowStatus: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  logCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderLeftWidth: 3,
    borderRadius: 12,
    padding: 12,
  },
  logTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  logCodeRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  logCode: { fontSize: 10.5, fontFamily: FONTS.monoBold },
  logModeTag: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    color: T.mutedSoft,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 1,
    paddingHorizontal: 6,
    borderRadius: 4,
    overflow: 'hidden',
  },
  logCourse: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  logMeta: { fontSize: 11, color: T.mutedSoft, fontFamily: FONTS.mono, marginTop: 2 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 10,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  topicsRow: { flexDirection: 'row', gap: 6, marginTop: 9, flexWrap: 'wrap' },
  topic: {
    fontSize: 10.5,
    color: T.muted,
    backgroundColor: T.surfaceAlt,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 6,
    overflow: 'hidden',
  },
  // requests
  infoBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: ORANGE.soft,
    borderWidth: 1,
    borderColor: `${ORANGE.solid}33`,
    borderRadius: 13,
    padding: 13,
  },
  infoText: { flex: 1, fontSize: 12, color: T.ink, lineHeight: 18 },
  raiseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 10,
    backgroundColor: ORANGE.solid,
  },
  raiseBtnText: { fontSize: 14, fontFamily: FONTS.sansSemibold },
  noReq: { fontSize: 12.5, color: T.mutedSoft, textAlign: 'center', paddingVertical: 20 },
  reqCard: {
    backgroundColor: T.surface,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 13,
    padding: 13,
  },
  reqTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  reqDate: { fontSize: 13.5, fontFamily: FONTS.sansBold, color: T.ink },
  typePill: { paddingVertical: 2, paddingHorizontal: 7, borderRadius: 5 },
  typePillText: {
    fontSize: 9,
    fontFamily: FONTS.monoBold,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  reqPeriodRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 7 },
  reqPeriodText: { fontSize: 10.5, fontFamily: FONTS.mono, color: T.muted },
  reqReason: { fontSize: 12, color: T.muted, lineHeight: 18, marginTop: 7 },
  reqFootRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 9,
    flexWrap: 'wrap',
  },
  reqSubmitted: { fontSize: 10, fontFamily: FONTS.mono, color: T.mutedSoft },
  docChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TEAL.soft,
    borderWidth: 1,
    borderColor: `${TEAL.solid}33`,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 7,
  },
  docChipText: { fontSize: 10.5, fontFamily: FONTS.sansSemibold, color: TEAL.ink },
  reviewerBox: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 9,
    backgroundColor: T.surfaceAlt,
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  reviewerText: { flex: 1, fontSize: 11.5, color: T.muted, lineHeight: 17 },
  // modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(18,16,14,0.55)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    backgroundColor: T.bg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    overflow: 'hidden',
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.line,
    backgroundColor: T.surface,
  },
  sheetHeadIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: ORANGE.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: { fontSize: 15, fontFamily: FONTS.serif, color: T.ink },
  sheetSub: { fontSize: 11.5, color: T.muted },
  sheetClose: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    height: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 9,
    backgroundColor: T.surface,
  },
  dateFieldText: { fontSize: 13, fontFamily: FONTS.sans },
  windowHint: { fontSize: 10, color: T.mutedSoft, marginTop: 5 },
  fieldErr: { fontSize: 11, color: ST.danger, marginTop: 4 },
  segment: {
    flexDirection: 'row',
    gap: 3,
    backgroundColor: T.surfaceAlt,
    padding: 3,
    borderRadius: 9,
  },
  segBtn: { flex: 1, paddingVertical: 7, borderRadius: 7, alignItems: 'center' },
  segBtnOn: { backgroundColor: T.surface },
  segText: { fontFamily: FONTS.sansSemibold, fontSize: 12 },
  noPeriods: { fontSize: 11.5, color: T.mutedSoft },
  periodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  periodCheck: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderColor: T.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodText: { fontSize: 12.5, color: T.ink, fontFamily: FONTS.sansMedium },
  typeRow: { flexDirection: 'row', gap: 8 },
  typeBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  typeBtnLabel: { fontSize: 12, fontFamily: FONTS.sansBold },
  typeBtnDesc: { fontSize: 9.5, color: T.mutedSoft, marginTop: 2 },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: T.line,
    borderRadius: 9,
    paddingVertical: 7,
    paddingHorizontal: 9,
    backgroundColor: T.surface,
  },
  fileBadge: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: ST.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileBadgeText: { fontSize: 7, fontFamily: FONTS.monoBold, color: ST.danger },
  fileName: { flex: 1, fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.ink },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: T.line,
    borderStyle: 'dashed',
    borderRadius: 9,
    paddingVertical: 9,
    backgroundColor: T.surface,
  },
  attachText: { fontSize: 12, fontFamily: FONTS.sansSemibold, color: T.muted },
  submitErrorBox: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 4,
    padding: 10,
    borderRadius: 9,
    backgroundColor: ST.dangerSoft,
  },
  submitErrorText: { flex: 1, fontSize: 12, color: ST.danger, lineHeight: 17 },
  sheetFooter: {
    flexDirection: 'row',
    gap: 9,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.line,
    backgroundColor: T.surface,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold, color: T.ink },
  submitBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: ORANGE.solid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  submitText: { fontSize: 13.5, fontFamily: FONTS.sansSemibold },
});
