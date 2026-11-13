// Self-learning — server state (TanStack Query) over selfLearnApi. Cadences follow the web
// (handoff §18): summary cached 30 s, path re-polled every 30 s while anything is being
// evaluated, a result re-polled every 30 s for up to 5 min until it's released.
// ⚠️ Explicit UseQueryResult/return types — see useCourseOverview.ts.
import { useCallback, useRef } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { SLContentPayload, SLPath, SLResult, SLSummary } from '../selflearn/types';
import { selfLearnApi } from '../services/selfLearnApi';

import { courseKeys } from './useCourseOverview';

export const selfLearnKeys = {
  all: [...courseKeys.all, 'selfLearn'] as const,
  summary: (csmId: number) => [...courseKeys.all, 'selfLearn', 'summary', csmId] as const,
  path: (csmId: number) => [...courseKeys.all, 'selfLearn', 'path', csmId] as const,
  content: (blockId: number) => [...courseKeys.all, 'selfLearn', 'content', blockId] as const,
  result: (attemptId: number) => [...courseKeys.all, 'selfLearn', 'result', attemptId] as const,
};

const POLL_MS = 30_000;
const RESULT_POLL_CAP_MS = 5 * 60_000;
/** Presigned links last 1 h (§20 #18) — refresh a little before that. */
export const LINK_REFRESH_MS = 50 * 60_000;

/** Course page entry points (header chip, Overview card, Study banner). */
export const useSelfLearnSummary = (csmId: number, enabled = true): UseQueryResult<SLSummary> =>
  useQuery({
    queryKey: selfLearnKeys.summary(csmId),
    queryFn: () => selfLearnApi.getSummary(csmId),
    enabled,
    staleTime: 30_000,
    // An entry card that fails just stays hidden (web behaviour) — no popup on the course page.
    meta: { silent: true },
  });

const anyEvaluating = (path: SLPath | null | undefined): boolean =>
  !!path?.parts.some((p) =>
    p.blocks.some((b) => b.progress.pending_evaluation || b.progress.evaluation_failed),
  );

export const useSelfLearnPath = (csmId: number): UseQueryResult<SLPath | null> =>
  useQuery({
    queryKey: selfLearnKeys.path(csmId),
    queryFn: () => selfLearnApi.getPath(csmId),
    staleTime: 0,
    refetchInterval: (q) => (anyEvaluating(q.state.data) ? POLL_MS : false),
    meta: { silent: true },
  });

export const useSLContent = (blockId: number | null): UseQueryResult<SLContentPayload> =>
  useQuery({
    queryKey: selfLearnKeys.content(blockId ?? 0),
    queryFn: () => selfLearnApi.getContent(blockId as number),
    enabled: blockId != null,
    // Presigned URLs expire in 1 h — always refetch on open, and again while a player stays open.
    staleTime: 0,
    refetchInterval: LINK_REFRESH_MS,
    gcTime: 10 * 60_000,
    meta: { silent: true },
  });

export const useSLResult = (
  attemptId: number | null,
): UseQueryResult<SLResult> & {
  polling: boolean;
} => {
  const startedRef = useRef<number>(Date.now());
  const lastIdRef = useRef<number | null>(null);
  if (lastIdRef.current !== attemptId) {
    lastIdRef.current = attemptId;
    startedRef.current = Date.now();
  }
  const shouldPoll = (r: SLResult | undefined): boolean =>
    !!r &&
    !r.released &&
    ['pending', 'partial', 'failed'].includes(r.eval_status) &&
    Date.now() - startedRef.current < RESULT_POLL_CAP_MS;
  const q = useQuery({
    queryKey: selfLearnKeys.result(attemptId ?? 0),
    queryFn: () => selfLearnApi.getResult(attemptId as number),
    enabled: attemptId != null,
    staleTime: 0,
    refetchInterval: (query) => (shouldPoll(query.state.data) ? POLL_MS : false),
    meta: { silent: true },
  });
  return Object.assign(q, { polling: shouldPoll(q.data) });
};

export interface SLFlowActions {
  moveOn: UseMutationResult<SLPath, Error, number>;
  requestReview: UseMutationResult<SLPath, Error, { partId: number; note?: string }>;
  reviewDone: UseMutationResult<SLPath, Error, { partId: number; topicId: number }>;
  /** Re-read the path (after a submit / content completion) and drop the course-page summary. */
  refreshPath: () => Promise<SLPath | null | undefined>;
}

/** The five flow actions return the recomputed path — use it directly (handoff §14.5). */
export const useSLFlowActions = (csmId: number): SLFlowActions => {
  const qc = useQueryClient();
  const apply = useCallback(
    (path: SLPath) => {
      qc.setQueryData(selfLearnKeys.path(csmId), path);
      void qc.invalidateQueries({ queryKey: selfLearnKeys.summary(csmId) });
    },
    [qc, csmId],
  );
  const moveOn = useMutation({
    mutationFn: (partId: number) => selfLearnApi.moveOn(partId),
    onSuccess: apply,
  });
  const requestReview = useMutation({
    mutationFn: (v: { partId: number; note?: string }) =>
      selfLearnApi.requestReview(v.partId, v.note),
    onSuccess: apply,
  });
  const reviewDone = useMutation({
    mutationFn: (v: { partId: number; topicId: number }) =>
      selfLearnApi.reviewDone(v.partId, v.topicId),
    onSuccess: apply,
  });
  const refreshPath = useCallback(async () => {
    void qc.invalidateQueries({ queryKey: selfLearnKeys.summary(csmId) });
    await qc.invalidateQueries({ queryKey: selfLearnKeys.path(csmId) });
    return qc.getQueryData<SLPath | null>(selfLearnKeys.path(csmId));
  }, [qc, csmId]);
  return { moveOn, requestReview, reviewDone, refreshPath };
};
