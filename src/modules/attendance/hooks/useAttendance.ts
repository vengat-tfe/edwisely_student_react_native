// Server state for Attendance (TanStack Query). Class logs paginate two ways:
//  • by class → page_number/page_size
//  • by day   → date param; the next page is the returned week_start_date − 1 day
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';

import { attendanceApi } from '../services/attendanceApi';

const pad = (n: number): string => String(n).padStart(2, '0');
const isoOf = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = (): string => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return isoOf(d);
};
const minusOneDay = (iso: string): string => {
  const [y, m, dd] = iso.split('-').map(Number);
  const d = new Date(y ?? 1970, (m ?? 1) - 1, (dd ?? 1) - 1);
  return isoOf(d);
};

export const attendanceKeys = {
  all: ['attendance'] as const,
  semesters: () => [...attendanceKeys.all, 'semesters'] as const,
  dashboard: (semId: number) => [...attendanceKeys.all, 'dashboard', semId] as const,
  logsByClass: () => [...attendanceKeys.all, 'logs', 'class'] as const,
  logsByDay: () => [...attendanceKeys.all, 'logs', 'day'] as const,
  classesForDate: (date: string) => [...attendanceKeys.all, 'classesForDate', date] as const,
};

export const useSemesters = () =>
  useQuery({
    queryKey: attendanceKeys.semesters(),
    queryFn: attendanceApi.getSemesters,
    // handled inline in the screen (alert → close the page); skip the global popup
    meta: { silent: true },
    retry: false,
  });

export const useDashboard = (semId: number) =>
  useQuery({
    queryKey: attendanceKeys.dashboard(semId),
    queryFn: () => attendanceApi.getDashboard(semId),
    enabled: semId > 0,
    placeholderData: keepPreviousData,
  });

export const useClassLogsByClass = (enabled: boolean) =>
  useInfiniteQuery({
    queryKey: attendanceKeys.logsByClass(),
    queryFn: ({ pageParam }) => attendanceApi.getClassLogsByClass(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, _all, lastParam) => (last.hasMore ? lastParam + 1 : undefined),
    enabled,
  });

export const useClassLogsByDay = (enabled: boolean) =>
  useInfiniteQuery({
    queryKey: attendanceKeys.logsByDay(),
    queryFn: ({ pageParam }) => attendanceApi.getClassLogsByDay(pageParam),
    initialPageParam: todayISO(),
    getNextPageParam: (last) =>
      last.hasMore && last.weekStart ? minusOneDay(last.weekStart) : undefined,
    enabled,
  });

export const useClassesForDate = (date: string, enabled: boolean) =>
  useQuery({
    queryKey: attendanceKeys.classesForDate(date),
    queryFn: () => attendanceApi.getClassesForDate(date),
    enabled: enabled && !!date,
  });

export const useRequestChange = () =>
  useMutation({
    mutationFn: attendanceApi.requestAttendanceChange,
    // shown inline inside the sheet (the global popup is a JS overlay that renders
    // BEHIND the native Modal) — skip it. The screen prepends the new request to
    // the cached dashboard optimistically (no refetch); a later visit refetches.
    meta: { silent: true },
  });
