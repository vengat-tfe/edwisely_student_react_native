// Student auth types — mirror the Student Auth API (studenthackathon.edwisely.com/auth).
// Every endpoint returns HTTP 200; success/failure is read from `message` + `data`.

export type UserNameType = 'roll_number' | 'mobile_number' | 'email';

/** Machine-readable outcome the backend puts on `data.state` — the message-agnostic
 *  discriminator every handler should branch on (the human `message` is for display
 *  only). `blocked`/`locked` → hard lock; `rate_limited` → short OTP cooldown; both
 *  also carry `retry_after`, so `state` is the ONLY reliable way to tell them apart. */
export type AuthResponseState =
  | 'success'
  | 'error'
  | 'blocked'
  | 'locked'
  | 'rate_limited'
  | string;

/** Loose union of every `data` field the auth endpoints can return. */
export interface AuthData {
  next?: 'dashboard' | 'password_setup' | 'otp_verification' | 'otp_verify' | 'login' | string;
  /** Outcome discriminator — see AuthResponseState. Present on lock/cooldown/success/error. */
  state?: AuthResponseState;
  token?: string;
  csrf_token?: string;
  user_id?: number;
  name?: string;
  roll_number?: string;
  allowed?: number; // 1 = retries remain, 0 = locked
  password_incorrect_attempts?: number;
  blocked_time?: string; // IST "YYYY-MM-DD HH:mm:ss" unlock time (lock only)
  last_password_incorrect?: string; // IST timestamp of the last wrong attempt (lock only)
  retry_after?: number; // seconds to wait — present on BOTH rate_limited and blocked
  otp_valid?: boolean;
  access_token?: string; // /auth/v2/refresh
  refresh_token_renewed?: boolean;
}

/** Standard envelope for every auth endpoint. */
export interface AuthEnvelope {
  status_code: number;
  message: string;
  data: AuthData;
}

/** GET /user/v3/getProfile response — `{ status, message, student_profile }`. */
export interface V3StudentProfile {
  id?: number;
  name?: string;
  roll_number?: string;
  email?: string;
  profile_pic?: string;
  gender?: string;
  mobile_number?: string;
  course_id?: number;
  semester_id?: number;
  course_title?: string;
  department_details?: { id?: number; name?: string; full_name?: string };
  college?: { id?: number; college_full_name?: string; college_short_name?: string };
  section?: string;
  batch?: string;
  attendance_percentage?: number;
  total_points?: number;
}
export interface GetProfileEnvelope {
  status?: number;
  message?: string;
  student_profile?: V3StudentProfile;
}

// ── Service inputs ────────────────────────────────────────────────────────────
export interface SendOtpInput {
  userName: string;
  userNameType: UserNameType;
  opType: 1 | 2; // 1 = login OTP, 2 = password-reset OTP
  deviceType?: string; // 'mobile' | 'email' | ''
}

export interface StudentLoginInput {
  userName: string;
  userNameType: UserNameType;
  loginType: 1 | 2; // 1 = regular login, 2 = reset-password OTP verify
  otp?: string; // RSA-encrypted by the service
  password?: string; // RSA-encrypted by the service
}

export interface ResetPasswordInput {
  userName: string;
  userNameType: UserNameType;
  password: string; // RSA-encrypted by the service
}

// ── Session ───────────────────────────────────────────────────────────────────
/** Student profile the session/UI needs, hydrated from /user/v3/getProfile after
 *  login (and on cold-start). Core identity is always present; the rest is best-
 *  effort and optional. */
export interface ProfileData {
  user_id: number;
  name: string;
  roll_number: string;
  email?: string;
  profile_pic?: string;
  gender?: string;
  mobile_number?: string;
  department?: string; // department_details.name, e.g. "IT"
  department_full?: string; // department_details.full_name, e.g. "Information Technology"
  section?: string; // e.g. "Section A"
  semester?: number; // semester_id
  course_id?: number;
  course_title?: string; // e.g. "B.Tech"
  batch?: string; // e.g. "2023-2027"
  college?: string; // college.college_short_name, e.g. "SNIST"
  college_full?: string; // college.college_full_name
  /** college.id — the student's NUMERIC college id. Not the same as `LoginMeta.collegeId`,
   *  which holds the brand's FIRST configured college and is only used to scope the login
   *  request. Use this wherever the student's actual college identifies data (e.g. course
   *  registration keys its Firestore documents on it). */
  college_id?: number;
  attendance_percentage?: number;
  total_points?: number;
}

export interface LoginMeta {
  collegeId: number;
  roleId: number;
}

export type AuthStatus = 'unknown' | 'authenticated' | 'guest';

export interface AuthState {
  status: AuthStatus;
  profile: ProfileData | null;
  meta: LoginMeta | null;
}

export type AuthStackParamList = {
  Login: undefined;
};

/** Delivery channel toggle in the OTP/reset UI → maps to `device_type`. */
export type OtpChannel = 'sms' | 'email';
