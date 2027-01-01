import { randomUUID } from "node:crypto";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import {
  createRecoveryCodes,
  decryptTotpSecret,
  hashRecoveryCode,
  matchTotpStep,
  normalizeRecoveryCode,
  normalizeTotpCode,
  TotpConfigurationError,
  TotpDecryptionError,
} from "@/server/auth/totp";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

function errorResponse(status: number, code: string, message: string, requestId: string) {
  return Response.json(
    { error: { code, message, fieldErrors: [], requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to verify two-factor authentication.", requestId);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(400, "VALIDATION_ERROR", "Request body must be valid JSON.", requestId);
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return errorResponse(400, "VALIDATION_ERROR", "Request body must be a JSON object.", requestId);
  }

  const body = payload as Record<string, unknown>;
  if (Object.keys(body).some((field) => field !== "code")) {
    return errorResponse(400, "VALIDATION_ERROR", "Only a verification code is accepted.", requestId);
  }

  const totpCode = normalizeTotpCode(body.code);
  const recoveryCode = normalizeRecoveryCode(body.code);
  if (!totpCode && !recoveryCode) {
    return errorResponse(400, "VALIDATION_ERROR", "Enter a six-digit code or a recovery code.", requestId);
  }

  const now = new Date();
  let result:
    | { kind: "not-enrolled" }
    | { kind: "rate-limited"; retryAfter: number }
    | { kind: "invalid-code"; locked: boolean }
    | { kind: "session-expired" }
    | {
        kind: "verified";
        enrollmentCompleted: boolean;
        recoveryCodes?: string[];
        recoveryCodesRemaining: number;
      };

  try {
    result = await getPrismaClient().$transaction(async (transaction) => {
      const activeSession = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Session"
        WHERE "id" = ${session.id}
          AND "userId" = ${session.user.id}
          AND "revokedAt" IS NULL
          AND "expiresAt" > ${now}
        FOR UPDATE
      `;
      if (activeSession.length === 0) {
        return { kind: "session-expired" as const };
      }

      const activeFactor = await transaction.totpFactor.findFirst({
        where: {
          userId: session.user.id,
          confirmedAt: { not: null },
          disabledAt: null,
        },
      });
      const pendingFactor = activeFactor
        ? null
        : await transaction.totpFactor.findFirst({
            where: {
              userId: session.user.id,
              confirmedAt: null,
              disabledAt: null,
            },
          });
      const selectedFactor = activeFactor ?? pendingFactor;
      if (!selectedFactor) {
        return { kind: "not-enrolled" as const };
      }

      await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "TotpFactor" WHERE "id" = ${selectedFactor.id} FOR UPDATE
      `;
      const factor = await transaction.totpFactor.findUniqueOrThrow({
        where: { id: selectedFactor.id },
      });

      if (factor.lockedUntil && factor.lockedUntil > now) {
        return {
          kind: "rate-limited" as const,
          retryAfter: Math.max(
            1,
            Math.ceil((factor.lockedUntil.getTime() - now.getTime()) / 1000),
          ),
        };
      }

      let matchedStep: number | null = null;
      let recoveryCodeConsumed = false;

      if (totpCode) {
        const secret = decryptTotpSecret(
          factor.encryptedSecret,
          factor.keyVersion,
          session.user.id,
        );
        matchedStep = matchTotpStep(
          secret,
          totpCode,
          now.getTime(),
          factor.lastUsedStep,
        );
      } else if (recoveryCode && factor.confirmedAt) {
        const consumed = await transaction.recoveryCode.updateMany({
          where: {
            userId: session.user.id,
            codeHash: hashRecoveryCode(recoveryCode),
            consumedAt: null,
          },
          data: { consumedAt: now },
        });
        recoveryCodeConsumed = consumed.count === 1;
      }

      const validCode = matchedStep !== null || recoveryCodeConsumed;
      if (!validCode) {
        const previousAttempts =
          factor.lockedUntil && factor.lockedUntil <= now
            ? 0
            : factor.failedAttempts;
        const failedAttempts = previousAttempts + 1;
        const locked = failedAttempts >= MAX_FAILED_ATTEMPTS;

        await transaction.totpFactor.update({
          where: { id: factor.id },
          data: {
            failedAttempts,
            lockedUntil: locked
              ? new Date(now.getTime() + LOCKOUT_DURATION_MS)
              : null,
          },
        });
        return { kind: "invalid-code" as const, locked };
      }

      const enrollmentCompleted = factor.confirmedAt === null;
      const newRecoveryCodes = enrollmentCompleted ? createRecoveryCodes() : undefined;
      await transaction.totpFactor.update({
        where: { id: factor.id },
        data: {
          ...(enrollmentCompleted ? { confirmedAt: now } : {}),
          failedAttempts: 0,
          lockedUntil: null,
          ...(matchedStep !== null ? { lastUsedStep: BigInt(matchedStep) } : {}),
        },
      });

      if (newRecoveryCodes) {
        await transaction.recoveryCode.createMany({
          data: newRecoveryCodes.map((code) => ({
            userId: session.user.id,
            codeHash: hashRecoveryCode(code.replaceAll("-", "")),
          })),
        });
      }

      const sessionUpdate = await transaction.session.updateMany({
        where: {
          id: session.id,
          userId: session.user.id,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { mfaVerifiedAt: now },
      });
      if (sessionUpdate.count !== 1) {
        throw new Error("The authenticated session changed during TOTP verification.");
      }

      await transaction.userSecurityEvent.create({
        data: {
          userId: session.user.id,
          action: enrollmentCompleted
            ? "totp.enrollment.confirmed"
            : recoveryCodeConsumed
              ? "totp.recovery_code.used"
              : "totp.step_up.verified",
          resourceId: factor.id,
          requestId,
          metadata: {
            recoveryCodeConsumed,
            enrollmentCompleted,
          },
        },
      });

      const recoveryCodesRemaining = await transaction.recoveryCode.count({
        where: { userId: session.user.id, consumedAt: null },
      });

      return {
        kind: "verified" as const,
        enrollmentCompleted,
        ...(newRecoveryCodes ? { recoveryCodes: newRecoveryCodes } : {}),
        recoveryCodesRemaining,
      };
    });
  } catch (error) {
    if (error instanceof TotpConfigurationError || error instanceof TotpDecryptionError) {
      return errorResponse(
        503,
        "INTEGRATION_UNAVAILABLE",
        "Authenticator verification is unavailable because encryption configuration is invalid.",
        requestId,
      );
    }
    throw error;
  }

  if (result.kind === "session-expired") {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in again to verify two-factor authentication.", requestId);
  }
  if (result.kind === "not-enrolled") {
    return errorResponse(403, "TOTP_NOT_ENROLLED", "Set up an authenticator before verifying a code.", requestId);
  }
  if (result.kind === "rate-limited") {
    return Response.json(
      {
        error: {
          code: "RATE_LIMITED",
          message: "Too many invalid verification attempts. Try again later.",
          fieldErrors: [],
          requestId,
        },
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(result.retryAfter),
        },
      },
    );
  }
  if (result.kind === "invalid-code") {
    return Response.json(
      {
        error: {
          code: result.locked ? "RATE_LIMITED" : "INVALID_CODE",
          message: result.locked
            ? "Too many invalid verification attempts. Try again later."
            : "The verification code is invalid or has already been used.",
          fieldErrors: [],
          requestId,
        },
      },
      {
        status: result.locked ? 429 : 401,
        headers: {
          "Cache-Control": "no-store",
          ...(result.locked
            ? { "Retry-After": String(Math.ceil(LOCKOUT_DURATION_MS / 1000)) }
            : {}),
        },
      },
    );
  }

  return Response.json(
    {
      verified: true,
      enrollmentCompleted: result.enrollmentCompleted,
      ...(result.recoveryCodes ? { recoveryCodes: result.recoveryCodes } : {}),
      recoveryCodesRemaining: result.recoveryCodesRemaining,
      mfaVerifiedAt: now.toISOString(),
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
