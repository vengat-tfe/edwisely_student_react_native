// Weekly Timetable — 1:1 with the prototype's TimetableScreen. Week switcher
// (prev/next + Today), day chips with class counts + today dot, and an agenda
// list (time rail + timeline + class card with a Live pill). Read-only, no API.
import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { PageHeader } from '../components';
import { WEEK_DAYS, WEEK_TIMETABLE } from '../data/timetable';
import { Icon } from '../Icons';
import { FONTS, inkOn, PRIMARY, ST, T, toneOf } from '../theme';

const FULL_DAY: Record<string, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ── real-date helpers (Mon-anchored weeks; week offset shifts by 7 days) ──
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
const fmtRange = (a: Date, b: Date): string =>
  a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${MONTHS[b.getMonth()]}`
    : `${a.getDate()} ${MONTHS[a.getMonth()]}–${b.getDate()} ${MONTHS[b.getMonth()]}`;
/** Monday=0 … Sunday=6 for a JS Date. */
const monDow = (d: Date): number => (d.getDay() + 6) % 7;
/** Today's weekday code (Mon…Sat), or null on a Sunday (no chip for it). */
const todayCode = (): string | null => {
  const i = monDow(new Date());
  return i <= 5 ? (WEEK_DAYS[i] ?? null) : null;
};

const to12 = (t: string): string => {
  const [h, m] = t.split(':').map(Number);
  const ap = (h ?? 0) < 12 ? 'AM' : 'PM';
  const hh = (((h ?? 0) + 11) % 12) + 1;
  return `${hh}:${String(m ?? 0).padStart(2, '0')} ${ap}`;
};
const dur = (s: string, e: string): string => {
  const [sh, sm] = s.split(':').map(Number);
  const [eh, em] = e.split(':').map(Number);
  const mins = (eh ?? 0) * 60 + (em ?? 0) - ((sh ?? 0) * 60 + (sm ?? 0));
  return mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''}` : `${mins}m`;
};

/** Pulsing dot for the "Live" pill (matches the prototype's fade animation). */
const LivePulse = (): JSX.Element => {
  const a = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 1200, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0.4, duration: 1200, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a]);
  return <Animated.View style={[styles.liveDot, { opacity: a }]} />;
};

export const TimetableScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const onBack = (): void => navigation.goBack();

  const [week, setWeek] = useState(0);
  // Default to today's weekday (Mon–Sat), or Monday on a Sunday.
  const [day, setDay] = useState<string>(() => todayCode() ?? 'Mon');

  // Real dates: Monday of the *displayed* week (this week + week*7 days), then each
  // chip's date is that Monday + index.
  const now = startOfDay(new Date());
  const weekMonday = addDays(now, -monDow(now) + week * 7);
  const dateFor = (i: number): Date => addDays(weekMonday, i);

  const range = fmtRange(dateFor(0), dateFor(5));
  const rel =
    week === 0
      ? 'This week'
      : week < 0
        ? `${Math.abs(week)} week${Math.abs(week) > 1 ? 's' : ''} ago`
        : `In ${week} week${week > 1 ? 's' : ''}`;
  const weekLabel = `${rel} · ${range}`;

  const tCode = todayCode();
  const fullDay = FULL_DAY[day] ?? day;
  const classes = WEEK_TIMETABLE[day] ?? [];
  const isToday = week === 0 && day === tCode;
  const selIdx = WEEK_DAYS.findIndex((d) => d === day);
  const selDate = dateFor(selIdx >= 0 ? selIdx : 0);
  const selDateLabel = `${selDate.getDate()} ${MONTHS[selDate.getMonth()]}`;
  const liveIdx = isToday ? classes.findIndex((c) => c.room.includes('Live')) : -1;

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: insets.top }}>
        <PageHeader
          title="Weekly timetable"
          subtitle="Your classes across the week — switch weeks, schedules can change"
          onBack={onBack}
        />
      </View>

      {/* week switcher + day chips */}
      <View style={styles.controls}>
        <View style={styles.weekRow}>
          <Touchable
            accessibilityLabel="Previous week"
            onPress={() => setWeek((w) => w - 1)}
            style={styles.navBtn}
          >
            <Icon.chevronLeft size={15} color={T.muted} />
          </Touchable>
          <Text style={styles.weekLabel}>{weekLabel}</Text>
          <Touchable
            accessibilityLabel="Next week"
            onPress={() => setWeek((w) => w + 1)}
            style={styles.navBtn}
          >
            <Icon.chevronRight size={15} color={T.muted} />
          </Touchable>
          {week !== 0 ? (
            <Touchable
              accessibilityLabel="Jump to today"
              onPress={() => {
                setWeek(0);
                setDay(tCode ?? 'Mon');
              }}
              style={styles.todayBtn}
            >
              <Text style={styles.todayBtnText}>Today</Text>
            </Touchable>
          ) : null}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {WEEK_DAYS.map((dn, i) => {
            const on = day === dn;
            const d = dateFor(i);
            const today = week === 0 && sameDay(d, now);
            return (
              <Touchable
                key={dn}
                accessibilityLabel={`${dn} ${d.getDate()}`}
                onPress={() => setDay(dn)}
                style={[
                  styles.dayChip,
                  {
                    borderColor: on ? PRIMARY : today ? PRIMARY : T.line,
                    backgroundColor: on ? PRIMARY : T.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayChipName,
                    { color: on ? inkOn(PRIMARY) : today ? PRIMARY : T.ink },
                  ]}
                >
                  {dn}
                </Text>
                <Text
                  style={[
                    styles.dayChipDate,
                    { color: on ? inkOn(PRIMARY) : today ? PRIMARY : T.ink },
                  ]}
                >
                  {d.getDate()}
                </Text>
                {today && !on ? <View style={styles.todayDot} /> : null}
              </Touchable>
            );
          })}
        </ScrollView>
      </View>

      {/* agenda */}
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.agendaHead}>
          <Text style={styles.agendaTitle}>{fullDay}</Text>
          <Text style={styles.agendaDate}>· {selDateLabel}</Text>
          {isToday ? (
            <View style={styles.todayPill}>
              <Text style={styles.todayPillText}>Today</Text>
            </View>
          ) : null}
          <Text style={styles.classCount}>
            {classes.length} {classes.length === 1 ? 'class' : 'classes'}
          </Text>
        </View>

        {classes.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Icon.calendar size={22} color={T.mutedSoft} />
            </View>
            <Text style={styles.emptyTitle}>No classes</Text>
            <Text style={styles.emptySub}>A free day — good time to catch up.</Text>
          </View>
        ) : (
          <View>
            {classes.map((c, i) => {
              const tone = toneOf(c.tone);
              const isLive = i === liveIdx;
              const last = i === classes.length - 1;
              return (
                <View key={i} style={styles.agendaRow}>
                  {/* time rail */}
                  <View style={styles.timeRail}>
                    <Text style={styles.timeStart}>{to12(c.s).replace(' ', '')}</Text>
                    <Text style={styles.timeEnd}>{to12(c.e).replace(' ', '')}</Text>
                  </View>
                  {/* timeline */}
                  <View style={styles.timeline}>
                    <View
                      style={[
                        styles.timelineDot,
                        { backgroundColor: tone.solid, borderColor: T.bg, shadowColor: tone.solid },
                      ]}
                    />
                    {!last ? <View style={styles.timelineLine} /> : null}
                  </View>
                  {/* card */}
                  <View style={[styles.cardWrap, { marginBottom: last ? 0 : 12 }]}>
                    <View
                      style={[
                        styles.card,
                        {
                          backgroundColor: tone.soft,
                          borderColor: `${tone.solid}44`,
                          borderLeftColor: tone.solid,
                        },
                      ]}
                    >
                      <View style={styles.cardTop}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.cardSubj, { color: tone.ink }]}>{c.subj}</Text>
                          <View style={styles.cardMeta}>
                            <View style={styles.metaItem}>
                              <Icon.clock size={11} color={tone.solid} />
                              <Text style={[styles.metaMono, { color: tone.ink }]}>
                                {dur(c.s, c.e)}
                              </Text>
                            </View>
                            <View style={styles.metaItem}>
                              <Icon.home size={11} color={tone.solid} />
                              <Text style={[styles.metaText, { color: tone.ink }]}>
                                {c.room.replace(' · Live', '')}
                              </Text>
                            </View>
                          </View>
                        </View>
                        {isLive ? (
                          <View style={styles.livePill}>
                            <LivePulse />
                            <Text style={styles.liveText}>Live</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  controls: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: T.lineSoft,
    backgroundColor: T.surface,
    gap: 11,
  },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  navBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FONTS.sansSemibold,
    fontSize: 13,
    color: T.ink,
  },
  todayBtn: {
    borderWidth: 1,
    borderColor: PRIMARY,
    backgroundColor: `${PRIMARY}0E`,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  todayBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: PRIMARY },
  chipRow: { gap: 6, paddingRight: 4 },
  dayChip: {
    minWidth: 48,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 11,
    borderWidth: 1,
  },
  dayChipName: {
    fontFamily: FONTS.monoBold,
    fontSize: 11.5,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  dayChipDate: { fontFamily: FONTS.monoBold, fontSize: 12 },
  todayDot: {
    position: 'absolute',
    top: 5,
    right: 6,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: PRIMARY,
  },
  agendaHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  agendaTitle: { fontFamily: FONTS.serif, fontSize: 16, color: T.ink },
  agendaDate: { fontFamily: FONTS.mono, fontSize: 11.5, color: T.muted },
  todayPill: {
    backgroundColor: PRIMARY,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  todayPillText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: inkOn(PRIMARY),
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  classCount: { marginLeft: 'auto', fontFamily: FONTS.mono, fontSize: 11.5, color: T.muted },
  empty: { paddingVertical: 48, paddingHorizontal: 16, alignItems: 'center' },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  emptySub: { fontFamily: FONTS.sans, fontSize: 12.5, color: T.muted, marginTop: 3 },
  agendaRow: { flexDirection: 'row', gap: 11, alignItems: 'stretch' },
  timeRail: { width: 62, alignItems: 'flex-end', paddingTop: 2 },
  timeStart: { fontFamily: FONTS.monoBold, fontSize: 12, color: T.ink },
  timeEnd: { fontFamily: FONTS.mono, fontSize: 9.5, color: T.mutedSoft },
  timeline: { alignItems: 'center' },
  timelineDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    marginTop: 4,
    // ⚠️ PLATFORM: shadow ring approximates the prototype's box-shadow halo.
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 2,
    elevation: 2,
  },
  timelineLine: { flex: 1, width: 2, backgroundColor: T.line, marginTop: 2 },
  cardWrap: { flex: 1, minWidth: 0 },
  card: {
    borderWidth: 1,
    borderLeftWidth: 3,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardSubj: { fontFamily: FONTS.sansBold, fontSize: 14.5, lineHeight: 19 },
  cardMeta: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 5, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaMono: { fontFamily: FONTS.mono, fontSize: 11.5 },
  metaText: { fontFamily: FONTS.sans, fontSize: 11.5 },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ST.successSoft,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ST.success },
  liveText: {
    fontFamily: FONTS.monoBold,
    fontSize: 9.5,
    color: ST.success,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});
