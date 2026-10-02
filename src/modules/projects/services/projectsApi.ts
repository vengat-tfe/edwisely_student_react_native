// Student Academic Projects API (academicProjectsV2/*). Uses the common base URL
// (env.apiBaseUrl) via the shared @core/api client — Bearer token + global error
// handling are injected by the client interceptors. Endpoints + request shapes
// follow the v2 API–Screen Mapping doc and the Postman collection.
//
// Body encodings (per the collection): GETs take query params; mutations are
// multipart/form-data. Text-only forms use a fixed-boundary string (the proven
// pattern from authApi); submit_checkpoint uses RN FormData for the file part.
import * as FileSystem from 'expo-file-system';

import { api, ApiError } from '@core/api';
import { env } from '@core/config/env';
import { tokenStorage } from '@core/storage';

import type {
  RawFaculties,
  RawKeptAttachment,
  RawMultipartInit,
  RawMultipartUploadedFile,
  RawSubmitResult,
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

const hostOf = (u: string): string => (/^https?:\/\/([^/?#]+)/i.exec(u)?.[1] ?? '').toLowerCase();
const API_HOST = hostOf(env.apiBaseUrl);

/**
 * Request headers for fetching a submitted attachment. The Bearer token goes ONLY to our
 * own API host. Attachment URLs are normally S3/CDN, and S3 rejects any request carrying a
 * foreign `Authorization` header with a 400 and a ~0.7 KB XML error body — which is how
 * re-submitted files silently became 0.75 KB / 0.77 KB junk that couldn't be previewed or
 * downloaded (#80 / #81 / #97). Used for re-upload, preview and download alike.
 */
export const attachmentHeaders = async (
  url: string,
): Promise<Record<string, string> | undefined> => {
  if (!API_HOST || hostOf(url) !== API_HOST) return undefined;
  const tokens = await tokenStorage.getTokens().catch(() => null);
  return tokens?.accessToken ? { Authorization: `Bearer ${tokens.accessToken}` } : undefined;
};

/** Thrown when a previously-submitted file can't be fetched back for a resubmit. */
const reattachError = (name: string): ApiError =>
  new ApiError({
    kind: 'network',
    messageKey: 'errors.network',
    details: `Couldn't re-attach “${name}” from your previous submission. Check your connection and try again, or remove and re-add that file.`,
  });

/**
 * Make a file appendable as a multipart binary part. Newly-picked files are already
 * local (file://) — returned as-is. Files restored from a PRIOR submission come back
 * as remote https URLs (from mapAttachments); the backend does not retain existing
 * attachments across a resubmit, so we DOWNLOAD them to a local temp path and
 * re-upload the bytes.
 *
 * A failed re-download now ABORTS the submit (throws) instead of the old behaviour —
 * silently dropping the file (the backend replaces attachments, so it was lost) or, worse,
 * uploading the HTTP error body as if it were the file. `downloadAsync` does NOT throw on a
 * 4xx/5xx, so the status is checked explicitly.
 */
const toUploadable = async (f: ProjFile): Promise<ProjFile | null> => {
  if (!f.uri) return null;
  if (!/^https?:\/\//i.test(f.uri)) return f; // already a local file
  const dir = FileSystem.cacheDirectory ?? '';
  const safe = f.name.replace(/[^\w.-]+/g, '_') || 'file';
  const target = `${dir}resubmit_${Date.now()}_${safe}`;
  let res: FileSystem.FileSystemDownloadResult;
  try {
    const headers = await attachmentHeaders(f.uri);
    res = await FileSystem.downloadAsync(f.uri, target, headers ? { headers } : undefined);
  } catch {
    throw reattachError(f.name);
  }
  if (res.status < 200 || res.status >= 300) {
    await FileSystem.deleteAsync(res.uri, { idempotent: true }).catch(() => undefined);
    throw reattachError(f.name);
  }
  return { ...f, uri: res.uri };
};

/**
 * FormData whose FILE parts carry the real file name. React Native 0.79's FormData runs
 * every filename through `encodeURIComponent` ("Screen Recording 6.40 PM.mov" →
 * "Screen%20Recording%206.40%E2%80%AFPM.mov"), and the backend stores that verbatim — so the
 * web, the faculty side and every later fetch showed %20-mangled names (ISS_22 / ISS_88).
 * Browsers send the raw UTF-8 name; do the same. Both native stacks accept it: Android builds
 * part headers with OkHttp `addUnsafeNonAscii`, iOS writes them as UTF-8. Only `"`, CR and LF
 * are escaped (exactly as browsers do), and `/` → `_` as RN did.
 * ⚠️ Relies on RN's FormData.getParts() contract (RN 0.79) — recheck on a React Native upgrade.
 */
/** RN's multipart part shape (FormData.getParts). The project's TS resolves the DOM
 *  FormData type, which doesn't declare getParts, so it's typed locally here. */
interface RNFormDataPart {
  headers: Record<string, string>;
  uri?: string;
  name?: string;
  type?: string;
  string?: string;
}
const rnGetParts = (fd: FormData): RNFormDataPart[] =>
  (
    FormData.prototype as unknown as { getParts: (this: FormData) => RNFormDataPart[] }
  ).getParts.call(fd);

class RawFilenameFormData extends FormData {
  getParts(): RNFormDataPart[] {
    return rnGetParts(this).map((part) => {
      if (typeof part.uri !== 'string' || typeof part.name !== 'string') return part;
      const field =
        /name="([^"]*)"/.exec(part.headers['content-disposition'] ?? '')?.[1] ?? 'files';
      const filename = part.name
        .replace(/\//g, '_')
        .replace(/"/g, '%22')
        .replace(/\r/g, '%0D')
        .replace(/\n/g, '%0A');
      return {
        ...part,
        headers: {
          ...part.headers,
          'content-disposition': `form-data; name="${field}"; filename="${filename}"`,
        },
      };
    });
  }
}

/** Content type for every format the faculty can allow. Anything unrecognised was sent as
 *  application/octet-stream, which S3 then served back as-is — so videos, spreadsheets and
 *  code files came back typeless and players/browsers (mobile AND web) couldn't tell what
 *  they were. */
const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  rtf: 'application/rtf',
  txt: 'text/plain',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  webp: 'image/webp',
  heic: 'image/heic',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  wmv: 'video/x-ms-wmv',
  mkv: 'video/x-matroska',
  flv: 'video/x-flv',
  webm: 'video/webm',
  '3gp': 'video/3gpp',
  zip: 'application/zip',
  c: 'text/x-c',
  h: 'text/x-c',
  cpp: 'text/x-c++src',
  java: 'text/x-java-source',
  py: 'text/x-python',
  js: 'text/javascript',
  ts: 'text/plain', // "video/mp2t" is the registered type for .ts — wrong for TypeScript
  ipynb: 'application/x-ipynb+json',
};
export const guessMime = (name: string): string =>
  MIME_BY_EXT[(name.split('.').pop() || '').toLowerCase()] ?? 'application/octet-stream';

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

  /** Faculty directory for the Mentor Sheet "College" tab (flat list in V3). */
  getFaculties: async (): Promise<RawFaculties> => {
    const res = await api.get<Envelope<RawFaculties>>(`${BASE}/get_faculties`);
    return res?.data ?? [];
  },

  // ── multipart checkpoint submission (MULTIPART_UPLOAD_FRONTEND_HANDOFF) ──
  // JSON-only calls; the file bytes go device → S3 directly (see services/multipartUpload.ts).
  // These return `status` as a STRING ("200" | "400" | "500") over HTTP 200, which the shared
  // client does NOT treat as an error (it only throws on a numeric in-body status) — callers
  // must check it (multipartUpload.ts → ensureOk).

  /** Step 1 — start one S3 multipart upload per new file; returns presigned part URLs. */
  initiateMultipart: (body: {
    academic_project_id: number;
    checkpoint_id: number;
    files_meta: { file_name: string; file_size: number; content_type: string }[];
  }): Promise<Envelope<RawMultipartInit>> =>
    api.post(`${BASE}/submit_checkpoint_multipart_initiate`, body),

  /** Step 3 — finalise the uploads (ETags) and write the submission row. */
  completeMultipart: (body: {
    academic_project_id: number;
    checkpoint_id: number;
    title: string | null;
    abstract: string;
    kept_attachments: RawKeptAttachment[];
    uploaded_files: RawMultipartUploadedFile[];
  }): Promise<Envelope<RawSubmitResult>> =>
    api.post(`${BASE}/submit_checkpoint_multipart_complete`, body),

  /** Cleanup after a failure past initiate, so orphaned S3 parts aren't billed. */
  abortMultipart: (
    uploadedFiles: { key: string; upload_id: string }[],
  ): Promise<Envelope<unknown>> =>
    api.post(`${BASE}/submit_checkpoint_multipart_abort`, { uploaded_files: uploadedFiles }),

  // ── mutations ──
  /** @deprecated Legacy single-shot upload — the whole file streamed through the backend and
   *  failed in production (ClientDisconnected on slow networks / body limits). Replaced by
   *  submitCheckpointMultipart (services/multipartUpload.ts); kept only as a fallback.
   *  Submit a checkpoint. title is auto-derived; the written response → abstract. */
  submitCheckpoint: async (input: {
    projectId: number | string;
    checkpointId: number | string;
    title: string;
    abstract: string;
    files: ProjFile[];
  }): Promise<Envelope<unknown>> => {
    // Raw file names on the wire (see RawFilenameFormData) — not RN's %-encoded ones.
    const fd = new RawFilenameFormData();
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
    /** College tab only — links the nomination to that faculty's account. */
    collegeAccountId?: number | string;
  }): Promise<Envelope<unknown>> => {
    const fields: Record<string, string> = {
      project_id: String(input.projectId),
      mentor_name: input.mentorName,
      mentor_email: input.mentorEmail,
      context_note: input.contextNote,
    };
    if (input.collegeAccountId != null && String(input.collegeAccountId).trim())
      fields.college_account_id = String(input.collegeAccountId);
    return api.post(`${BASE}/nominate_mentor`, form(fields), { headers: FORM_HEADERS });
  },

  /** Remove the assigned mentor (Pool & Limits projects only). */
  removeMentor: (projectId: number | string): Promise<Envelope<{ removed_mentor_id?: number }>> =>
    api.post(`${BASE}/remove_mentor`, form({ project_id: String(projectId) }), {
      headers: FORM_HEADERS,
    }),
};
