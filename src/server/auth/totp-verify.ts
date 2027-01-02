import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import {
  decryptTotpSecret,
  hashRecoveryCode,
  matchTotpStep,
  normalizeRecoveryCode,
  normalizeTotpCode,
  TotpConfigurationError,
  TotpDecryptionError,
} from "@/server/auth/totp";
import { getPrismaClient } from "@/server/db/client";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export type TotpVerificationResult =
  | { kind: "ok"; factorId: string }
  | { kind: "not-enrolled" }
  | { kind: "invalid" }
  | { kind: "rate-limited"; retryAfter: number }
  | { kind: "configuration-error" };

export async function verifyTotpOrRecoveryCode(
  userId: string,
  rawCode: unknown,
  options: { allowEnrollment?: boolean; transaction?: Prisma.TransactionClient } = {},
): Promise<TotpVerificationResult> {
  const totpCode = normalizeTotpCode(rawCode);
  const recoveryCode = normalizeRecoveryCode(rawCode);
  if (!totpCode && !recoveryCode) {
    return { kind: "invalid" };
  }

  const database = options.transaction ?? getPrismaClient();
  const now = new Date();

  const activeFactor = await database.totpFactor.findFirst({
    where: { userId, confirmedAt: { not: null }, disabledAt: null },
    select: { id: true },
  });
  const pendingFactor =
    activeFactor || !options.allowEnrollment
      ? null
      : await database.totpFactor.findFirst({
          where: { userId, confirmedAt: null, disabledAt: null },
          select: { id: true },
        });
  const selected = activeFactor ?? pendingFactor;
  if (!selected) {
    return { kind: "not-enrolled" };
  }

  const factor = await database.totpFactor.findUnique({
    where: { id: selected.id },
  });
  if (!factor) return { kind: "not-enrolled" };

  if (factor.lockedUntil && factor.lockedUntil > now) {
    return {
      kind: "rate-limited",
      retryAfter: Math.max(
        1,
        Math.ceil((factor.lockedUntil.getTime() - now.getTime()) / 1000),
      ),
    };
  }

  let matchedStep: number | null = null;
  let recoveryConsumed = false;

  try {
    if (totpCode) {
      const secret = decryptTotpSecret(
        factor.encryptedSecret,
        factor.keyVersion,
        userId,
      );
      matchedStep = matchTotpStep(secret, totpCode, now.getTime(), factor.lastUsedStep);
    }
  } catch (error) {
    if (
      error instanceof TotpConfigurationError ||
      error instanceof TotpDecryptionError
    ) {
      return { kind: "configuration-error" };
    }
    throw error;
  }

  if (matchedStep === null && recoveryCode && factor.confirmedAt) {
    const consumed = await database.recoveryCode.updateMany({
      where: {
        userId,
        codeHash: hashRecoveryCode(recoveryCode),
        consumedAt: null,
      },
      data: { consumedAt: now },
    });
    recoveryConsumed = consumed.count === 1;
  }

  if (matchedStep === null && !recoveryConsumed) {
    const previousAttempts =
      factor.lockedUntil && factor.lockedUntil <= now ? 0 : factor.failedAttempts;
    const failedAttempts = previousAttempts + 1;
    const locked = failedAttempts >= MAX_FAILED_ATTEMPTS;
    await database.totpFactor.update({
      where: { id: factor.id },
      data: {
        failedAttempts,
        lockedUntil: locked
          ? new Date(now.getTime() + LOCKOUT_DURATION_MS)
          : null,
      },
    });
    return locked
      ? {
          kind: "rate-limited",
          retryAfter: Math.ceil(LOCKOUT_DURATION_MS / 1000),
        }
      : { kind: "invalid" };
  }

  await database.totpFactor.update({
    where: { id: factor.id },
    data: {
      failedAttempts: 0,
      lockedUntil: null,
      ...(matchedStep !== null ? { lastUsedStep: BigInt(matchedStep) } : {}),
    },
  });

  return { kind: "ok", factorId: factor.id };
}
