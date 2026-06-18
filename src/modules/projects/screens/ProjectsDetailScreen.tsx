// Detail screen — project overview plus every bottom-sheet/modal it can open
// (form group, decline/leave, mentor select, mentor log). Owns the detail query and
// all mutations for the open project; pushes Submit/Feedback.
import { useState } from 'react';
import { View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { showToast } from '@core/utils';

import { mentorMode, mentorOf } from '../data/projects';
import {
  useFaculties,
  useMentorPool,
  useProjectActions,
  useProjectDetail,
  useStudentList,
} from '../hooks/useProjects';
import { T } from '../theme';
import type { Classmate, Mentor, ProjectsStackParamList } from '../types';
import { DetailView } from './DetailView';
import { ConfirmSheet, DeclineSheet, GroupModal, MentorLogSheet, MentorSheet } from './sheets';
import { Centered, useProjectsStatusBar } from './shared';

type Nav = NativeStackNavigationProp<ProjectsStackParamList, 'ProjectsDetail'>;

export const ProjectsDetailScreen = (): JSX.Element => {
  const navigation = useNavigation<Nav>();
  const { projectId } = useRoute<RouteProp<ProjectsStackParamList, 'ProjectsDetail'>>().params;
  useProjectsStatusBar(false); // light icons over the plum hero

  const [groupOpen, setGroupOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [mentorOpen, setMentorOpen] = useState(false);
  const [mentorLogOpen, setMentorLogOpen] = useState(false);

  const detailQuery = useProjectDetail(projectId);
  const studentsQuery = useStudentList(projectId, groupOpen);
  const poolQuery = useMentorPool(projectId, mentorOpen);
  const facultiesQuery = useFaculties(mentorOpen); // College tab directory
  const actions = useProjectActions(projectId);

  const p = detailQuery.data ?? null;

  // ── mentor selection routing (claim/change pool, or nominate college/external) ──
  const chooseMentor = (m: Mentor | null): void => {
    if (!p) return;
    if (!m) {
      // Remove the assigned mentor (Pool & Limits projects only).
      void actions.removeMentor
        .mutateAsync()
        .then(() => showToast('Mentor removed'))
        .catch(() => undefined);
      return;
    }
    if (m.source === 'pool') {
      if (!m.poolId) {
        showToast('This mentor is unavailable');
        return;
      }
      const isChange = !!mentorOf(p);
      const fn = isChange ? actions.changeMentor : actions.claimMentor;
      void fn
        .mutateAsync(m.poolId)
        .then(() => showToast(isChange ? 'Mentor updated' : 'Mentor slot claimed'))
        .catch(() => undefined);
    } else {
      void actions.nominateMentor
        .mutateAsync({
          mentorName: m.name,
          mentorEmail: m.email ?? '',
          contextNote: m.affiliation || m.role || 'Mentor nomination',
        })
        .then(() => showToast('Mentor sent for approval'))
        .catch(() => undefined);
    }
  };

  if (detailQuery.isLoading && !p) return <Centered loading />;
  if (!p) return <Centered error={detailQuery.error} onRetry={() => void detailQuery.refetch()} />;

  return (
    <View style={{ flex: 1, backgroundColor: T.bg }}>
      <DetailView
        p={p}
        onBack={() => navigation.goBack()}
        onSubmitStep={(sid) => navigation.navigate('ProjectsSubmit', { projectId, stepId: sid })}
        onFeedback={(sid) => navigation.navigate('ProjectsFeedback', { projectId, stepId: sid })}
        onFormGroup={() => setGroupOpen(true)}
        onChooseMentor={() => setMentorOpen(true)}
        onOpenMentorLog={() => setMentorLogOpen(true)}
        onAcceptInvite={() => {
          const invId = p.pendingInvite?.invitationId;
          if (invId == null) {
            showToast('Invitation unavailable');
            return;
          }
          void actions.respondInvite
            .mutateAsync({ invitationId: invId, action: 'accept' })
            .then(() => showToast('Joined group'))
            .catch(() => undefined);
        }}
        onDeclineInvite={() => setDeclineOpen(true)}
        onLeaveGroup={() => setLeaveOpen(true)}
      />

      {groupOpen ? (
        <GroupModal
          project={p}
          students={studentsQuery.data ?? []}
          onClose={() => setGroupOpen(false)}
          onForm={(members: Classmate[]) => {
            const ids = members.map((m) => m.id).filter((x): x is number => typeof x === 'number');
            void actions.createGroup
              .mutateAsync(ids)
              .then(() => {
                setGroupOpen(false);
                showToast(`Group formed · ${ids.length} invite${ids.length > 1 ? 's' : ''} sent`);
              })
              .catch(() => undefined);
          }}
        />
      ) : null}

      {declineOpen ? (
        <DeclineSheet
          project={p}
          onClose={() => setDeclineOpen(false)}
          onConfirm={() => {
            const invId = p.pendingInvite?.invitationId;
            if (invId == null) {
              setDeclineOpen(false);
              showToast('Invitation unavailable');
              return;
            }
            void actions.respondInvite
              .mutateAsync({ invitationId: invId, action: 'decline' })
              .then(() => {
                setDeclineOpen(false);
                showToast('Invite declined');
              })
              .catch(() => undefined);
          }}
        />
      ) : null}

      {leaveOpen ? (
        <ConfirmSheet
          title="Leave this group?"
          body="You'll be removed from the team for this project. You can form or join another group while the window is open."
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
      ) : null}

      {mentorOpen ? (
        <MentorSheet
          project={p}
          current={mentorOf(p)}
          pool={poolQuery.data ?? []}
          faculties={facultiesQuery.data ?? []}
          mode={mentorMode(p)}
          onClose={() => setMentorOpen(false)}
          onChoose={chooseMentor}
        />
      ) : null}

      {mentorLogOpen ? (
        <MentorLogSheet
          log={p.myGroup?.mentorLog ?? p.mentorLog ?? []}
          onClose={() => setMentorLogOpen(false)}
        />
      ) : null}
    </View>
  );
};
