import "server-only";

export const PHONE_CODE_PATTERN = /^\d{6}$/;
export const PHONE_CODE_TTL_MS = 5 * 60 * 1000;
export const PHONE_CODE_MAX_ATTEMPTS = 5;
export const PHONE_CODE_MAX_ISSUES_PER_HOUR = 3;
export const PHONE_CODE_RESEND_COOLDOWN_MS = 60 * 1000;

export function isLocalOtpDeliveryEnabled() {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.OTP_DELIVERY_MODE === "local"
  );
}
