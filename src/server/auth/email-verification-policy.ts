import "server-only";

export const EMAIL_CODE_PATTERN = /^\d{6}$/;
export const EMAIL_CODE_TTL_MS = 5 * 60 * 1000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;
export const EMAIL_CODE_MAX_ISSUES_PER_HOUR = 3;
export const EMAIL_CODE_RESEND_COOLDOWN_MS = 60 * 1000;

export function isLocalEmailDeliveryEnabled() {
  const deliveryMode =
    process.env.EMAIL_VERIFICATION_MODE ??
    (process.env.OTP_DELIVERY_MODE === "local" ? "local" : undefined);

  return (
    process.env.NODE_ENV === "development" &&
    deliveryMode === "local"
  );
}
