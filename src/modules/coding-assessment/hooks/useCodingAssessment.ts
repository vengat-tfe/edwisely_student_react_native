// Server state via TanStack Query (NEVER Redux). Query keys are colocated.
import { useQuery } from '@tanstack/react-query';

import type { CodingTest, CodingTestItem } from '../types';
import { codingAssessmentApi } from '../services/codingAssessmentApi';

export const codingAssessmentKeys = {
  all: ['coding-assessment'] as const,
  list: () => [...codingAssessmentKeys.all, 'list'] as const,
  detail: (id: string) => [...codingAssessmentKeys.all, 'detail', id] as const,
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
  });
