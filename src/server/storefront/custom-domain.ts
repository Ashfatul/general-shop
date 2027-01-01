import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { getPlatformDomain, normalizeHostname } from "@/server/storefront/host";

const DNS_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function normalizeCustomDomain(value: string) {
  const input = value.trim();
  if (!input || input.length > 253 || /[\s/:?#@\\_*]/.test(input)) {
    return null;
  }

  const hostname = normalizeHostname(input);
  if (!hostname || isIP(hostname) || !hostname.includes(".")) {
    return null;
  }

  const labels = hostname.split(".");
  if (
    labels.some(
      (label) =>
        label.length > 63 ||
        !DNS_LABEL_PATTERN.test(label),
    )
  ) {
    return null;
  }

  const platformDomain = getPlatformDomain();
  if (
    hostname === platformDomain ||
    hostname.endsWith(`.${platformDomain}`) ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost")
  ) {
    return null;
  }

  return hostname;
}

export function domainVerificationValue(domainId: string) {
  return `general-shop-verification=${domainId}`;
}

export function hashDomainVerificationValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function matchesDomainVerificationValue(
  expectedHash: string,
  actualValue: string,
) {
  const expected = Buffer.from(expectedHash, "hex");
  const actual = Buffer.from(hashDomainVerificationValue(actualValue), "hex");
  return (
    expected.length === actual.length &&
    timingSafeEqual(expected, actual)
  );
}

export function domainVerificationRecordName(hostname: string) {
  return `_general-shop-verification.${hostname}`;
}
