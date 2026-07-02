// Server state via TanStack Query — reads are useQuery, writes are useMutation.
// Same shape as src/modules/sample/hooks/useSample.ts. Query keys are colocated.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { stuCuriosityAssessmentApi } from '../services/stuCuriosityAssessmentApi';
import type { AskQuestionInput, SubmitAttemptInput } from '../types';

export const stuCuriosityAssessmentKeys = {
  all: ['stuCuriosityAssessment'] as const,
  inbox: () => [...stuCuriosityAssessmentKeys.all, 'inbox'] as const,
  detail: (id: string) => [...stuCuriosityAssessmentKeys.all, 'detail', id] as const,
  results: (id: string) => [...stuCuriosityAssessmentKeys.all, 'results', id] as const,
};

export const useCuriosityInbox = () =>
  useQuery({
    queryKey: stuCuriosityAssessmentKeys.inbox(),
    queryFn: stuCuriosityAssessmentApi.listInbox,
  });

export const useCuriosityAssessment = (id: string) =>
  useQuery({
    queryKey: stuCuriosityAssessmentKeys.detail(id),
    queryFn: () => stuCuriosityAssessmentApi.getAssessment(id),
    enabled: Boolean(id),
  });

export const useAskQuestion = () =>
  useMutation({
    mutationFn: (input: AskQuestionInput) => stuCuriosityAssessmentApi.askQuestion(input),
  });

/** Finalizes the attempt; invalidates the inbox so its "results ready" tile appears. */
export const useSubmitAttempt = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SubmitAttemptInput) => stuCuriosityAssessmentApi.submitAttempt(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: stuCuriosityAssessmentKeys.inbox() });
    },
  });
};

export const useCuriosityResults = (id: string) =>
  useQuery({
    queryKey: stuCuriosityAssessmentKeys.results(id),
    queryFn: () => stuCuriosityAssessmentApi.getResults(id),
    enabled: Boolean(id),
  });
