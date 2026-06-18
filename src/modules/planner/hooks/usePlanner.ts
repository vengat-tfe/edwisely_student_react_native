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
  const invGoals = (): void => void qc.invalidateQueries({ queryKey: plannerKeys.goals() });
  const invTasks = (): void => void qc.invalidateQueries({ queryKey: plannerKeys.tasks() });

  return {
    setGoal: useMutation({ mutationFn: plannerApi.setGoal, onSettled: invGoals }),
    deleteGoal: useMutation({ mutationFn: plannerApi.deleteGoal, onSettled: invGoals }),
    logGoal: useMutation({
      mutationFn: (v: { id: number; note?: string }) => plannerApi.logGoal(v.id, v.note),
      onSettled: invGoals,
    }),
    insertTask: useMutation({ mutationFn: plannerApi.insertTask, onSettled: invTasks }),
    deleteTask: useMutation({ mutationFn: plannerApi.deleteTask, onSettled: invTasks }),
    updateStatus: useMutation({
      mutationFn: (v: { id: number; status: 'completed' | 'incomplete' }) =>
        plannerApi.updateTaskStatus(v.id, v.status),
      onSettled: invTasks,
    }),
  };
};
