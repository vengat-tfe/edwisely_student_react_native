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
      }),
      { headers: FORM_HEADERS },
    ),

  /** Single-session logout (logout_all_devices=0). */
  logout: (): Promise<AuthEnvelope> =>
    api.post('/auth/v2/logout', form({ logout_all_devices: '0' }), { headers: FORM_HEADERS }),

  /** POST /user/v2/getProfile — Bearer + X-CSRF added by the client interceptor;
   *  an in-body 401 triggers refresh→retry→logout there. Maps the profile data
   *  defensively (name OR first/last) until the success shape is confirmed. */
  getProfile: async (): Promise<ProfileData> => {
    const res = await api.post<GetProfileEnvelope>('/user/v2/getProfile', undefined);
    const d = res?.data ?? {};
    const name = d.name || [d.first_name, d.last_name].filter(Boolean).join(' ').trim();
    return {
      user_id: d.user_id ?? 0,
      name: name || '',
      roll_number: d.roll_number ?? '',
    };
  },
};
