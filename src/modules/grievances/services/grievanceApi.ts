// Real API — the `/studentGrievance/*` blueprint (api/views/student_grievance.py), same host
// as auth (default `api` client). Mirrors the student web service
// (features/Grievances/services/grievanceService.ts).
import { ApiError, api } from '@core/api';

import { applySlaConfig } from '../data';
import type {
  Grievance,
  GrievanceActionStatus,
  GrievanceCategoryKey,
  GrievanceConfig,
  GrievanceDraft,
  GrievanceLevel,
  GrievanceLogKind,
  GrievanceLogRole,
  GrievanceStatus,
} from '../types';
import { formatDue, formatWhen } from '../utils';

interface Envelope<T> {
  status: number;
  message?: string;
  data: T;
}

interface RawLog {
  id: number;
  kind: GrievanceLogKind;
  role: GrievanceLogRole;
  actor: string;
  when: string;
  text: string;
}

interface RawGrievance {
  id: string;
  category: GrievanceCategoryKey;
  subject: string;
  description: string;
  desired: string;
  incident: string;
  location: string;
  urgent: boolean;
  level: GrievanceLevel;
  status: GrievanceStatus;
  age_days: number;
  handler_name: string | null;
  routed_to: GrievanceLevel;
  referred: { tag: string; name: string } | null;
  resolution: { summary: string; by: string; when: string } | null;
  feedback: { satisfied: boolean; note: string | null; when: string } | null;
  withdrawn: boolean;
  attachments: { file_name: string; file_url: string }[];
  actions: {
    id: number;
    text: string;
    owner: string;
    due: string | null;
    status: GrievanceActionStatus;
  }[];
  log: RawLog[];
}

const BASE = '/studentGrievance/grievances';

const mapGrievance = (r: RawGrievance): Grievance => ({
  id: r.id,
  category: r.category,
  subject: r.subject,
  description: r.description,
  desired: r.desired,
  incident: r.incident,
  location: r.location,
  urgent: r.urgent,
  level: r.level,
  status: r.status,
  ageDays: r.age_days,
  handlerName: r.handler_name,
  routedTo: r.routed_to,
  referred: r.referred ?? undefined,
  withdrawn: r.withdrawn,
  attachments: r.attachments.map((a) => ({ name: a.file_name, url: a.file_url })),
  actions: r.actions.map((a) => ({
    id: String(a.id),
    text: a.text,
    owner: a.owner,
    due: formatDue(a.due),
    status: a.status,
  })),
  resolution: r.resolution
    ? { summary: r.resolution.summary, by: r.resolution.by, when: formatWhen(r.resolution.when) }
    : undefined,
  feedback: r.feedback
    ? {
        satisfied: r.feedback.satisfied,
        note: r.feedback.note ?? undefined,
        when: formatWhen(r.feedback.when),
      }
    : undefined,
  log: r.log.map((l) => ({
    id: String(l.id),
    kind: l.kind,
    role: l.role,
    actor: l.actor,
    when: formatWhen(l.when),
    text: l.text,
  })),
});

/** The backend's own message when it sent one, else `fallback`. */
export const apiErrorMessage = (err: unknown, fallback: string): string => {
  if (err instanceof ApiError && typeof err.details === 'string' && err.details) return err.details;
  return fallback;
};

const act = async (
  id: string,
  action: string,
  body?: Record<string, string>,
): Promise<Grievance> => {
  const res = await api.post<Envelope<RawGrievance>>(`${BASE}/${id}/${action}`, body ?? {});
  return mapGrievance(res.data);
};

export const grievanceApi = {
  config: async (): Promise<GrievanceConfig> => {
    const res = await api.get<
      Envelope<{
        enabled: boolean;
        show_progress?: boolean;
        sla?: { ack_days: number; resolve_days: number; auto_close_days: number } | null;
      }>
    >('/studentGrievance/eligibility');
    if (res.data?.sla) applySlaConfig(res.data.sla);
    return {
      enabled: Boolean(res.data?.enabled),
      showProgress: Boolean(res.data?.show_progress),
    };
  },

  list: async (): Promise<Grievance[]> => {
    const res = await api.get<Envelope<RawGrievance[]>>(BASE);
    return res.data.map(mapGrievance);
  },

  submit: async (draft: GrievanceDraft): Promise<Grievance> => {
    const fd = new FormData();
    fd.append('category', draft.category);
    fd.append('subject', draft.subject);
    fd.append('description', draft.description);
    fd.append('desired', draft.desired);
    fd.append('incident', draft.incident);
    fd.append('location', draft.location);
    fd.append('urgent', draft.urgent ? 'true' : 'false');
    draft.files.forEach((f) => {
      fd.append('files', {
        uri: f.uri,
        name: f.name,
        type: f.mimeType,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- RN FormData file part
      } as any);
    });
    // Content-Type undefined → RN sets multipart + boundary; identity transform stops axios
    // from JSON-serialising the FormData (same pattern as mentoringApi / attendanceApi).
    const res = await api.post<Envelope<RawGrievance>>(BASE, fd, {
      headers: { 'Content-Type': undefined },
      transformRequest: (d) => d,
    });
    return mapGrievance(res.data);
  },

  reply: (id: string, text: string) => act(id, 'reply', { text }),
  confirm: (id: string) => act(id, 'confirm'),
  reopen: (id: string, note: string) => act(id, 'reopen', { note }),
  escalate: (id: string, note: string) => act(id, 'escalate', { note }),
  withdraw: (id: string, note: string) => act(id, 'withdraw', { note }),
};
