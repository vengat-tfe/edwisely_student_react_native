// Projects orchestrator — holds all state (mirrors the prototype App). Renders the
// current view (list → detail → submit/feedback) plus the bottom-sheet modals.
// Internal back steps through views/sheets; only a list-level back leaves to the
// dashboard (intercepted via navigation `beforeRemove`, cross-platform).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { showToast } from '@core/utils';

import { buildProjects, isGroupP, MENTOR_POOL, mentorMode, mentorOf } from '../data/projects';
import { DetailView } from './DetailView';
import { FeedbackView } from './FeedbackView';
import { ListView } from './ListView';
import {
  ConfirmSheet,
  DeclineSheet,
  FilePreview,
  GroupModal,
  MentorLogSheet,
  MentorSheet,
} from './sheets';
import { SubmitView } from './SubmitView';
import type {
  Classmate,
  Mentor,
  MentorLogEntry,
  MentorPoolItem,
  ProjFile,
  Project,
  StepSub,
} from '../types';

export const ProjectsScreen = (): JSX.Element => {
  const navigation = useNavigation();

  const [projects, setProjects] = useState<Project[]>(buildProjects);
  const [openId, setOpenId] = useState<string | null>(null);
  const [submitT, setSubmitT] = useState<string | null>(null);
  const [feedbackT, setFeedbackT] = useState<string | null>(null);
  const [groupOpen, setGroupOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [mentorOpen, setMentorOpen] = useState(false);
  const [mentorLogOpen, setMentorLogOpen] = useState(false);
  const [pool, setPool] = useState<MentorPoolItem[]>(() => MENTOR_POOL.map((m) => ({ ...m })));
  const [previewFile, setPreviewFile] = useState<ProjFile | null>(null);

  const p = openId ? (projects.find((x) => x.id === openId) ?? null) : null;
  const anySheet =
    groupOpen || declineOpen || leaveOpen || mentorOpen || mentorLogOpen || !!previewFile;
  const internalActive = anySheet || !!submitT || !!feedbackT || !!openId;

  const closeSheets = useCallbackSafe(() => {
    setGroupOpen(false);
    setDeclineOpen(false);
    setLeaveOpen(false);
    setMentorOpen(false);
    setMentorLogOpen(false);
    setPreviewFile(null);
  });

  // Steps the internal view/sheet stack back; only leaves to dashboard at the list.
  useEffect(() => {
    const sub = navigation.addListener('beforeRemove', (e: { preventDefault: () => void }) => {
      if (!internalActive) return;
      e.preventDefault();
      if (previewFile) setPreviewFile(null);
      else if (anySheet) closeSheets();
      else if (submitT) setSubmitT(null);
      else if (feedbackT) setFeedbackT(null);
      else if (openId) setOpenId(null);
    });
    return sub;
  }, [navigation, internalActive, anySheet, previewFile, submitT, feedbackT, openId, closeSheets]);

  // mutations
  const setStepSub = (pid: string, sid: string, sub: Partial<StepSub>): void =>
    setProjects((L) =>
      L.map((pr) =>
        pr.id !== pid
          ? pr
          : {
              ...pr,
              steps: pr.steps.map((s) =>
                s.id !== sid ? s : { ...s, sub: { ...(s.sub ?? {}), ...sub } as StepSub },
              ),
            },
      ),
    );
  const patchProject = (pid: string, patch: Partial<Project>): void =>
    setProjects((L) => L.map((pr) => (pr.id !== pid ? pr : { ...pr, ...patch })));

  const applyMentor = (pid: string, mentor: Mentor | null): void => {
    const pr = projects.find((x) => x.id === pid);
    if (!pr) return;
    const prev = mentorOf(pr);
    const md = mentorMode(pr);
    const next: Mentor | null = mentor
      ? { ...mentor, status: md === 'student-sourced' ? 'pending' : 'confirmed' }
      : null;
    setPool((P) =>
      P.map((m) => {
        let t = m.taken;
        if (prev?.poolId === m.id) t -= 1;
        if (next?.poolId === m.id) t += 1;
        return t === m.taken ? m : { ...m, taken: Math.max(0, t) };
      }),
    );
    const action: MentorLogEntry['action'] = !mentor ? 'removed' : prev ? 'changed' : 'added';
    const entry: MentorLogEntry = {
      at: 'Just now',
      by: 'You',
      action,
      fromName: prev?.name ?? null,
      toName: mentor?.name ?? null,
    };
    setProjects((L) =>
      L.map((x) =>
        x.id !== pid
          ? x
          : isGroupP(x)
            ? {
                ...x,
                myGroup: {
                  ...(x.myGroup ?? { name: null, members: [] }),
                  mentor: next,
                  mentorLog: [entry, ...(x.myGroup?.mentorLog ?? [])],
                },
              }
            : { ...x, soloMentor: next, mentorLog: [entry, ...(x.mentorLog ?? [])] },
      ),
    );
  };

  const view = useMemo(
    () => (submitT ? 'submit' : feedbackT ? 'feedback' : openId ? 'detail' : 'list'),
    [submitT, feedbackT, openId],
  );

  let screen: JSX.Element | null = null;
  if (view === 'list') {
    screen = (
      <ListView
        projects={projects}
        onOpen={(id) => setOpenId(id)}
        onBack={() => navigation.goBack()}
      />
    );
  } else if (view === 'detail' && p) {
    screen = (
      <DetailView
        p={p}
        onBack={() => setOpenId(null)}
        onSubmitStep={(sid) => setSubmitT(sid)}
        onFeedback={(sid) => setFeedbackT(sid)}
        onFormGroup={() => setGroupOpen(true)}
        onChooseMentor={() => setMentorOpen(true)}
        onOpenMentorLog={() => setMentorLogOpen(true)}
        onAcceptInvite={() => {
          const inv = p.pendingInvite;
          if (!inv) return;
          patchProject(p.id, {
            myGroup: {
              name: `${inv.from.split(' ')[0]}'s group`,
              members: [
                { name: 'You', you: true, av: 'You', role: 'Member' },
                ...inv.members.map((m) => ({ ...m, role: 'Member' })),
              ],
            },
            pendingInvite: null,
          });
          showToast('Joined group');
        }}
        onDeclineInvite={() => setDeclineOpen(true)}
        onLeaveGroup={() => setLeaveOpen(true)}
      />
    );
  } else if (view === 'submit' && p) {
    const si = p.steps.findIndex((s) => s.id === submitT);
    const s = p.steps[si];
    if (s) {
      screen = (
        <SubmitView
          p={p}
          step={s}
          stepNo={si + 1}
          stepTotal={p.steps.length}
          onBack={() => setSubmitT(null)}
          onSubmit={({ files, text, late }) => {
            setStepSub(p.id, s.id, {
              state: 'submitted',
              files,
              text,
              late,
              submittedAt: 'just now',
            });
            setSubmitT(null);
            showToast(late ? 'Submitted (late)' : 'Step submitted');
          }}
        />
      );
    }
  } else if (view === 'feedback' && p) {
    const fi = p.steps.findIndex((s) => s.id === feedbackT);
    const s = p.steps[fi];
    if (s) {
      screen = (
        <FeedbackView
          p={p}
          step={s}
          stepNo={fi + 1}
          stepTotal={p.steps.length}
          onBack={() => setFeedbackT(null)}
          onViewFile={(f) => setPreviewFile(f)}
        />
      );
    }
  }

  return (
    <View style={{ flex: 1 }}>
      {screen}

      {groupOpen && p ? (
        <GroupModal
          project={p}
          onClose={() => setGroupOpen(false)}
          onForm={(members: Classmate[]) => {
            patchProject(p.id, {
              myGroup: {
                name: null,
                createdByMe: true,
                members: [
                  { name: 'You', you: true, av: 'You', role: 'Creator' },
                  ...members.map((m) => ({ ...m, role: 'Member', pending: true })),
                ],
              },
            });
            setGroupOpen(false);
            showToast(
              `Group formed · ${members.length} invite${members.length > 1 ? 's' : ''} sent`,
            );
          }}
        />
      ) : null}

      {declineOpen && p ? (
        <DeclineSheet
          project={p}
          onClose={() => setDeclineOpen(false)}
          onConfirm={() => {
            patchProject(p.id, { pendingInvite: null });
            setDeclineOpen(false);
            showToast('Invite declined');
          }}
        />
      ) : null}

      {leaveOpen && p ? (
        <ConfirmSheet
          title="Leave this group?"
          body="You'll be removed from the team for this project. You can form or join another group while the window is open."
          confirmLabel="Leave group"
          onClose={() => setLeaveOpen(false)}
          onConfirm={() => {
            patchProject(p.id, { myGroup: null });
            setLeaveOpen(false);
            showToast('Left group');
          }}
        />
      ) : null}

      {mentorOpen && p ? (
        <MentorSheet
          project={p}
          current={mentorOf(p)}
          pool={pool}
          mode={mentorMode(p)}
          onClose={() => setMentorOpen(false)}
          onChoose={(m) => {
            const md = mentorMode(p);
            applyMentor(p.id, m);
            showToast(
              !m
                ? 'Mentor removed'
                : md === 'student-sourced'
                  ? 'Mentor sent for approval'
                  : md === 'pool'
                    ? 'Mentor slot claimed'
                    : 'Mentor updated',
            );
          }}
        />
      ) : null}

      {mentorLogOpen && p ? (
        <MentorLogSheet
          log={p.myGroup?.mentorLog ?? p.mentorLog ?? []}
          onClose={() => setMentorLogOpen(false)}
        />
      ) : null}

      {previewFile ? (
        <FilePreview file={previewFile} onClose={() => setPreviewFile(null)} onToast={showToast} />
      ) : null}
    </View>
  );
};

// Small stable-callback helper (avoids re-adding the nav listener each render).
function useCallbackSafe(fn: () => void): () => void {
  return useCallback(fn, []); // eslint-disable-line react-hooks/exhaustive-deps
}
