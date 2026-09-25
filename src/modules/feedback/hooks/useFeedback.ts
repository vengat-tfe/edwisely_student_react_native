// Server-state hooks for Feedback (TanStack Query) — the paged/searchable list, the
// semester hub, one campaign's form, and the draft-save / submit mutations. Local editing
// state (the answer drafts) lives in the Response screen.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { FB_PAGE_SIZE } from '../data';
import { feedbackApi } from '../services/feedbackApi';
import type { FeedbackAnswerPayload, FeedbackListData } from '../types';

const ROOT = ['feedback'] as const;

export const feedbackKeys = {
  root: ROOT,
  lists: [...ROOT, 'list'] as const,
  list: (search: string) => [...ROOT, 'list', search] as const,
  hub: (feedbackId: string) => [...ROOT, 'hub', feedbackId] as const,
  form: (feedbackId: string, csmId: number | null) =>
    [...ROOT, 'form', feedbackId, csmId ?? 'flat'] as const,
};

/** getMyFeedbacks, paged server-side (infinite scroll), scoped to the active search. The
 *  server sorts actionable-first and aggregates status_counts over the whole set. */
export const useFeedbackList = (search: string) =>
  useInfiniteQuery({
    queryKey: feedbackKeys.list(search),
    initialPageParam: 1,
    queryFn: ({ pageParam }): Promise<FeedbackListData> =>
      feedbackApi.getMyFeedbacks(pageParam, FB_PAGE_SIZE, search),
    getNextPageParam: (last) => (last?.has_more ? (last.page ?? 1) + 1 : undefined),
    staleTime: 0,
  });

/** The subjects a semester (Subject) campaign asks this student about. Errors render inline
 *  (the backend's refusal text — not started / closed / not assigned), so no popup. */
export const useSemesterHub = (feedbackId: string, enabled = true) =>
  useQuery({
    queryKey: feedbackKeys.hub(feedbackId),
    queryFn: () => feedbackApi.getMySubjectsToAnswer(feedbackId),
    enabled,
    staleTime: 0,
    refetchOnMount: 'always',
    meta: { silent: true },
  });

/** One campaign (or one subject of it) — questions at the pinned version + saved answers.
 *  Never refetched behind the student's back mid-edit (no focus/reconnect refetch). */
export const useFeedbackForm = (feedbackId: string, csmId: number | null) =>
  useQuery({
    queryKey: feedbackKeys.form(feedbackId, csmId),
    queryFn: () =>
      csmId != null
        ? feedbackApi.getSubjectQuestionsToAnswer(feedbackId, csmId)
        : feedbackApi.getFeedbackToAnswer(feedbackId),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    meta: { silent: true },
  });

export const useFeedbackMutations = (feedbackId: string, csmId: number | null) => {
  const qc = useQueryClient();

  /** Draft save — errors are surfaced by the screen (once per payload), not the popup. */
  const saveDraft = useMutation({
    mutationFn: (answers: FeedbackAnswerPayload[]) =>
      feedbackApi.saveAnswers(feedbackId, csmId, answers),
    meta: { silent: true },
  });

  /** Submit — a 422 incomplete refusal is a FeedbackValidationError the form highlights;
   *  anything else the screen alerts itself. Re-syncs the list, hub and this form. */
  const submit = useMutation({
    mutationFn: (answers: FeedbackAnswerPayload[]) =>
      feedbackApi.submit(feedbackId, csmId, answers),
    meta: { silent: true },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: feedbackKeys.lists }),
        csmId != null
          ? qc.invalidateQueries({ queryKey: feedbackKeys.hub(feedbackId) })
          : Promise.resolve(),
      ]);
    },
  });

  return { saveDraft, submit };
};
