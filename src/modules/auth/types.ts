// Student auth types — mirror the Student Auth API (studenthackathon.edwisely.com/auth).
// Every endpoint returns HTTP 200; success/failure is read from `message` + `data`.

export type UserNameType = 'roll_number' | 'mobile_number' | 'email';

/** Loose union of every `data` field the auth endpoints can return. */
export interface AuthData {
  next?: 'dashboard' | 'password_setup' | 'otp_verification' | 'otp_verify' | 'login' | string;
  token?: string;
  csrf_token?: string;
  user_id?: number;
  name?: string;
  roll_number?: string;
  allowed?: number; // 1 = retries remain, 0 = locked
  password_incorrect_attempts?: number;
  blocked_time?: string; // IST "YYYY-MM-DD HH:mm:ss" unlock time
  retry_after?: number; // sendOtp rate-limit (HTTP 200, body status_code 422): seconds to wait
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

/** POST /user/v2/getProfile response. NOTE: this endpoint uses the `status`
 *  envelope (not `status_code`); success carries the profile in `data`. Field
 *  names are mapped defensively until a sample success response is confirmed. */
export interface GetProfileData {
  user_id?: number;
  name?: string;
  first_name?: string;
  last_name?: string;
  roll_number?: string;
}
export interface GetProfileEnvelope {
  status?: number;
  message?: string;
  data?: GetProfileData;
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
/** Minimal student profile the session/UI needs (from login / future getProfile). */
export interface ProfileData {
  user_id: number;
  name: string;
  roll_number: string;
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
