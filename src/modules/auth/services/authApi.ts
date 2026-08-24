// Student auth endpoints (studenthackathon.edwisely.com/auth). Every call returns
// HTTP 200; the caller reads envelope.message + envelope.data. otp/password are
// RSA-OAEP-SHA256 encrypted here.
//
// Bodies are multipart/form-data (the documented contract). This matters for the
// RSA fields: the server does NOT URL-decode the body, so the base64 ciphertext
// (which contains +, /, =) MUST be sent RAW. Sending it form-urlencoded turned
// those into %2B/%2F/%3D, which the server read literally → base64 decode failed →
// "decryption failed". A fixed boundary is safe: our values are alphanumeric or
// base64 and never contain it.
import { api } from '@core/api';
import { env } from '@core/config/env';
import { encryptRSA } from '@core/security';

import type {
  AuthEnvelope,
  GetProfileEnvelope,
  ProfileData,
  ResetPasswordInput,
  SendOtpInput,
  StudentLoginInput,
} from '../types';

const BOUNDARY = '----EdwiselyFormBoundary7MA4YWxkTrZu0gW';
const FORM_HEADERS = { 'Content-Type': `multipart/form-data; boundary=${BOUNDARY}` };

// The backend enforces college scoping server-side: sendOtp / studentLogin / resetPassword REQUIRE
// a `college_id` (comma-separated) and resolve the user only within those colleges. We send the
// active brand's ids so a student from a non-configured college can't authenticate.
const COLLEGE_ID = env.collegeIds.join(',');

const form = (fields: Record<string, string>): string =>
  `${Object.entries(fields)
    .map(([k, v]) => `--${BOUNDARY}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)
    .join('')}--${BOUNDARY}--\r\n`;

export const authApi = {
  /** Send a login (op_type=1) or password-reset (op_type=2) OTP. */
  sendOtp: ({
    userName,
    userNameType,
    opType,
    deviceType = '',
  }: SendOtpInput): Promise<AuthEnvelope> =>
    api.post(
      '/auth/sendOtp',
      form({
        user_name: userName,
        user_name_type: userNameType,
        op_type: String(opType),
        device_type: deviceType,
        college_id: COLLEGE_ID,
      }),
      { headers: FORM_HEADERS },
    ),

  /** Regular login (login_type=1) or reset-password OTP verify (login_type=2). */
  studentLogin: ({
    userName,
    userNameType,
    loginType,
    otp,
    password,
  }: StudentLoginInput): Promise<AuthEnvelope> => {
    const fields: Record<string, string> = {
      user_name: userName,
      user_name_type: userNameType,
      login_type: String(loginType),
      college_id: COLLEGE_ID,
    };
    if (otp) fields.otp = encryptRSA(otp);
    if (password) fields.password = encryptRSA(password);
    return api.post('/auth/studentLogin', form(fields), { headers: FORM_HEADERS });
  },

  /** Set a new password (only valid when force_password_change=1); auto-logs in. */
  resetPassword: ({
    userName,
    userNameType,
    password,
  }: ResetPasswordInput): Promise<AuthEnvelope> =>
    api.post(
      '/auth/resetPassword',
      form({
        user_name: userName,
        user_name_type: userNameType,
        password: encryptRSA(password),
        college_id: COLLEGE_ID,
      }),
      { headers: FORM_HEADERS },
    ),

  /** Single-session logout (logout_all_devices=0). */
  logout: (): Promise<AuthEnvelope> =>
    api.post('/auth/v2/logout', form({ logout_all_devices: '0' }), { headers: FORM_HEADERS }),

  /** GET /user/v3/getProfile — Bearer + X-CSRF added by the client interceptor; an
   *  in-body 401 triggers refresh→retry→logout there. Maps the full student record
   *  (identity + dept/section/semester/college/…) into the session ProfileData. */
  getProfile: async (): Promise<ProfileData> => {
    const res = await api.get<GetProfileEnvelope>('/user/v3/getProfile');
    const p = res?.student_profile ?? {};
    return {
      user_id: p.id ?? 0,
      name: p.name ?? '',
      roll_number: p.roll_number ?? '',
      email: p.email ?? '',
      profile_pic: p.profile_pic ?? '',
      gender: p.gender ?? '',
      mobile_number: p.mobile_number ?? '',
      department: p.department_details?.name ?? '',
      department_full: p.department_details?.full_name ?? '',
      section: p.section ?? '',
      semester: p.semester_id ?? 0,
      course_id: p.course_id ?? 0,
      course_title: p.course_title ?? '',
      batch: p.batch ?? '',
      college: p.college?.college_short_name ?? '',
      college_full: p.college?.college_full_name ?? '',
      // NUMERIC college id of THIS student. Distinct from `meta.collegeId`, which is
      // `env.collegeIds[0]` — the first entry of the brand's college list, and so wrong
      // for any brand serving more than one college (edwisely serves 21). Anything
      // keyed on the student's real college must use this.
      college_id: p.college?.id ?? 0,
      attendance_percentage: p.attendance_percentage ?? 0,
      total_points: p.total_points ?? 0,
    };
  },
};
