// Server state via TanStack Query for the Counselling / Wellbeing Cell flow.
// Own query-key root (`counselling`, not `mentoring`) — this is a separate,
// confidential subsystem and its cache shouldn't be touched by mentoring's
// own invalidations (or vice versa).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRealtimeChannel, type RealtimeEnvelope } from '@core/realtime';

import { counsellingApi } from '../services/counsellingApi';
import type {
  JoinWaitlistInput,
  RequestCounsellingInput,
  RescheduleCounsellingInput,
  SubmitPhq9Input,
} from '../types';

export const counsellingKeys = {
  all: ['counselling'] as const,
  me: () => [...counsellingKeys.all, 'me'] as const,
  counsellors: () => [...counsellingKeys.all, 'counsellors'] as const,
  slots: (counsellorId: string) => [...counsellingKeys.all, 'slots', counsellorId] as const,
  sessions: () => [...counsellingKeys.all, 'sessions'] as const,
  waitlist: () => [...counsellingKeys.all, 'waitlist'] as const,
  invite: () => [...counsellingKeys.all, 'invite'] as const,
};

// features.id 50 → the backend's "counselling" namespace.
const COUNSELLING_FEATURE_ID = 50;

// The student's own counselling room (`counselling:{env}.{college}.student.{student_id}`).
// student_id is pinned server-side, so the intent carries none. Mounted once from the
// mentoring navigator (Counselling is a tab there), like useMentoringLiveFeed. Events are
// nudges (ids + action) — each just invalidates the matching query, REST refetches.
export const useCounsellingLiveFeed = (): void => {
  const qc = useQueryClient();
  const slotsRoot = [...counsellingKeys.all, 'slots'] as const;

  useRealtimeChannel(
    { featureId: COUNSELLING_FEATURE_ID, scope: 'student' },
    {
      onEvent: (e: RealtimeEnvelope) => {
        switch (e.type) {
          case 'counselling.session':
            // Confirmed / declined / rescheduled / cancelled / completed by the counsellor.
            void qc.invalidateQueries({ queryKey: counsellingKeys.sessions() });
            void qc.invalidateQueries({ queryKey: slotsRoot });
            break;
          case 'counselling.waitlist':
            // A slot was offered / withdrawn, or the counsellor added/removed us.
            void qc.invalidateQueries({ queryKey: counsellingKeys.waitlist() });
            void qc.invalidateQueries({ queryKey: counsellingKeys.sessions() });
            break;
          case 'counselling.referral':
            void qc.invalidateQueries({ queryKey: counsellingKeys.invite() });
            break;
          case 'counselling.counsellor_changed':
            void qc.invalidateQueries({ queryKey: counsellingKeys.me() });
            void qc.invalidateQueries({ queryKey: counsellingKeys.counsellors() });
            void qc.invalidateQueries({ queryKey: slotsRoot });
            break;
          default:
            break;
        }
      },
      onGap: () => void qc.invalidateQueries({ queryKey: counsellingKeys.all }),
    },
  );
};

export const useCounsellingMe = () =>
  useQuery({ queryKey: counsellingKeys.me(), queryFn: counsellingApi.getMe });

export const useCounsellors = () =>
  useQuery({ queryKey: counsellingKeys.counsellors(), queryFn: counsellingApi.listCounsellors });

export const useCounsellorSlots = (counsellorId: string | null) =>
  useQuery({
    queryKey: counsellingKeys.slots(counsellorId ?? ''),
    queryFn: () => counsellingApi.getCounsellorSlots(counsellorId!),
    enabled: counsellorId != null,
  });

export const useCounsellingSessions = () =>
  useQuery({ queryKey: counsellingKeys.sessions(), queryFn: counsellingApi.listSessions });

export const useCounsellingWaitlist = () =>
  useQuery({ queryKey: counsellingKeys.waitlist(), queryFn: counsellingApi.listWaitlist });

// A student with no invite pending is a normal state, not a crash — render a
// friendly absence rather than the global error popup.
export const useCounsellingInvite = () =>
  useQuery({
    queryKey: counsellingKeys.invite(),
    queryFn: counsellingApi.getInvite,
    meta: { silent: true },
  });

export const useRequestCounsellingSession = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RequestCounsellingInput) => counsellingApi.requestSession(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.all }),
    // Also refetch on failure (most likely a 409 slot conflict) - CounselSlotGrid
    // owns its own slots query keyed off counsellingKeys.all, so this is what
    // drops the now-taken slot from the picker instead of leaving it selectable.
    onError: () => qc.invalidateQueries({ queryKey: counsellingKeys.all }),
    // The screen shows its own tailored "slot just got taken" message for any failure
    // here — skip the global popup so it isn't double-messaged.
    meta: { silent: true },
  });
};

export const useRescheduleCounsellingSession = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RescheduleCounsellingInput) => counsellingApi.rescheduleSession(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.all }),
    // Same as above - refetch the slot grid so a losing 409 doesn't leave the
    // now-taken slot looking pickable.
    onError: () => qc.invalidateQueries({ queryKey: counsellingKeys.all }),
    // Same as above — the screen owns the error message for this mutation.
    meta: { silent: true },
  });
};

export const useAcceptReschedule = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => counsellingApi.acceptReschedule(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.sessions() }),
  });
};

export const useCancelCounsellingSession = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      counsellingApi.cancelSession(id, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.all }),
  });
};

export const useSubmitPhq9 = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SubmitPhq9Input) => counsellingApi.submitPhq9(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.sessions() }),
  });
};

export const useJoinWaitlist = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: JoinWaitlistInput) => counsellingApi.joinWaitlist(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.waitlist() }),
  });
};

export const useLeaveWaitlist = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => counsellingApi.leaveWaitlist(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.waitlist() }),
  });
};

export const useAcceptWaitlistOffer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => counsellingApi.acceptWaitlistOffer(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.all }),
    // Refetch on failure too - a 404/409 means the offer expired, was withdrawn,
    // or its slot got taken/blocked, so the stale "Take this slot" card must go.
    onError: () => qc.invalidateQueries({ queryKey: counsellingKeys.all }),
  });
};

export const useDeclineWaitlistOffer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => counsellingApi.declineWaitlistOffer(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.waitlist() }),
  });
};

export const useDismissCounsellingInvite = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => counsellingApi.dismissInvite(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: counsellingKeys.invite() }),
  });
};
