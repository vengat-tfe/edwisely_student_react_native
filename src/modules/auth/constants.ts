// Shared auth flow tunables. Kept in one place so the OTP sign-in screen and the
// password reset/set screen stay in sync.

/** Resend-OTP cooldown, in seconds (the "Resend code in Ns" countdown). */
export const OTP_RESEND_SECONDS = 60;

/** Max number of OTP sends before "Resend code" is disabled for the session. */
export const OTP_MAX_RESENDS = 3;

/** OTP validity window, in seconds, after a code is sent ("Code expires in M:SS").*/
export const OTP_EXPIRY_SECONDS = 60;
