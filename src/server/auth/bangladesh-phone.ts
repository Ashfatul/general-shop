import "server-only";

const BANGLADESH_MOBILE_PATTERN = /^(?:\+?8801[3-9]\d{8}|01[3-9]\d{8})$/;

export function normalizeBangladeshMobile(value: unknown) {
  if (typeof value !== "string" || value.length > 32) {
    return null;
  }

  const compact = value.trim().replace(/[\s().-]/g, "");
  if (!BANGLADESH_MOBILE_PATTERN.test(compact)) {
    return null;
  }

  if (compact.startsWith("+880")) {
    return compact;
  }

  if (compact.startsWith("880")) {
    return `+${compact}`;
  }

  return `+880${compact.slice(1)}`;
}
