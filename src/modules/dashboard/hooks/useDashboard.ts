// Server state for the dashboard Home via TanStack Query (currently backed by the
// 🔧 FAKE dashboardApi — swap the service bodies for real endpoints later; this hook
// and the screens don't change).
import { useQuery } from '@tanstack/react-query';

import { dashboardApi } from '../services/dashboardApi';

export const dashboardKeys = {
  home: ['dashboard', 'home'] as const,
};

export const useHome = () =>
  useQuery({ queryKey: dashboardKeys.home, queryFn: dashboardApi.getHome });
