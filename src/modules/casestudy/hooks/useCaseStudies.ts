// Server state for the Case Study module.
//  • useAssignmentDetail  — one-shot read for the launch tile (studentViewCaseStudies)
//  • useGroupDetails      — viewGroupDetails, the source of truth for the flow. The old
//                           recurring 15s poll is removed; it now refreshes on demand
//                           (initial load, reconnect, after submit) and is bridged from
//                           the websocket `status` events (see CaseStudyScreen).
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { adaptStudentView } from '../data/adapters';
import { caseStudyApi, type RawActivity, type RawGroupDetails } from '../services/caseStudyApi';
import type { CaseItem } from '../types';

export const caseStudyKeys = {
  all: ['casestudy'] as const,
  list: () => [...caseStudyKeys.all, 'list'] as const,
  detail: (assignmentId: number) => [...caseStudyKeys.all, 'detail', assignmentId] as const,
  group: (assignmentId: number) => [...caseStudyKeys.all, 'group', assignmentId] as const,
};

// The case-study list (activity wall). One-shot — refetched on screen focus/retry.
export const useCaseStudyList = (): UseQueryResult<RawActivity[]> =>
  useQuery({
    queryKey: caseStudyKeys.list(),
    queryFn: () => caseStudyApi.listCaseStudies(),
  });

export const useAssignmentDetail = (
  assignmentId: number,
  enabled = true,
): UseQueryResult<CaseItem[]> =>
  useQuery({
    queryKey: caseStudyKeys.detail(assignmentId),
    queryFn: async (): Promise<CaseItem[]> =>
      adaptStudentView(await caseStudyApi.assignmentDetail(assignmentId)),
    // Gated: the picker (student_choose) only calls studentViewCaseStudies while the
    // selection window is open. Once the selection deadline passes (or for faculty-allotted
    // cases), the flow uses viewGroupDetails instead and this stays disabled.
    enabled,
    // Open the case study → always hit studentViewCaseStudies fresh, never the 15s-stale
    // cache. Each entry mounts this query anew, so 'always' fires the API on every open.
    staleTime: 0,
    refetchOnMount: 'always',
    // #27: no global error popup. This call is always made (it's the authoritative selection
    // window), but for many assignments the flow runs on viewGroupDetails instead — and a failure
    // here (e.g. "assignment not found") used to pop "Something went wrong" and then open the case
    // anyway. The picker, the one screen that truly needs this data, renders its own inline
    // ErrorState with Retry, so the popup was only ever noise.
    meta: { silent: true },
  });

export const useGroupDetails = (
  assignmentId: number,
  enabled: boolean,
): UseQueryResult<RawGroupDetails> =>
  useQuery({
    queryKey: caseStudyKeys.group(assignmentId),
    queryFn: () => caseStudyApi.viewGroupDetails(assignmentId),
    enabled,
    // Open the case study → always hit viewGroupDetails fresh on entry (not the 15s-stale
    // cache), in addition to the targeted refetch()/websocket-driven refreshes.
    staleTime: 0,
    refetchOnMount: 'always',
    // No recurring poll — refreshed via refetch() at targeted points + websocket events.
    refetchIntervalInBackground: false,
    // #29: no global error popup. This query is re-fetched constantly (the 5s/15s polls, focus,
    // reconnect, foreground), so a single transient failure — e.g. a request cut off as the app is
    // minimized — popped "Something went wrong" over a screen that already had good data. React
    // Query keeps the last data on a failed refetch, and the screen shows an inline ErrorState with
    // Retry whenever there is NO data to fall back on.
    meta: { silent: true },
  });
