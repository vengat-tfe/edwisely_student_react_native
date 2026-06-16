// Server state via TanStack Query (NEVER Redux). Query keys are colocated.
// Reads use useQuery; the save uses useMutation and invalidates the profile.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { profileApi } from '../services/profileApi';
import type { StudentProfile } from '../types';

export const profileKeys = {
  all: ['profile'] as const,
  detail: () => [...profileKeys.all, 'me'] as const,
};

export const useProfile = () =>
  useQuery({ queryKey: profileKeys.detail(), queryFn: profileApi.getProfile });

export const useSaveProfile = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StudentProfile) => profileApi.saveProfile(input),
    onSuccess: (saved) => {
      qc.setQueryData(profileKeys.detail(), saved);
      void qc.invalidateQueries({ queryKey: profileKeys.all });
    },
  });
};
