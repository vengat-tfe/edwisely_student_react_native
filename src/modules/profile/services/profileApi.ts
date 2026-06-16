// 🔧 FAKE API — no backend yet. Each body returns the static record from
// data/profile.ts with a small delay so the Loading state shows. When the real
// API lands, replace ONLY these bodies with `api.get/post(...)` from @core/api —
// keep the function names + return types identical. Search the repo for "FAKE API".
import { STUDENT_PROFILE } from '../data/profile';
import type { StudentProfile } from '../types';

const delay = <T>(value: T, ms = 400): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms));

// A mutable in-memory copy so "save" round-trips during the prototype phase.
let current: StudentProfile = JSON.parse(JSON.stringify(STUDENT_PROFILE)) as StudentProfile;

export const profileApi = {
  // Real: () => api.get<StudentProfile>('/student/profile')
  getProfile: (): Promise<StudentProfile> =>
    delay(JSON.parse(JSON.stringify(current)) as StudentProfile),

  // Real: (input) => api.put<StudentProfile>('/student/profile', input)
  saveProfile: (input: StudentProfile): Promise<StudentProfile> => {
    current = JSON.parse(JSON.stringify(input)) as StudentProfile;
    return delay(JSON.parse(JSON.stringify(current)) as StudentProfile);
  },
};
