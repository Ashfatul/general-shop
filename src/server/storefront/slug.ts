import "server-only";

export const RESERVED_STORE_SLUGS = new Set([
  "admin",
  "api",
  "app",
  "auth",
  "billing",
  "cdn",
  "help",
  "mail",
  "static",
  "status",
  "support",
  "www",
]);

export const STORE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isAvailableStoreSlugFormat(slug: string) {
  return (
    slug.length >= 3 &&
    slug.length <= 40 &&
    STORE_SLUG_PATTERN.test(slug) &&
    !RESERVED_STORE_SLUGS.has(slug)
  );
}
