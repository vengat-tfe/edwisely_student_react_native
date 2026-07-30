// Server state via TanStack Query (NEVER Redux). Query keys are colocated.
// Reads use useQuery; the save uses useMutation and invalidates the profile.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { profileApi } from '../services/profileApi';
import {
  saveActivities,
  saveAwards,
  saveCertifications,
  saveEducation,
  saveExperience,
  saveLanguages,
  saveProjects,
  saveSkills,
} from '../services/profileSections';
import { profileWriteApi, type FilePart, type ResumeInput } from '../services/profileWriteApi';
import type { StudentProfile } from '../types';

export const profileKeys = {
  all: ['profile'] as const,
  detail: () => [...profileKeys.all, 'me'] as const,
  resumes: () => [...profileKeys.all, 'resumes'] as const,
  resumeTemplates: () => [...profileKeys.all, 'resumeTemplates'] as const,
};

export const useProfile = () =>
  useQuery({ queryKey: profileKeys.detail(), queryFn: profileApi.getProfile });

// Master language list (for the searchable Language dropdown). Rarely changes →
// cache for an hour. Silent so a hiccup doesn't pop up while editing.
export const useAllLanguages = () =>
  useQuery({
    queryKey: [...profileKeys.all, 'allLanguages'],
    queryFn: profileApi.listAllLanguages,
    staleTime: 60 * 60 * 1000,
    meta: { silent: true },
  });

// Master skill list (id + name + category) for the category / skill dropdowns. Cached + silent.
export const useAllSkills = () =>
  useQuery({
    queryKey: [...profileKeys.all, 'allSkills'],
    queryFn: profileApi.listAllSkills,
    staleTime: 60 * 60 * 1000,
    meta: { silent: true },
  });

export const useSaveProfile = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StudentProfile) => profileApi.saveProfile(input),
    onSuccess: (saved) => {
      qc.setQueryData(profileKeys.detail(), saved);
      void qc.invalidateQueries({ queryKey: profileKeys.all });
    },
  });
};

// Per-section list writes (education/experience/…). Each tab saves only its own
// sections by diffing the edited profile against the originally-loaded one.
export type SectionTab = 'basic' | 'education' | 'work' | 'skills' | 'awards' | 'admin';
export const useSaveSections = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      tab,
      orig,
      next,
    }: {
      tab: SectionTab;
      orig: StudentProfile;
      next: StudentProfile;
    }): Promise<unknown> => {
      switch (tab) {
        case 'basic':
          return saveLanguages(orig.personal.languages, next.personal.languages);
        case 'education':
          return saveEducation(orig.education, next.education);
        case 'work':
          return Promise.all([
            saveExperience(orig.experience, next.experience),
            saveProjects(orig.projects, next.projects),
          ]);
        case 'skills':
          return saveSkills(orig.skillGroups, next.skillGroups);
        case 'awards':
          return Promise.all([
            saveAwards(orig.achievements.awards, next.achievements.awards),
            saveCertifications(orig.achievements.certifications, next.achievements.certifications),
            saveActivities(orig.achievements.activities, next.achievements.activities),
          ]);
        default:
          return Promise.resolve();
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: profileKeys.detail() }),
  });
};

// Generic write mutation: run the write, then refetch the profile so the UI reflects it.
const useProfileWrite = <V>(fn: (v: V) => Promise<unknown>) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => void qc.invalidateQueries({ queryKey: profileKeys.detail() }),
  });
};

// ── Mobile / email change (separate from updateProfile — OTP / link flow) ──
// updateMobile triggers a backend OTP to the NEW number; otpVerify confirms it.
// These do NOT invalidate the profile on their own — the OTP step does (on success).
export const useUpdateMobile = () =>
  useMutation({ mutationFn: (mobile: string) => profileWriteApi.updateMobile(mobile) });
export const useVerifyMobileOtp = () => {
  const qc = useQueryClient();
  return useMutation({
    // silent: a wrong OTP (422) is shown inline in the sheet, not as a global popup.
    meta: { silent: true },
    mutationFn: ({ mobile, otp }: { mobile: string; otp: string }) =>
      profileWriteApi.verifyMobileOtp(mobile, otp),
    onSuccess: () => void qc.invalidateQueries({ queryKey: profileKeys.detail() }),
  });
};
// updateEmail sends a verification LINK to the new address (no in-app OTP step).
export const useUpdateEmail = () =>
  useMutation({ mutationFn: (email: string) => profileWriteApi.updateEmail(email) });

// Personal-email OTP flow (V3) — send OTP to the personal email, then verify the code.
export const useSendPersonalEmailOtp = () =>
  useMutation({ mutationFn: (email: string) => profileWriteApi.sendPersonalEmailOtp(email) });
export const useVerifyPersonalEmailOtp = () => {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: (otp: string) => profileWriteApi.verifyPersonalEmailOtp(otp),
    onSuccess: () => void qc.invalidateQueries({ queryKey: profileKeys.detail() }),
  });
};
// Alternate-mobile OTP flow (V3) — trigger OTP to the alternate number, then verify.
export const useUpdateAltMobile = () =>
  useMutation({ mutationFn: (mobile: string) => profileWriteApi.updateAltMobile(mobile) });
export const useVerifyAltMobileOtp = () => {
  const qc = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: (otp: string) => profileWriteApi.verifyAltMobileOtp(otp),
    onSuccess: () => void qc.invalidateQueries({ queryKey: profileKeys.detail() }),
  });
};

// Self-contained writes (no granular-field rework needed) — wired into the UI first.
export const useUploadDocument = () =>
  useProfileWrite((file: FilePart) => profileWriteApi.uploadDocument(file));
export const useDeleteDocument = () =>
  useProfileWrite((id: number) => profileWriteApi.deleteDocument(id));
export const useUpdateProfilePic = () =>
  useProfileWrite((file: FilePart) => profileWriteApi.updateProfilePic(file));
export const useAddVideoResume = () =>
  useProfileWrite((file: FilePart) => profileWriteApi.addVideoResume(file));
export const useDeleteVideoResume = () =>
  useProfileWrite(() => profileWriteApi.deleteVideoResume());

// ── Résumé Manager ──
export const useResumeTemplates = () =>
  useQuery({
    queryKey: profileKeys.resumeTemplates(),
    queryFn: profileApi.listResumeTemplates,
    staleTime: 60 * 60_000,
  });
export const useResumes = () =>
  useQuery({ queryKey: profileKeys.resumes(), queryFn: profileApi.listStudentResumes });

// Generate/saveDraft/update each return { resume_id, pdf_url? }; refetch the list.
// `silent` opts out of the global error popup so the caller can fall back (the backend
// PDF-generation step on generate/update currently 500s; persistResume retries as draft).
const useResumeWrite = <V>(fn: (v: V) => Promise<unknown>, silent = false) => {
  const qc = useQueryClient();
  return useMutation({
    ...(silent ? { meta: { silent: true } } : {}),
    mutationFn: fn,
    onSuccess: () => void qc.invalidateQueries({ queryKey: profileKeys.resumes() }),
  });
};
export const useGenerateResume = () =>
  useResumeWrite((f: ResumeInput) => profileWriteApi.generateResume(f));
export const useUpdateResume = () =>
  useResumeWrite(({ id, ...f }: ResumeInput & { id: number }) =>
    profileWriteApi.updateResume(id, f),
  );
export const useUpdateResumeStatus = () =>
  useResumeWrite(({ id, status }: { id: number; status: 'draft' | 'saved' }) =>
    profileWriteApi.updateResumeStatus(id, status),
  );
export const useDeleteResume = () =>
  useResumeWrite((id: number) => profileWriteApi.deleteResume(id));
