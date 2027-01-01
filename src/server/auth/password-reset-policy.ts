import "server-only";

export const PASSWORD_RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
export const PASSWORD_RESET_MAX_ATTEMPTS = 5;
export const PASSWORD_RESET_MAX_ISSUES_PER_HOUR = 3;
export const PASSWORD_RESET_RESEND_COOLDOWN_MS = 60 * 1000;

export function isLocalPasswordRecoveryEnabled() {
  const deliveryMode =
    process.env.EMAIL_VERIFICATION_MODE ??
    (process.env.OTP_DELIVERY_MODE === "local" ? "local" : undefined);

  return process.env.NODE_ENV === "development" && deliveryMode === "local";
}
