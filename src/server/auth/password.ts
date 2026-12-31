import "server-only";

import argon2 from "argon2";

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export function isValidPassword(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  if (value.length > PASSWORD_MAX_LENGTH * 2) {
    return false;
  }

  const length = Array.from(value).length;
  return length >= PASSWORD_MIN_LENGTH && length <= PASSWORD_MAX_LENGTH;
}

export function hashPassword(password: string) {
  return argon2.hash(password, { type: argon2.argon2id });
}

export function verifyPassword(passwordHash: string, password: string) {
  return argon2.verify(passwordHash, password);
}
