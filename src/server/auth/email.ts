const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmailAddress(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const email = value.trim().toLowerCase();
  const [localPart, domain] = email.split("@");
  if (
    email.length > 254 ||
    !localPart ||
    localPart.length > 64 ||
    !domain ||
    !EMAIL_PATTERN.test(email)
  ) {
    return null;
  }

  return email;
}
