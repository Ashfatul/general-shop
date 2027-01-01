import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { appName } from "@/config/app";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const ENCRYPTION_KEY_VERSION = "v1";
const RECOVERY_CODE_COUNT = 10;

export class TotpConfigurationError extends Error {
  constructor(
    message = "TOTP_ENCRYPTION_KEY must be configured as a base64-encoded 32-byte key.",
  ) {
    super(message);
    this.name = "TotpConfigurationError";
  }
}

export class TotpDecryptionError extends Error {
  constructor() {
    super("The stored authenticator secret could not be decrypted.");
    this.name = "TotpDecryptionError";
  }
}

function encryptionKey() {
  const encodedKey = process.env.TOTP_ENCRYPTION_KEY?.trim();
  if (!encodedKey) {
    throw new TotpConfigurationError();
  }

  const key = Buffer.from(encodedKey, "base64");
  if (
    key.length !== 32 ||
    key.toString("base64").replace(/=+$/, "") !== encodedKey.replace(/=+$/, "")
  ) {
    throw new TotpConfigurationError();
  }

  return key;
}

function encodeBase32(bytes: Uint8Array) {
  let bits = 0;
  let value = 0;
  let result = "";

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      result += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    result += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return result;
}

function decodeBase32(value: string) {
  let bits = 0;
  let accumulator = 0;
  const bytes: number[] = [];

  for (const character of value.toUpperCase().replace(/=+$/, "")) {
    const digit = BASE32_ALPHABET.indexOf(character);
    if (digit < 0) {
      throw new Error("Invalid base32 authenticator secret.");
    }

    accumulator = (accumulator << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bytes.push((accumulator >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  if (
    bytes.length === 0 ||
    (bits > 0 && (accumulator & ((1 << bits) - 1)) !== 0)
  ) {
    throw new Error("Invalid base32 authenticator secret.");
  }

  return Buffer.from(bytes);
}

function hotp(secret: Buffer, step: number) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", secret).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);

  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

export function createTotpSecret() {
  return encodeBase32(randomBytes(20));
}

export function createTotpProvisioningUri(secret: string, account: string) {
  const label = `${appName}:${account}`;
  const parameters = new URLSearchParams({
    secret,
    issuer: appName,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });

  return `otpauth://totp/${encodeURIComponent(label)}?${parameters.toString()}`;
}

export function matchTotpStep(
  secret: string,
  candidate: string,
  now = Date.now(),
  lastUsedStep: bigint | null = null,
) {
  if (!/^\d{6}$/.test(candidate)) {
    return null;
  }

  const key = decodeBase32(secret);
  const currentStep = Math.floor(now / (TOTP_PERIOD_SECONDS * 1000));
  let matchedStep: number | null = null;

  for (const step of [currentStep - 1, currentStep, currentStep + 1]) {
    const expected = Buffer.from(hotp(key, step));
    const supplied = Buffer.from(candidate);
    if (timingSafeEqual(expected, supplied)) {
      matchedStep = step;
    }
  }

  if (matchedStep === null || (lastUsedStep !== null && BigInt(matchedStep) <= lastUsedStep)) {
    return null;
  }

  return matchedStep;
}

export function encryptTotpSecret(secret: string, userId: string) {
  const key = encryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(userId));
  const encrypted = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);

  return {
    keyVersion: ENCRYPTION_KEY_VERSION,
    encryptedSecret: [
      iv.toString("base64url"),
      cipher.getAuthTag().toString("base64url"),
      encrypted.toString("base64url"),
    ].join("."),
  };
}

export function decryptTotpSecret(
  encryptedSecret: string,
  keyVersion: string,
  userId: string,
) {
  if (keyVersion !== ENCRYPTION_KEY_VERSION) {
    throw new TotpConfigurationError(
      `No TOTP encryption key is configured for version ${keyVersion}.`,
    );
  }

  const parts = encryptedSecret.split(".");
  if (parts.length !== 3) {
    throw new TotpDecryptionError();
  }

  try {
    const [encodedIv, encodedTag, encodedCiphertext] = parts;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      Buffer.from(encodedIv, "base64url"),
    );
    decipher.setAAD(Buffer.from(userId));
    decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(encodedCiphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch (error) {
    if (error instanceof TotpConfigurationError) {
      throw error;
    }
    throw new TotpDecryptionError();
  }
}

export function normalizeTotpCode(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }
  const code = value.replace(/\s/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

export function normalizeRecoveryCode(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }
  const code = value.replace(/[\s-]/g, "").toUpperCase();
  return /^[A-F0-9]{20}$/.test(code) ? code : null;
}

export function hashRecoveryCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export function createRecoveryCodes() {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const code = randomBytes(10).toString("hex").toUpperCase();
    return Array.from({ length: 5 }, (_, index) =>
      code.slice(index * 4, (index + 1) * 4),
    ).join("-");
  });
}
