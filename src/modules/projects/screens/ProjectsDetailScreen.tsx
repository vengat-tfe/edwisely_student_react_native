// Detail screen — project overview plus every bottom-sheet/modal it can open
// (form group, decline/leave, mentor select, mentor log). Owns the detail query and
// all mutations for the open project; pushes Submit/Feedback.
import { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { normalizeError } from '@core/api';
import { hideLoader, showLoader, showToast } from '@core/utils';

import { hasPendingNomination, mentorMode, mentorOf, prFmtDate } from '../data/projects';
import {
  useFaculties,
  useMentorPool,
  useProjectActions,
  useProjectDetail,
  useStudentList,
} from '../hooks/useProjects';
import { T } from '../theme';
import type {
  Classmate,
  Mentor,
  MentorAction,
  MentorLogEntry,
  PendingInvite,
  ProjectsStackParamList,
} from '../types';
import { DetailView } from './DetailView';
import { ConfirmSheet, DeclineSheet, GroupModal, MentorLogSheet, MentorSheet } from './sheets';
import { Centered, useProjectsStatusBar } from './shared';

type Nav = NativeStackNavigationProp<ProjectsStackParamList, 'ProjectsDetail'>;

/** Human-readable backend message from a thrown API error. `normalizeError` lifts the
 *  envelope's `message` into `.details` as a STRING (e.g. "Team name already taken");
 *  some paths leave an object body instead. Read either shape, else fall back — the old
 *  code only checked `details.message`, so the real reason never surfaced (PRJ_STU_035). */
const apiErrorMessage = (e: unknown, fallback: string): string => {
  const d = normalizeError(e).details;
  if (typeof d === 'string' && d.trim()) return d.trim();
  if (d && typeof d === 'object' && typeof (d as { message?: unknown }).message === 'string') {
    const m = (d as { message: string }).message.trim();
    if (m) return m;
  }
  return fallback;
};

export const ProjectsDetailScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { projectId } = useRoute<RouteProp<ProjectsStackParamList, 'ProjectsDetail'>>().params;
  useProjectsStatusBar(false); // light icons over the plum hero

  const [groupOpen, setGroupOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  // Which invitation the decline sheet is for — several can be pending at once (#89).
  const [declineTarget, setDeclineTarget] = useState<PendingInvite | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [mentorOpen, setMentorOpen] = useState(false);
  const [mentorLogOpen, setMentorLogOpen] = useState(false);
  // Mentor change log — screen-local only. It shows the mentor changes made while on
  // this Detail screen and is intentionally reset (empty) whenever the screen unmounts,
  // so re-opening the project from the List starts with an empty log. No persistence.
  const [mentorLog, setMentorLog] = useState<MentorLogEntry[]>([]);
  const pushLog = (action: MentorAction, fromName: string | null, toName: string | null): void =>
    setMentorLog((prev) => [
      // Stamp the real moment of the change, formatted like every other date in the module
      // ("23 Jul · 3:00 PM"). It used to be the literal string 'Just now', so an entry made
      // an hour ago still claimed to be current (#022).
      { at: prFmtDate(new Date().toISOString()), by: 'You', action, fromName, toName },
      ...prev,
    ]);

  const detailQuery = useProjectDetail(projectId);
  const studentsQuery = useStudentList(projectId, groupOpen || inviteOpen);
  const poolQuery = useMentorPool(projectId, mentorOpen);
  const facultiesQuery = useFaculties(mentorOpen); // College tab directory
  const actions = useProjectActions(projectId);

  const p = detailQuery.data ?? null;

  // Any in-flight group/mentor mutation → block the screen with the shared global
  // blocking loader until the API responds (and the detail refetch settles the new
  // state). Uses showLoader/hideLoader (a pure-JS absolute-fill overlay) instead of the
  // old <LoadingOverlay/> (a root RN Modal) — the Modal renders inconsistently on the
  // New Architecture and could fail to dismiss, freezing the screen after a mentor
  // claim on iOS. The Sheet hosts its own <LoaderHost/>, so this also paints above an
  // open group/invite sheet.
  const busy =
    actions.createGroup.isPending ||
    actions.sendInvitation.isPending ||
    actions.respondInvite.isPending ||
    actions.exitGroup.isPending ||
    actions.claimMentor.isPending ||
    actions.changeMentor.isPending ||
    actions.nominateMentor.isPending ||
    actions.removeMentor.isPending;

  // Drive the global loader from `busy` with balanced show/hide calls (the loader is
  // reference-counted), and always release it if the screen unmounts mid-action.
  const loaderShown = useRef(false);
  useEffect(() => {
    if (busy && !loaderShown.current) {
      loaderShown.current = true;
      showLoader('Please wait…');
    } else if (!busy && loaderShown.current) {
      loaderShown.current = false;
      hideLoader();
    }
  }, [busy]);
  useEffect(
    () => () => {
      if (loaderShown.current) {
        loaderShown.current = false;
        hideLoader();
      }
    },
    [],
  );

  // ── mentor selection routing (claim/change pool, or nominate college/external) ──
  const chooseMentor = (m: Mentor | null): void => {
    if (!p) return;
    // The mentor before this change → the "from" side of the local change-log entry.
    const prevName = mentorOf(p)?.name ?? null;
    const action: MentorAction = mentorOf(p) ? 'changed' : 'added';
    if (!m) {
      // Remove the assigned mentor (Pool & Limits projects only).
      void actions.removeMentor
        .mutateAsync()
        .then(() => {
          pushLog('removed', prevName, null);
          showToast('Mentor removed');
        })
        .catch(() => undefined);
      return;
    }
    if (m.source === 'pool') {
      if (!m.poolId) {
        showToast('This mentor is unavailable');
        return;
      }
      const isChange = action === 'changed';
      const fn = isChange ? actions.changeMentor : actions.claimMentor;
      void fn
        .mutateAsync(m.poolId)
        .then(() => {
          pushLog(action, prevName, m.name);
          showToast(isChange ? 'Mentor updated' : 'Mentor slot claimed');
        })
        .catch(() => undefined);
    } else {
      // Same guard for the External form — a mentor with a request still awaiting approval
      // can't be requested again (ISS_129; the College list already shows "Requested").
      if (
        hasPendingNomination(p, {
          name: m.name,
          email: m.email,
          collegeAccountId: m.source === 'college' ? m.poolId : undefined,
        })
      ) {
        showToast(`You've already requested ${m.name} — waiting for approval`);
        return;
      }
      void actions.nominateMentor
        .mutateAsync({
          mentorName: m.name,
          mentorEmail: m.email ?? '',
          contextNote: m.affiliation || m.role || 'Mentor nomination',
          collegeAccountId: m.source === 'college' ? m.poolId : undefined,
        })
        .then(() => {
          pushLog(action, prevName, m.name);
          showToast('Mentor sent for approval');
        })
        .catch(() => undefined);
    }
  };

  // Leave confirmation, worded for the situation (web parity, ISS_132): a creator leaving
  // before anyone accepted withdraws the pending invitations; otherwise the teammates who
  // remain are told.
  const leaveBody = ((): string => {
    const members = p?.myGroup?.members ?? [];
    const others = members.filter((m) => !m.you && !m.pending).map((m) => m.name);
    const pendingN = members.filter((m) => m.pending).length;
    const tail = ' You can form or join another group until the team locks.';
    if (others.length === 0 && pendingN > 0)
      return `Your ${pendingN === 1 ? 'pending invitation' : `${pendingN} pending invitations`} will be withdrawn and ${pendingN === 1 ? 'that classmate' : 'those classmates'} notified.${tail}`;
    if (others.length > 0) return `${others.join(', ')} will be notified that you've left.${tail}`;
    return `You'll be removed from the team for this project.${tail}`;
  })();

  if (detailQuery.isLoading && !p) return <Centered loading />;
  if (!p) return <Centered error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />;

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <DetailView
        p={p}
        mentorLog={mentorLog}
        onBack={() => navigation.goBack()}
        onSubmitStep={(sid) => navigation.navigate('ProjectsSubmit', { projectId, stepId: sid })}
        onFeedback={(sid) => navigation.navigate('ProjectsFeedback', { projectId, stepId: sid })}
        onFormGroup={() => setGroupOpen(true)}
        onInviteMore={() => setInviteOpen(true)}
        onChooseMentor={() => setMentorOpen(true)}
        onOpenMentorLog={() => setMentorLogOpen(true)}
        onAcceptInvite={(inv) => {
          const invId = inv.invitationId;
          if (invId == null) {
            showToast('Invitation unavailable');
            return;
          }
          void actions.respondInvite
            .mutateAsync({ invitationId: invId, action: 'accept' })
            .then(() => showToast('Joined group'))
            .catch(() => undefined);
        }}
        onDeclineInvite={(inv) => {
          setDeclineTarget(inv);
          setDeclineOpen(true);
        }}
        onLeaveGroup={() => setLeaveOpen(true)}
      />

      <GroupModal
        visible={groupOpen || inviteOpen}
        project={p}
        students={studentsQuery.data ?? []}
        loading={studentsQuery.isPending}
        failed={studentsQuery.isError}
        onRetry={() => void studentsQuery.refetch()}
        mode={inviteOpen ? 'invite' : 'create'}
        existingCount={p.myGroup?.members.length ?? 0}
        onClose={() => {
          setGroupOpen(false);
          setInviteOpen(false);
        }}
        onForm={(members: Classmate[], teamName: string) => {
          const ids = members.map((m) => m.id).filter((x): x is number => typeof x === 'number');
          if (inviteOpen) {
            void actions.sendInvitation
              .mutateAsync(ids)
              .then(() => {
                setInviteOpen(false);
                showToast(`${ids.length} invite${ids.length > 1 ? 's' : ''} sent`);
              })
              .catch((e) => {
                Alert.alert('Could not send invite', apiErrorMessage(e, 'Please try again.'));
              });
            return;
          }
          void actions.createGroup
            .mutateAsync({ studentIds: ids, teamName })
            .then(() => {
              setGroupOpen(false);
              showToast(`Group formed · ${ids.length} invite${ids.length > 1 ? 's' : ''} sent`);
            })
            .catch((e) => {
              // The 400 body is { message, status }; surface that message (e.g. "Team name
              // already taken" / "Student X already has a pending invitation") instead of a
              // generic retry line. Native Alert renders above the still-open form sheet.
              Alert.alert(
                'Could not form group',
                apiErrorMessage(e, 'Could not form the group. Please try again.'),
              );
            });
        }}
      />

      <DeclineSheet
        visible={declineOpen}
        invite={declineTarget}
        onClose={() => setDeclineOpen(false)}
        onConfirm={(note) => {
          const invId = declineTarget?.invitationId;
          if (invId == null) {
            setDeclineOpen(false);
            showToast('Invitation unavailable');
            return;
          }
          void actions.respondInvite
            .mutateAsync({ invitationId: invId, action: 'decline', note })
            .then(() => {
              setDeclineOpen(false);
              showToast('Invite declined');
            })
            .catch(() => undefined);
        }}
      />

      <ConfirmSheet
        visible={leaveOpen}
        title="Leave this group?"
        body={leaveBody}
        confirmLabel="Leave group"
        onClose={() => setLeaveOpen(false)}
        onConfirm={() => {
          void actions.exitGroup
            .mutateAsync()
            .then(() => {
              setLeaveOpen(false);
              showToast('Left group');
            })
            .catch(() => undefined);
        }}
      />

      <MentorSheet
        visible={mentorOpen}
        project={p}
        current={mentorOf(p)}
        pool={poolQuery.data ?? []}
        faculties={facultiesQuery.data ?? []}
        mode={mentorMode(p)}
        onClose={() => setMentorOpen(false)}
        onChoose={chooseMentor}
      />

      <MentorLogSheet
        visible={mentorLogOpen}
        log={mentorLog}
        onClose={() => setMentorLogOpen(false)}
      />
    </View>
  );
};
