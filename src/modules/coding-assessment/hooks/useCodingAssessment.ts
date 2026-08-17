// Server state via TanStack Query (NEVER Redux). Query keys are colocated.
import { useQuery } from '@tanstack/react-query';

import type { CodingTest, CodingTestItem } from '../types';
import {
  codingAssessmentApi,
  getAssessmentResult,
  getAssessmentProblemResult,
  type AssessmentResult,
  type AssessmentProblemResult,
} from '../services/codingAssessmentApi';

export const codingAssessmentKeys = {
  all: ['coding-assessment'] as const,
  list: () => [...codingAssessmentKeys.all, 'list'] as const,
  detail: (id: string) => [...codingAssessmentKeys.all, 'detail', id] as const,
  result: (id: string) => [...codingAssessmentKeys.all, 'result', id] as const,
  problemResult: (testId: string, problemId: number) =>
    [...codingAssessmentKeys.all, 'problem-result', testId, problemId] as const,
};

export const useCodingAssessmentList = () =>
  useQuery<CodingTestItem[]>({
    queryKey: codingAssessmentKeys.list(),
    queryFn: codingAssessmentApi.list,
  });

export const useCodingAssessmentDetail = (id: string) =>
  useQuery<CodingTest>({
    queryKey: codingAssessmentKeys.detail(id),
    queryFn: () => codingAssessmentApi.detail(id),
    enabled: Boolean(id),
    retry: false,
    meta: { silent: true },
    // getTestDetails/getTestProblems (API 1+2) are reused by Test/Result/ResultProblem
    // from cache without an implicit background refetch (see MODULE_OVERVIEW.md) —
    // getTestDetails counts toward the student's attempt limit server-side, so those
    // screens re-mounting the same query must NOT silently refire it. Instructions is
    // the only screen that deliberately refreshes this query — via an explicit
    // `invalidateQueries` on focus, gated on the CACHE already holding data for this id
    // (see CodingAssessmentInstructionsScreen), not this staleTime — so a genuine
    // first-ever visit never double-calls getTestDetails, but every re-entry from
    // Activity Wall (e.g. after a faculty duration/end-time change) gets fresh data.
    staleTime: Infinity,
  });

export const useCodingAssessmentResult = (testId: string) =>
  useQuery<AssessmentResult>({
    queryKey: codingAssessmentKeys.result(testId),
    queryFn: () => getAssessmentResult(testId),
    enabled: Boolean(testId),
  });

export const useCodingAssessmentProblemResult = (testId: string, problemId: number) =>
  useQuery<AssessmentProblemResult>({
    queryKey: codingAssessmentKeys.problemResult(testId, problemId),
    queryFn: () => getAssessmentProblemResult(testId, problemId),
    enabled: Boolean(testId) && problemId > 0,
  });
