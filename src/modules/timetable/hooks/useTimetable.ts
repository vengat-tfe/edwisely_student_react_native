// Server state for the Weekly Timetable via TanStack Query. keepPreviousData keeps
// the current week on screen while a prev/next week loads (no skeleton flash).
import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { useMentoringCalendarEvents } from '@modules/mentoring';
import type { MentoringCalendarEvent } from '@modules/mentoring';

import { timetableApi, weekRange } from '../services/timetableApi';
import type { DayVM } from '../types';

export const timetableKeys = {
  all: ['timetable'] as const,
  week: (w: number) => [...timetableKeys.all, w] as const,
};

/** ISO 'YYYY-MM-DD' + 1 day — the class grid is Mon–Sat only (matches the
 * prototype), but a mentoring meeting can fall on Sunday, so the events fetch
 * below asks one day past `end_date` to still catch it. */
const addOneDay = (isoDate: string): string => {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const useTimetable = (week: number) => {
  const timetableQ = useQuery({
    queryKey: timetableKeys.week(week),
    queryFn: () => timetableApi.getTimetable(week),
    placeholderData: keepPreviousData,
  });

  // Mentor meetings the student added to their calendar, merged in best-effort:
  // a failure here (e.g. no mentor assigned) must never blank out the class
  // timetable, so it never affects this query's own loading/error state.
  const { start_date, end_date } = weekRange(week);
  const eventsQ = useMentoringCalendarEvents(start_date, addOneDay(end_date));

  const data = useMemo((): DayVM[] | undefined => {
    const days: DayVM[] | undefined = timetableQ.data;
    const events: MentoringCalendarEvent[] | undefined = eventsQ.data;
    if (!days) return undefined;
    if (!events || events.length === 0) return days;
    const shownDates = new Set(days.map((day: DayVM) => day.date));
    // A Sunday meeting has no day of its own in this Mon–Sat grid — rather than
    // silently dropping it, surface it on Saturday (the last visible day) so it's
    // still discoverable instead of disappearing from the week entirely.
    const overflow = events.filter((ev: MentoringCalendarEvent) => !shownDates.has(ev.date));
    return days.map(
      (day: DayVM, i: number): DayVM => ({
        ...day,
        meetings:
          i === days.length - 1
            ? [...events.filter((ev: MentoringCalendarEvent) => ev.date === day.date), ...overflow]
            : events.filter((ev: MentoringCalendarEvent) => ev.date === day.date),
      }),
    );
  }, [timetableQ.data, eventsQ.data]);

  return { ...timetableQ, data };
};
