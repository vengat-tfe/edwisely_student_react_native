// Server state for My Planner (TanStack Query). Two GET queries + grouped
// mutations. Goal mutations refetch the weekly-goal data afterwards (the activity
// log is server-generated). Task mutations refetch tasks. Optimistic patches +
// toasts are handled in the screen (it has the per-action context).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { plannerApi } from '../services/plannerApi';

export const plannerKeys = {
  all: ['planner'] as const,
  goals: () => [...plannerKeys.all, 'goals'] as const,
  tasks: () => [...plannerKeys.all, 'tasks'] as const,
};

export const useWeeklyGoals = () =>
  useQuery({ queryKey: plannerKeys.goals(), queryFn: plannerApi.getWeeklyGoals });

export const useTasks = () =>
  useQuery({ queryKey: plannerKeys.tasks(), queryFn: plannerApi.getTasks });

export const usePlannerMutations = () => {
  const qc = useQueryClient();
  // RETURN the invalidation promise so the mutation stays `isPending` until the
  // refetch settles — the screen's blocking loader then covers the whole operation,
  // so the list is up to date before it hides and rapid taps can't double-fire.
  const invGoals = (): Promise<void> => qc.invalidateQueries({ queryKey: plannerKeys.goals() });
  const invTasks = (): Promise<void> => qc.invalidateQueries({ queryKey: plannerKeys.tasks() });
  // The planner shows its OWN success toast + failure alert per action, so opt out of
  // the global error popup (which would otherwise also fire with a generic message).
  const silent = { meta: { silent: true } } as const;

  return {
    setGoal: useMutation({ mutationFn: plannerApi.setGoal, onSettled: invGoals, ...silent }),
    deleteGoal: useMutation({ mutationFn: plannerApi.deleteGoal, onSettled: invGoals, ...silent }),
    logGoal: useMutation({
      mutationFn: (v: { id: number; note?: string }) => plannerApi.logGoal(v.id, v.note),
      onSettled: invGoals,
      ...silent,
    }),
    insertTask: useMutation({ mutationFn: plannerApi.insertTask, onSettled: invTasks, ...silent }),
    deleteTask: useMutation({ mutationFn: plannerApi.deleteTask, onSettled: invTasks, ...silent }),
    updateStatus: useMutation({
      mutationFn: (v: { id: number; status: 'completed' | 'incomplete' }) =>
        plannerApi.updateTaskStatus(v.id, v.status),
      onSettled: invTasks,
      ...silent,
    }),
  };
};
