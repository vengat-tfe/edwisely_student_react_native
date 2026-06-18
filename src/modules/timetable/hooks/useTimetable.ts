// Server state for the Weekly Timetable via TanStack Query. keepPreviousData keeps
// the current week on screen while a prev/next week loads (no skeleton flash).
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { timetableApi } from '../services/timetableApi';

export const timetableKeys = {
  all: ['timetable'] as const,
  week: (w: number) => [...timetableKeys.all, w] as const,
};

export const useTimetable = (week: number) =>
  useQuery({
    queryKey: timetableKeys.week(week),
    queryFn: () => timetableApi.getTimetable(week),
    placeholderData: keepPreviousData,
  });
