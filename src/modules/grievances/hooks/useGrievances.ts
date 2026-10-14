// Server state (TanStack Query) for grievances. Reads are `meta.silent` so screens render
// inline loading / error states; every ACTION runs through the global blocking loader and
// reports success via toast / failure via alert (CLAUDE.md → shared global overlays).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isOfflineError } from '@core/api';
import { showAlert, showToast, withLoader } from '@core/utils';

import { apiErrorMessage, grievanceApi } from '../services/grievanceApi';
import type { Grievance, GrievanceConfig, GrievanceDraft } from '../types';

export const grievanceKeys = {
  all: ['grievances'] as const,
  config: () => [...grievanceKeys.all, 'config'] as const,
  list: () => [...grievanceKeys.all, 'list'] as const,
};

const OFF: GrievanceConfig = { enabled: false, showProgress: false };

/** The backend decides which colleges have grievances and which optional UI is on.
 *  `undefined` while checking. A failed check counts as "off" (same as the web app). */
export const useGrievanceConfig = (): GrievanceConfig | undefined => {
  const q = useQuery({
    queryKey: grievanceKeys.config(),
    queryFn: () => grievanceApi.config().catch(() => OFF),
    staleTime: 10 * 60_000,
    meta: { silent: true },
  });
  return q.data;
};

/** The student's grievances (newest first, as the server sends them). */
export const useGrievances = (enabled = true) =>
  useQuery({
    queryKey: grievanceKeys.list(),
    queryFn: grievanceApi.list,
    enabled,
    meta: { silent: true },
  });

type Op<A extends unknown[]> = (...args: A) => Promise<Grievance>;

export const useGrievanceActions = () => {
  const qc = useQueryClient();

  const replace = (updated: Grievance): void => {
    qc.setQueryData<Grievance[]>(grievanceKeys.list(), (all) =>
      (all ?? []).map((g) => (g.id === updated.id ? updated : g)),
    );
  };

  // Runs one action behind the blocking loader. Resolves true on success.
  const run = async (
    label: string,
    op: () => Promise<Grievance>,
    success: string,
  ): Promise<boolean> => {
    try {
      replace(await withLoader(label, op));
      showToast(success);
      return true;
    } catch (err) {
      // Offline is already alerted by the api layer.
      if (!isOfflineError(err)) {
        showAlert(apiErrorMessage(err, 'Something went wrong. Please try again.'));
      }
      return false;
    }
  };

  const submit = useMutation<Grievance, unknown, GrievanceDraft>({
    mutationFn: grievanceApi.submit,
    meta: { silent: true },
  });

  const bind =
    <A extends unknown[]>(label: string, op: Op<A>, success: string) =>
    (...args: A): Promise<boolean> =>
      run(label, () => op(...args), success);

  return {
    /** Resolves the created grievance's id, or null when it failed (already alerted). */
    submit: async (draft: GrievanceDraft): Promise<string | null> => {
      try {
        const created = await withLoader('Submitting…', () => submit.mutateAsync(draft));
        qc.setQueryData<Grievance[]>(grievanceKeys.list(), (all) => [created, ...(all ?? [])]);
        return created.id;
      } catch (err) {
        if (!isOfflineError(err)) {
          showAlert(apiErrorMessage(err, 'Couldn’t submit your grievance. Please try again.'));
        }
        return null;
      }
    },
    reply: bind('Sending…', grievanceApi.reply, 'Reply sent'),
    confirm: bind('Closing…', grievanceApi.confirm, 'Thanks — grievance closed'),
    reopen: bind('Reopening…', grievanceApi.reopen, 'Grievance reopened'),
    escalate: (id: string, toLabel: string, note: string): Promise<boolean> =>
      run('Escalating…', () => grievanceApi.escalate(id, note), `Escalated to the ${toLabel}`),
    withdraw: bind('Withdrawing…', grievanceApi.withdraw, 'Grievance withdrawn'),
  };
};
