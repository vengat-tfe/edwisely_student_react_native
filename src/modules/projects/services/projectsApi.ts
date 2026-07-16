// Student Academic Projects API (academicProjectsV2/*). Uses the common base URL
// (env.apiBaseUrl) via the shared @core/api client — Bearer token + global error
// handling are injected by the client interceptors. Endpoints + request shapes
// follow the v2 API–Screen Mapping doc and the Postman collection.
//
// Body encodings (per the collection): GETs take query params; mutations are
// multipart/form-data. Text-only forms use a fixed-boundary string (the proven
// pattern from authApi); submit_checkpoint uses RN FormData for the file part.
import * as FileSystem from 'expo-file-system';

import { api } from '@core/api';
import { tokenStorage } from '@core/storage';

import type {
  RawFaculties,
  RawInvitations,
  RawMentorPool,
  RawNomination,
  RawProjectDetails,
  RawProjectListItem,
  RawStudent,
} from './rawTypes';
import type { ProjFile } from '../types';

const BASE = '/academicProjectsV2';

// ── envelopes ──
interface Envelope<T> {
  data?: T;
  status?: string;
  message?: string;
}

// ── multipart helpers ──
const BOUNDARY = '----EdwiselyProjectsBoundary7MA4YWxkTrZu0gW';
const FORM_HEADERS = { 'Content-Type': `multipart/form-data; boundary=${BOUNDARY}` };
/** Hand-built multipart body for text-only forms (matches authApi's proven path). */
const form = (fields: Record<string, string>): string =>
  `${Object.entries(fields)
    .map(([k, v]) => `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)
    .join('')}--${BOUNDARY}--\r\n`;

/**
 * Make a file appendable as a multipart binary part. Newly-picked files are already
 * local (file://) — returned as-is. Files restored from a PRIOR submission come back
 * as remote https URLs (from mapAttachments); the backend does not retain existing
 * attachments across a resubmit, so we DOWNLOAD them to a local temp path and
 * re-upload the bytes. Returns null only if there's no uri or the download fails
 * (that one file is skipped rather than failing the whole submit).
 */
const toUploadable = async (f: ProjFile): Promise<ProjFile | null> => {
  if (!f.uri) return null;
  if (!/^https?:\/\//i.test(f.uri)) return f; // already a local file
  try {
    const dir = FileSystem.cacheDirectory ?? '';
    const safe = f.name.replace(/[^\w.-]+/g, '_') || 'file';
    const target = `${dir}resubmit_${Date.now()}_${safe}`;
    // Attachment URLs may be gated behind the same Bearer token as the API; pass it
    // so the download isn't a 401/HTML error page. Harmless for public/S3 URLs.
    const tokens = await tokenStorage.getTokens().catch(() => null);
    const options = tokens?.accessToken
      ? { headers: { Authorization: `Bearer ${tokens.accessToken}` } }
      : undefined;
    const { uri } = await FileSystem.downloadAsync(f.uri, target, options);
    return { ...f, uri };
  } catch {
    return null;
  }
};

const guessMime = (name: string): string => {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'doc') return 'application/msword';
  if (ext === 'docx')
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext))
    return `image/${ext === 'jpg' ? 'jpeg' : ext}`;
  if (['zip', 'tar', 'gz'].includes(ext)) return 'application/octet-stream';
  return 'application/octet-stream';
};

export const projectsApi = {
  // ── reads ──
  /** Projects List screen — all projects for the student (identity from JWT). */
  list: async (): Promise<RawProjectListItem[]> => {
    const res = await api.get<Envelope<RawProjectListItem[]>>(`${BASE}/get_my_projects`);
    return res?.data ?? [];
  },

  /** Project Detail / Feedback / Mentor Log — full project payload. */
  details: async (projectId: number | string): Promise<RawProjectDetails | null> => {
    const res = await api.get<Envelope<RawProjectDetails>>(
      `${BASE}/get_project_details?project_id=${projectId}`,
    );
    return res?.data ?? null;
  },

  /** Pending group invitations (received) + sent invitations. */
  invitations: async (projectId: number | string): Promise<RawInvitations> => {
    const res = await api.get<Envelope<RawInvitations>>(
      `${BASE}/get_invitations?project_id=${projectId}`,
    );
    return res?.data ?? { received: [], sent: [] };
  },

  /** Submitted mentor nominations + approval status. */
  nominations: async (projectId: number | string): Promise<RawNomination[]> => {
    const res = await api.get<Envelope<RawNomination[]>>(
      `${BASE}/get_nominations?project_id=${projectId}`,
    );
    return res?.data ?? [];
  },

  /** Classmate roster for the Form Group modal. */
  studentList: async (projectId: number | string): Promise<RawStudent[]> => {
    const res = await api.get<Envelope<RawStudent[]>>(
      `${BASE}/get_student_list?project_id=${projectId}`,
    );
    return res?.data ?? [];
  },

  /** Mentor pool (capacity + claimed counts) for the Mentor Sheet Pool tab. */
  mentorPool: async (projectId: number | string): Promise<RawMentorPool> => {
    const res = await api.get<Envelope<RawMentorPool>>(
      `${BASE}/get_mentor_pool?project_id=${projectId}`,
    );
    return res?.data ?? { mentors: [], total_capacity: 0, total_claimed: 0 };
  },

  /** Faculty directory for the Mentor Sheet "College" tab — same- vs other-dept. */
  getFaculties: async (): Promise<RawFaculties> => {
    const res = await api.get<Envelope<RawFaculties>>(`${BASE}/get_faculties`);
    return res?.data ?? { same_dept: [], other_dept: [] };
  },

  // ── mutations ──
  /** Submit a checkpoint. title is auto-derived; the written response → abstract. */
  submitCheckpoint: async (input: {
    projectId: number | string;
    checkpointId: number | string;
    title: string;
    abstract: string;
    files: ProjFile[];
  }): Promise<Envelope<unknown>> => {
    const fd = new FormData();
    fd.append('academic_project_id', String(input.projectId));
    fd.append('checkpoint_id', String(input.checkpointId));
    fd.append('title', input.title);
    fd.append('abstract', input.abstract);
    // Re-send EVERY currently-attached file on each submit — including ones restored
    // from a prior submission (downloaded back to local by toUploadable), because the
    // backend replaces attachments with whatever this request carries.
    const uploadable = (await Promise.all(input.files.map(toUploadable))).filter(
      (f): f is ProjFile => f != null,
    );
    uploadable.forEach((f) => {
      // RN file part — axios/RN networking appends the boundary.
      fd.append('files', { uri: f.uri, name: f.name, type: guessMime(f.name) } as unknown as Blob);
    });
    return api.post(`${BASE}/submit_checkpoint`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  createGroup: (
    projectId: number | string,
    studentIds: number[],
    teamName: string,
  ): Promise<Envelope<unknown>> =>
    api.post(
      `${BASE}/create_group`,
      form({
        project_id: String(projectId),
        student_ids: studentIds.join(','),
        team_name: teamName,
      }),
      {
        headers: FORM_HEADERS,
      },
    ),

  sendInvitation: (projectId: number | string, studentIds: number[]): Promise<Envelope<unknown>> =>
    api.post(
      `${BASE}/send_invitation`,
      form({ project_id: String(projectId), student_ids: studentIds.join(',') }),
      {
        headers: FORM_HEADERS,
      },
    ),

  respondToInvitation: (
    projectId: number | string,
    invitationId: number | string,
    action: 'accept' | 'decline',
    note?: string,
  ): Promise<Envelope<unknown>> => {
    const fields: Record<string, string> = {
      project_id: String(projectId),
      invitation_id: String(invitationId),
      // Backend expects capitalized verbs: Accept / Reject (decline → "Reject").
      action: action === 'accept' ? 'Accept' : 'Reject',
    };
    // Forward the decline reason so the inviter can see why (the UI collected this note
    // but previously dropped it). Sent only on decline and only when non-empty. The
    // backend reads it from `decline_note` (NOT `note`).
    const trimmed = note?.trim();
    if (action === 'decline' && trimmed) fields.decline_note = trimmed;
    return api.post(`${BASE}/respond_to_invitation`, form(fields), { headers: FORM_HEADERS });
  },

  exitGroup: (projectId: number | string): Promise<Envelope<unknown>> =>
    api.post(`${BASE}/exit_group`, form({ project_id: String(projectId) }), {
      headers: FORM_HEADERS,
    }),

  claimMentor: (
    projectId: number | string,
    mentorId: number | string,
  ): Promise<Envelope<unknown>> =>
    api.post(
      `${BASE}/claim_mentor`,
      form({ project_id: String(projectId), mentor_id: String(mentorId) }),
      {
        headers: FORM_HEADERS,
      },
    ),

  changeMentor: (
    projectId: number | string,
    mentorId: number | string,
  ): Promise<Envelope<unknown>> =>
    api.post(
      `${BASE}/change_mentor`,
      form({ project_id: String(projectId), mentor_id: String(mentorId) }),
      {
        headers: FORM_HEADERS,
      },
    ),

  nominateMentor: (input: {
    projectId: number | string;
    mentorName: string;
    mentorEmail: string;
    contextNote: string;
  }): Promise<Envelope<unknown>> =>
    api.post(
      `${BASE}/nominate_mentor`,
      form({
        project_id: String(input.projectId),
        mentor_name: input.mentorName,
        mentor_email: input.mentorEmail,
        context_note: input.contextNote,
      }),
      { headers: FORM_HEADERS },
    ),

  /** Remove the assigned mentor (Pool & Limits projects only). */
  removeMentor: (projectId: number | string): Promise<Envelope<{ removed_mentor_id?: number }>> =>
    api.post(`${BASE}/remove_mentor`, form({ project_id: String(projectId) }), {
      headers: FORM_HEADERS,
    }),
};
