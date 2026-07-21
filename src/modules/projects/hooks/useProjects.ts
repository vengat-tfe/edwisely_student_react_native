// Server-state hooks for Projects (TanStack Query) — list, detail (merged with
// invitations + nominations), pool, students, plus mutations that invalidate the
// relevant queries on success. Client/UI state lives in the per-screen containers.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@core/api';

import { selectAuthProfile } from '@modules/auth';
import { useAppSelector } from '@store/hooks';

import {
  adaptDetails,
  adaptFaculties,
  adaptListItem,
  adaptNominationMentor,
  adaptPendingInvite,
  adaptPoolItem,
  adaptRejectedInvites,
  adaptStudents,
} from '../data/adapters';
import { isGroupP, mentorMode, prDerive } from '../data/projects';
import { projectsApi } from '../services/projectsApi';
import type { Classmate, FacultyDir, Mentor, MentorPoolItem, Project, ProjFile } from '../types';

const ROOT = ['projects'] as const;
export const projectKeys = {
  root: ROOT,
  list: [...ROOT, 'list'] as const,
  detail: (id: string) => [...ROOT, 'detail', id] as const,
  students: (id: string) => [...ROOT, 'students', id] as const,
  pool: (id: string) => [...ROOT, 'pool', id] as const,
  faculties: [...ROOT, 'faculties'] as const,
};

/** Faculty directory (same-/other-dept) for the Mentor Sheet "College" tab. */
export const useFaculties = (enabled: boolean) =>
  useQuery({
    queryKey: projectKeys.faculties,
    enabled,
    queryFn: async (): Promise<FacultyDir[]> => adaptFaculties(await projectsApi.getFaculties()),
  });

export const useProjectsList = () =>
  useQuery({
    queryKey: projectKeys.list,
    // The dashboard must always reflect live get_my_projects data — never a stale
    // cached list. Treat the data as immediately stale and always refetch on mount so
    // every entry into the List screen hits the API (the screen also refetches on
    // focus + pull-to-refresh).
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async (): Promise<Project[]> => (await projectsApi.list()).map(adaptListItem),
  });

/** Count of projects needing action (open step or pending group invite). */
export const useProjectsNeedCount = (): number => {
  const { data } = useProjectsList();
  if (!data) return 0;
  // Mirrors the List hero + Active filter — every non-closed project.
  return data.filter((p: Project) => prDerive(p) !== 'closed').length;
};

export const useProjectDetail = (id: string | null) => {
  const profile = useAppSelector(selectAuthProfile);
  const uid = profile?.user_id ?? 0;
  return useQuery({
    queryKey: id ? projectKeys.detail(id) : [...ROOT, 'detail', 'none'],
    enabled: !!id,
    // Always re-fetch get_project_details when a project is (re)opened, rather than
    // serving the 30s-fresh global cache — detail should reflect the latest state.
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async (): Promise<Project> => {
      const pid = id as string;
      const [raw, inv] = await Promise.all([
        projectsApi.details(pid),
        projectsApi.invitations(pid).catch(() => ({ received: [], sent: [] })),
      ]);
      if (!raw)
        throw new ApiError({ kind: 'notFound', status: 404, messageKey: 'errors.notFound' });
      const p = adaptDetails(raw, uid);
      p.pendingInvite = adaptPendingInvite(inv.received);
      p.rejectedInvites = adaptRejectedInvites(inv.sent);
      // get_nominations is the mentor source ONLY for individual Student-Sourced projects.
      // Fetch it lazily (after details reveal mentoring_type) so it never fires for
      // Pool-and-Limits / faculty-mapped projects — where it 400s and the result is unused.
      if (!isGroupP(p) && mentorMode(p) === 'student-sourced' && !p.soloMentor) {
        const noms = await projectsApi.nominations(pid).catch(() => []);
        p.soloMentor = adaptNominationMentor(noms);
      }
      return p;
    },
  });
};

export const useStudentList = (id: string | null, enabled: boolean) =>
  useQuery({
    queryKey: id ? projectKeys.students(id) : [...ROOT, 'students', 'none'],
    enabled: !!id && enabled,
    queryFn: async (): Promise<Classmate[]> =>
      adaptStudents(await projectsApi.studentList(id as string)),
  });

export const useMentorPool = (id: string | null, enabled: boolean) =>
  useQuery({
    queryKey: id ? projectKeys.pool(id) : [...ROOT, 'pool', 'none'],
    enabled: !!id && enabled,
    queryFn: async (): Promise<MentorPoolItem[]> =>
      (await projectsApi.mentorPool(id as string)).mentors.map(adaptPoolItem),
  });

/** Mutations for the open project. Each invalidates ONLY the queries it actually
 *  changes — so get_my_projects (the list) is refetched only after a submit, not on
 *  every mentor/group action. */
export const useProjectActions = (projectId: string | null) => {
  const qc = useQueryClient();
  const pid = (): string => projectId as string;

  const kDetail = projectId ? projectKeys.detail(projectId) : [...ROOT, 'detail', 'none'];
  const kStudents = projectId ? projectKeys.students(projectId) : [...ROOT, 'students', 'none'];
  const kPool = projectId ? projectKeys.pool(projectId) : [...ROOT, 'pool', 'none'];
  const kList = projectKeys.list;
  const invalidate =
    (...keys: (readonly unknown[])[]) =>
    (): Promise<unknown> =>
      Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));

  const submit = useMutation({
    mutationFn: (v: { checkpointId: string; title: string; abstract: string; files: ProjFile[] }) =>
      projectsApi.submitCheckpoint({ projectId: pid(), ...v }),
    onSuccess: invalidate(kDetail, kList), // step state + list progress/marks
  });
  const createGroup = useMutation({
    mutationFn: (v: { studentIds: number[]; teamName: string }) =>
      projectsApi.createGroup(pid(), v.studentIds, v.teamName),
    onSuccess: invalidate(kDetail, kStudents), // group + roster statuses
    // The form sheet surfaces this error itself (native alert, above the open modal),
    // so skip the global popup — it would render behind the sheet and never be seen.
    meta: { silent: true },
  });
  const sendInvitation = useMutation({
    mutationFn: (studentIds: number[]) => projectsApi.sendInvitation(pid(), studentIds),
    onSuccess: invalidate(kDetail, kStudents),
    // The invite sheet shows this error itself (native alert above the modal).
    meta: { silent: true },
  });
  const respondInvite = useMutation({
    mutationFn: (v: {
      invitationId: number | string;
      action: 'accept' | 'decline';
      /** Optional decline reason the student typed — forwarded to the backend. */
      note?: string;
    }) => projectsApi.respondToInvitation(pid(), v.invitationId, v.action, v.note),
    onSuccess: invalidate(kDetail, kStudents),
  });
  const exitGroup = useMutation({
    mutationFn: () => projectsApi.exitGroup(pid()),
    onSuccess: invalidate(kDetail, kStudents),
  });
  const claimMentor = useMutation({
    mutationFn: (mentorId: number | string) => projectsApi.claimMentor(pid(), mentorId),
    onSuccess: invalidate(kDetail, kPool), // mentor + pool capacity
  });
  const changeMentor = useMutation({
    mutationFn: (mentorId: number | string) => projectsApi.changeMentor(pid(), mentorId),
    onSuccess: invalidate(kDetail, kPool),
  });
  const nominateMentor = useMutation({
    mutationFn: (v: { mentorName: string; mentorEmail: string; contextNote: string }) =>
      projectsApi.nominateMentor({ projectId: pid(), ...v }),
    // Optimistically show the requested mentor with a "Pending" badge immediately, so
    // the student never sees "No mentor yet" straight after sending a request (the
    // confirmation toast alone isn't a persistent indication). Mirrors the prototype's
    // applyMentor. The refetch in onSuccess then reconciles with get_nominations, which
    // should return this pending record; if the request fails we roll the card back.
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: kDetail });
      const prevData = qc.getQueryData<Project>(kDetail);
      qc.setQueryData<Project>(kDetail, (prev: Project | undefined) => {
        if (!prev) return prev;
        const pending: Mentor = {
          name: v.mentorName || 'Nominated mentor',
          role: 'Nominated mentor',
          email: v.mentorEmail,
          source: 'external',
          status: 'pending',
        };
        if (isGroupP(prev)) {
          return prev.myGroup ? { ...prev, myGroup: { ...prev.myGroup, mentor: pending } } : prev;
        }
        return { ...prev, soloMentor: pending };
      });
      return { prevData };
    },
    onError: (_e, _v, ctx) => {
      const prevData = (ctx as { prevData?: Project } | undefined)?.prevData;
      if (prevData) qc.setQueryData(kDetail, prevData);
    },
    onSuccess: invalidate(kDetail), // reconcile with get_nominations
  });
  const removeMentor = useMutation({
    mutationFn: () => projectsApi.removeMentor(pid()),
    onSuccess: invalidate(kDetail, kPool), // clears the mentor + frees a pool slot
  });

  return {
    submit,
    createGroup,
    sendInvitation,
    respondInvite,
    exitGroup,
    claimMentor,
    changeMentor,
    nominateMentor,
    removeMentor,
  };
};
