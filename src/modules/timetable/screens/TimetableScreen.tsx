// Weekly Timetable — 1:1 with the prototype, wired to GET /timetable/getTimetable.
// Week switcher (no params = this week; prev/next pass that week's Mon→Sat dates),
// day chips (real dates, today highlighted), and an agenda where lectures sharing a
// time form ONE step-indicator dot with stacked cards. Live lecture (is_active) →
// green "Live" pill + darker dot. Skeleton on first load; keepPreviousData on switch.
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Touchable } from '@core/components';

import { PageHeader, TimetableSkeleton } from '../components';
import { useTimetable } from '../hooks/useTimetable';
import { Icon } from '../Icons';
import type { DayVM, Lecture, PeriodSlot } from '../types';
import { FONTS, inkOn, PRIMARY, ST, T, toneOf } from '../theme';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const fmtRange = (a: Date, b: Date): string =>
  a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${MONTHS[b.getMonth()]}`
    : `${a.getDate()} ${MONTHS[a.getMonth()]}–${b.getDate()} ${MONTHS[b.getMonth()]}`;

/** "HH:MM" (24h) → "9:00AM" (no space, matching the prototype rail). */
const to12 = (t: string): string => {
  const [h, m] = t.split(':').map(Number);
  const ap = (h ?? 0) < 12 ? 'AM' : 'PM';
  const hh = (((h ?? 0) + 11) % 12) + 1;
  return `${hh}:${String(m ?? 0).padStart(2, '0')}${ap}`;
};

/** minutes → "50m" / "4h 10m" */
const fmtDuration = (mins: number): string =>
  mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''}` : `${mins}m`;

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

const ClassCard = ({ lec }: { lec: Lecture }): JSX.Element => {
  const tone = toneOf(lec.tone);
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: tone.soft, borderColor: `${tone.solid}44`, borderLeftColor: tone.solid },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.cardSubj, { color: tone.ink }]}>{lec.subj}</Text>
          <View style={styles.cardMeta}>
            <View style={styles.metaItem}>
              <Icon.clock size={11} color={tone.solid} />
              <Text style={[styles.metaMono, { color: tone.ink }]}>
                {fmtDuration(lec.durationMin)}
              </Text>
            </View>
            {lec.room ? (
              <View style={styles.metaItem}>
                <Icon.home size={11} color={tone.solid} />
                <Text style={[styles.metaText, { color: tone.ink }]}>{lec.room}</Text>
              </View>
            ) : null}
          </View>
        </View>
        {lec.live ? (
          <View style={styles.livePill}>
            <LivePulse />
            <Text style={styles.liveText}>Live</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const SlotRow = ({ slot, last }: { slot: PeriodSlot; last: boolean }): JSX.Element => {
  const tone = toneOf(slot.tone);
  const dotColor = slot.live ? tone.ink : tone.solid; // live → darker dot
  return (
    <View style={styles.agendaRow}>
      <View style={styles.timeRail}>
        <Text style={styles.timeStart}>{to12(slot.s)}</Text>
        <Text style={styles.timeEnd}>{to12(slot.e)}</Text>
      </View>
      <View style={styles.timeline}>
        <View style={[styles.dotHalo, { backgroundColor: `${dotColor}33` }]}>
          <View style={[styles.timelineDot, { backgroundColor: dotColor }]} />
        </View>
        {!last ? <View style={styles.timelineLine} /> : null}
      </View>
      <View style={[styles.cardWrap, { marginBottom: last ? 0 : 12 }]}>
        {slot.lectures.map((lec, j) => (
          <View
            key={`${lec.subj}-${j}`}
            style={{ marginBottom: j < slot.lectures.length - 1 ? 8 : 0 }}
          >
            <ClassCard lec={lec} />
          </View>
        ))}
      </View>
    </View>
  );
};

export const TimetableScreen = (): JSX.Element => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const onBack = (): void => navigation.goBack();

  const [week, setWeek] = useState(0);
  // Selected day tracked by POSITION (0–5) so it persists across weeks; resolved
  // to the active day on the first (current-week) load.
  const [selIdx, setSelIdx] = useState<number | null>(null);

  const query = useTimetable(week);
  const days: DayVM[] = query.data ?? [];
  const activeIdx = days.findIndex((d) => d.isActive);

  useEffect(() => {
    if (selIdx == null && days.length > 0) setSelIdx(activeIdx >= 0 ? activeIdx : 0);
  }, [selIdx, days.length, activeIdx]);

  const curIdx = Math.min(selIdx ?? Math.max(0, activeIdx), Math.max(0, days.length - 1));
  const curDay = days[curIdx];

  const rel =
    week === 0
      ? 'This week'
      : week < 0
        ? `${Math.abs(week)} week${Math.abs(week) > 1 ? 's' : ''} ago`
        : `In ${week} week${week > 1 ? 's' : ''}`;
  const first = days[0];
  const lastDay = days[days.length - 1];
  const range = first && lastDay ? fmtRange(new Date(first.jsDate), new Date(lastDay.jsDate)) : '';
  const weekLabel = range ? `${rel} · ${range}` : rel;

  const switching = query.isFetching && !query.isPending;

  return (
    <View style={styles.screen}>
      <View style={{ paddingTop: insets.top }}>
        <PageHeader
          title="Weekly timetable"
          subtitle="Your classes across the week — switch weeks, schedules can change"
          onBack={onBack}
        />
      </View>

      {query.isPending ? (
        <TimetableSkeleton />
      ) : query.isError ? (
        <View style={styles.center}>
          <Text style={styles.errorTitle}>Couldn’t load your timetable</Text>
          <Touchable onPress={() => void query.refetch()} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </Touchable>
        </View>
      ) : (
        <>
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
              <View style={styles.weekLabelWrap}>
                <Text style={styles.weekLabel}>{weekLabel}</Text>
                {switching ? (
                  <ActivityIndicator size="small" color={PRIMARY} style={styles.weekSpinner} />
                ) : null}
              </View>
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
                  onPress={() => setWeek(0)}
                  style={styles.todayBtn}
                >
                  <Text style={styles.todayBtnText}>Today</Text>
                </Touchable>
              ) : null}
            </View>
            <View style={styles.chipRow}>
              {days.map((d, i) => {
                const on = i === curIdx;
                return (
                  <Touchable
                    key={d.date || d.code}
                    accessibilityLabel={`${d.code} ${d.dateNum}`}
                    onPress={() => setSelIdx(i)}
                    style={[
                      styles.dayChip,
                      { borderColor: on || d.isActive ? PRIMARY : T.line },
                      on ? { backgroundColor: PRIMARY } : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayChipName,
                        { color: on ? inkOn(PRIMARY) : d.isActive ? PRIMARY : T.ink },
                      ]}
                    >
                      {d.code}
                    </Text>
                    <Text
                      style={[
                        styles.dayChipDate,
                        { color: on ? inkOn(PRIMARY) : d.isActive ? PRIMARY : T.ink },
                      ]}
                    >
                      {d.dateNum}
                    </Text>
                    {d.isActive && !on ? <View style={styles.todayDot} /> : null}
                  </Touchable>
                );
              })}
            </View>
          </View>

          {/* agenda */}
          <ScrollView
            contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }}
            showsVerticalScrollIndicator={false}
          >
            {curDay ? (
              <>
                <View style={styles.agendaHead}>
                  <Text style={styles.agendaTitle}>{curDay.label}</Text>
                  {curDay.isActive ? (
                    <View style={styles.todayPill}>
                      <Text style={styles.todayPillText}>Today</Text>
                    </View>
                  ) : null}
                  <Text style={styles.classCount}>
                    {curDay.classCount} {curDay.classCount === 1 ? 'class' : 'classes'}
                  </Text>
                </View>

                {curDay.slots.length === 0 ? (
                  <View style={styles.empty}>
                    <View style={styles.emptyIcon}>
                      <Icon.calendar size={22} color={T.mutedSoft} />
                    </View>
                    <Text style={styles.emptyTitle}>{curDay.displayText || 'No classes'}</Text>
                    {curDay.displayText ? null : (
                      <Text style={styles.emptySub}>A free day — good time to catch up.</Text>
                    )}
                  </View>
                ) : (
                  <View>
                    {curDay.slots.map((slot, i) => (
                      <SlotRow
                        key={`${slot.s}-${slot.e}`}
                        slot={slot}
                        last={i === curDay.slots.length - 1}
                      />
                    ))}
                  </View>
                )}

                {curDay.meetings.length > 0 ? (
                  <View style={styles.meetingsSection}>
                    <Text style={styles.meetingsHeading}>Mentor meetings</Text>
                    {curDay.meetings.map((mt) => (
                      <Touchable
                        key={mt.id}
                        accessibilityLabel={mt.title}
                        onPress={() => {
                          if (mt.joinLink) void Linking.openURL(mt.joinLink).catch(() => undefined);
                        }}
                        style={styles.meetingRow}
                      >
                        <View style={styles.meetingTile}>
                          <Icon.calendar size={14} color={PRIMARY} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.meetingTitle} numberOfLines={1}>
                            {mt.title}
                          </Text>
                          <Text style={styles.meetingMeta}>
                            {mt.startTime}–{mt.endTime}
                            {mt.location ? ` · ${mt.location}` : ''}
                          </Text>
                        </View>
                        {mt.joinLink ? <Icon.chevronRight size={14} color={T.mutedSoft} /> : null}
                      </Touchable>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}
          </ScrollView>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: T.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  errorTitle: { fontFamily: FONTS.sansSemibold, fontSize: 14, color: T.ink },
  retryBtn: {
    borderWidth: 1,
    borderColor: PRIMARY,
    backgroundColor: `${PRIMARY}0E`,
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 9,
  },
  retryText: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: PRIMARY },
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
  weekLabelWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  weekLabel: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  weekSpinner: { position: 'absolute', right: -4 },
  todayBtn: {
    borderWidth: 1,
    borderColor: PRIMARY,
    backgroundColor: `${PRIMARY}0E`,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  todayBtnText: { fontFamily: FONTS.sansSemibold, fontSize: 12, color: PRIMARY },
  chipRow: { flexDirection: 'row', gap: 6 },
  dayChip: {
    flex: 1,
    minWidth: 48,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 11,
    borderWidth: 1,
    backgroundColor: T.surface,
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
  // Prototype is serif + font-weight:700, but Instrument Serif ships only a 400
  // cut — the prototype's bold comes from the browser's synthetic bold. Reproduce
  // that cross-platform (iOS + Android) with a hairline same-colour text shadow
  // that thickens the strokes, keeping the prototype's Instrument Serif typeface.
  agendaTitle: {
    fontFamily: FONTS.serif,
    fontSize: 16,
    color: T.ink,
    textShadowColor: T.ink,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 0.6,
  },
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
  // halo ring (tone @ 20%) around the dot — crisp View, not a blurry shadow
  dotHalo: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 15px box with a 2px white (T.bg) border → 11px coloured fill, matching the
  // prototype's 11px dot + 2px border.
  timelineDot: { width: 15, height: 15, borderRadius: 7.5, borderWidth: 2, borderColor: T.bg },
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
  meetingsSection: { marginTop: 20 },
  meetingsHeading: {
    fontFamily: FONTS.monoBold,
    fontSize: 10.5,
    color: T.mutedSoft,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  meetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: T.line,
    backgroundColor: T.surface,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 9,
  },
  meetingTile: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: `${PRIMARY}18`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meetingTitle: { fontFamily: FONTS.sansSemibold, fontSize: 13, color: T.ink },
  meetingMeta: { fontFamily: FONTS.mono, fontSize: 10.5, color: T.muted, marginTop: 2 },
});
