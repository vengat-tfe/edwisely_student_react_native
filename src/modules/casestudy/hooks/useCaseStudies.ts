// Server state for the Case Study module.
//  • useAssignmentDetail  — one-shot read for the launch tile (studentViewCaseStudies)
//  • useGroupDetails      — the polled (15s) source of truth that drives the whole
//                           flow (viewGroupDetails). refetch() forces an immediate
//                           poll and resets the interval timer.
import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { adaptStudentView } from '../data/adapters';
import { caseStudyApi, type RawActivity, type RawGroupDetails } from '../services/caseStudyApi';
import type { CaseItem } from '../types';

export const POLL_MS = 15_000;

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

export const useAssignmentDetail = (assignmentId: number): UseQueryResult<CaseItem[]> =>
  useQuery({
    queryKey: caseStudyKeys.detail(assignmentId),
    queryFn: async (): Promise<CaseItem[]> =>
      adaptStudentView(await caseStudyApi.assignmentDetail(assignmentId)),
  });

export const useGroupDetails = (
  assignmentId: number,
  enabled: boolean,
  polling: boolean,
): UseQueryResult<RawGroupDetails> =>
  useQuery({
    queryKey: caseStudyKeys.group(assignmentId),
    queryFn: () => caseStudyApi.viewGroupDetails(assignmentId),
    enabled,
    refetchInterval: polling ? POLL_MS : false,
    refetchIntervalInBackground: false,
  });
