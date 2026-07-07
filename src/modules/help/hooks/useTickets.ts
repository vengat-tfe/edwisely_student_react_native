// TanStack Query hooks for the Freshdesk-backed Help Center. Server state only —
// list / detail / create / reply / close. Errors are `meta.silent` so the screens
// render inline states instead of the global error popup.
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type UseQueryResult,
} from '@tanstack/react-query';

import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import type { HelpTicket, RaiseTicketDraft } from '../types';
import { FreshdeskError, freshdesk, isHelpdeskConfigured } from '../services/freshdesk';
import { htmlBodyFrom, mapTicketDetail, mapTicketListItem } from '../services/mapFreshdesk';

/** Colocated query keys. Email scopes the list to the current requester. */
export const qk = {
  all: ['help'] as const,
  tickets: (email: string) => ['help', 'tickets', email] as const,
  ticket: (numericId: number) => ['help', 'ticket', numericId] as const,
};

export interface RequesterIdentity {
  email: string;
  name: string;
}

/** Freshdesk requester = logged-in student (email-based identity, v1). The
 *  Student auth profile is FLAT — top-level `email` + `name` (unlike Faculty's
 *  nested basic_details). */
export const useRequesterIdentity = (): RequesterIdentity => {
  const profile = useAppSelector(selectAuthProfile);
  return {
    // Trim a stray trailing newline/space in the stored profile email — Freshdesk
    // 400s ("no contact matching the given email") on an inexact match, and the
    // encoded value showed a trailing %0A (\n).
    email: (profile?.email ?? '').trim(),
    name: (profile?.name ?? '').trim(),
  };
};

/** Ticket list (infinite, 30/page, newest-updated first). The cache holds MAPPED
 * HelpTickets so create/close can patch it optimistically (Freshdesk's filtered
 * list is eventually-consistent — a just-raised ticket won't show for minutes, so
 * we inject it locally). staleTime avoids a mount refetch wiping that injection. */
export const useTicketsList = () => {
  const { email } = useRequesterIdentity();
  const enabled = isHelpdeskConfigured() && Boolean(email);
  const query = useInfiniteQuery({
    queryKey: qk.tickets(email),
    queryFn: async ({ pageParam }): Promise<HelpTicket[]> =>
      (await freshdesk.listTickets({ email, page: pageParam })).map(mapTicketListItem),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === 30 ? allPages.length + 1 : undefined,
    enabled,
    staleTime: 30_000,
    meta: { silent: true },
  });
  return {
    ...query,
    tickets: query.data?.pages.flat() ?? [],
    configured: isHelpdeskConfigured(),
    hasEmail: Boolean(email),
  };
};

/** Single ticket + conversation thread. `refetchInterval` powers the chat view. */
export const useTicketDetail = (
  numericId: number,
  opts?: { refetchInterval?: number },
): UseQueryResult<HelpTicket> =>
  useQuery({
    queryKey: qk.ticket(numericId),
    queryFn: async (): Promise<HelpTicket> => mapTicketDetail(await freshdesk.getTicket(numericId)),
    enabled: isHelpdeskConfigured() && numericId > 0,
    refetchInterval: opts?.refetchInterval,
    meta: { silent: true },
  });

/** Create a ticket from the Raise-a-ticket form. Returns the new HelpTicket. */
export const useCreateTicket = () => {
  const qc = useQueryClient();
  const { email, name } = useRequesterIdentity();
  return useMutation({
    mutationFn: async (draft: RaiseTicketDraft): Promise<HelpTicket> => {
      if (!email) throw new FreshdeskError('REQUESTER_UNKNOWN', 0);
      const fd = await freshdesk.createTicket({
        subject: draft.subject,
        description: draft.description,
        email,
        ...(name ? { name } : {}),
        priority: draft.priority,
        status: 2,
        tags: ['student-portal', draft.category],
      });
      return mapTicketListItem(fd);
    },
    // Freshdesk's filtered list lags, so prepend the new ticket to the cache
    // instead of refetching (a refetch would return the not-yet-indexed list).
    onSuccess: (ticket) => {
      qc.setQueryData<InfiniteData<HelpTicket[]>>(
        qk.tickets(email),
        (old: InfiniteData<HelpTicket[]> | undefined) => {
          if (!old) return { pages: [[ticket]], pageParams: [1] };
          if (old.pages[0]?.some((t) => t.numericId === ticket.numericId)) return old;
          return { ...old, pages: old.pages.map((p, i) => (i === 0 ? [ticket, ...p] : p)) };
        },
      );
    },
    meta: { silent: true },
  });
};

/** Reply to a ticket (optimistic append + rollback on failure). */
export const useReplyTicket = (numericId: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body }: { body: string }) =>
      freshdesk.replyToTicket(numericId, htmlBodyFrom(body)),
    onMutate: async ({ body }) => {
      await qc.cancelQueries({ queryKey: qk.ticket(numericId) });
      const prev = qc.getQueryData<HelpTicket>(qk.ticket(numericId));
      if (prev) {
        qc.setQueryData<HelpTicket>(qk.ticket(numericId), {
          ...prev,
          messages: [
            ...prev.messages,
            { who: 'You', when: 'Just now', body, isHtml: false, staff: false },
          ],
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.ticket(numericId), ctx.prev);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: qk.ticket(numericId) });
    },
    meta: { silent: true },
  });
};

/** Close a ticket (status 5 → resolved). */
export const useCloseTicket = (numericId: number) => {
  const qc = useQueryClient();
  const { email } = useRequesterIdentity();
  return useMutation({
    mutationFn: () => freshdesk.closeTicket(numericId),
    onSuccess: () => {
      const prev = qc.getQueryData<HelpTicket>(qk.ticket(numericId));
      if (prev) qc.setQueryData<HelpTicket>(qk.ticket(numericId), { ...prev, status: 'resolved' });
      // Patch the list cache in place (avoid a refetch that would drop optimistic rows).
      qc.setQueryData<InfiniteData<HelpTicket[]>>(
        qk.tickets(email),
        (old: InfiniteData<HelpTicket[]> | undefined) =>
          old
            ? {
                ...old,
                pages: old.pages.map((p) =>
                  p.map((t) => (t.numericId === numericId ? { ...t, status: 'resolved' } : t)),
                ),
              }
            : old,
      );
    },
    meta: { silent: true },
  });
};
