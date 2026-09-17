/**
 * Query keys for this module, plus a refresh handle.
 *
 * WHY A SHARED HANDLE: the dashboard's pull-to-refresh refetches its own queries by
 * name, and the course-registration window is not one of them — it belongs to this
 * module. Without this, a pull left the card rendering a window fetched minutes earlier,
 * including one where `should_display_course_registration` had since flipped.
 *
 * Exposed as a function rather than a raw key so the dashboard never reaches into
 * another module's cache keys (they'd silently drift the moment one side changed).
 */
import { queryClient } from '@core/api';

/** Root key — every query in this module is namespaced under it. */
export const CR_QUERY_ROOT = ['course-registration'] as const;

export const crQueryKeys = {
  window: [...CR_QUERY_ROOT, 'window'] as const,
  enrollment: (regId: string | null, studentId: number) =>
    [...CR_QUERY_ROOT, 'enrollment', regId, studentId] as const,
  subjects: (regId: string | null, studentId: number) =>
    [...CR_QUERY_ROOT, 'subjects', regId, studentId] as const,
};

/**
 * Invalidates everything this module caches: the window, the student's enrolment doc and
 * their subject list. Call from a screen-level refresh.
 */
export const refreshCourseRegistration = (): Promise<void> =>
  queryClient.invalidateQueries({ queryKey: CR_QUERY_ROOT });
