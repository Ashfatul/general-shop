import { createHash, randomUUID } from "node:crypto";
import { UserStatus } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeEmailAddress } from "@/server/auth/email";
import {
  PASSWORD_RESET_MAX_ATTEMPTS,
  isLocalPasswordRecoveryEnabled,
} from "@/server/auth/password-reset-policy";
import { hashPassword, isValidPassword } from "@/server/auth/password";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
  retryAfter?: number,
) {
  return Response.json(
    { error: { code, message, fieldErrors: [], requestId } },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}),
      },
    },
  );
}

async function recordInvalidAttempt(userId: string, now: Date) {
  return getPrismaClient().$transaction(async (transaction) => {
    const challenge = await transaction.passwordResetChallenge.findFirst({
      where: {
        userId,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, expiresAt: true },
    });
    if (!challenge) {
      return { kind: "invalid" as const };
    }

    await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "PasswordResetChallenge"
      WHERE "id" = ${challenge.id}
      FOR UPDATE
    `;
    const current = await transaction.passwordResetChallenge.findUnique({
      where: { id: challenge.id },
      select: { attempts: true, consumedAt: true, expiresAt: true },
    });
    if (!current || current.consumedAt || current.expiresAt <= now) {
      return { kind: "invalid" as const };
    }
    if (current.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
      return {
        kind: "rate-limited" as const,
        retryAfter: Math.max(
          1,
          Math.ceil((current.expiresAt.getTime() - now.getTime()) / 1000),
        ),
      };
    }

    const attempts = current.attempts + 1;
    await transaction.passwordResetChallenge.update({
      where: { id: challenge.id },
      data: {
        attempts,
        ...(attempts >= PASSWORD_RESET_MAX_ATTEMPTS ? { consumedAt: now } : {}),
      },
    });
    return attempts >= PASSWORD_RESET_MAX_ATTEMPTS
      ? {
          kind: "rate-limited" as const,
          retryAfter: Math.max(
            1,
            Math.ceil((current.expiresAt.getTime() - now.getTime()) / 1000),
          ),
        }
      : { kind: "invalid" as const };
  });
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }

  if (!isLocalPasswordRecoveryEnabled()) {
    return errorResponse(
      503,
      "INTEGRATION_UNAVAILABLE",
      "Password recovery is unavailable until an approved email provider is configured.",
      requestId,
    );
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
  const email = normalizeEmailAddress(body.email);
  const token = body.token;
  const password = body.password;
  if (
    Object.keys(body).some((field) => !["email", "token", "password"].includes(field)) ||
    !email ||
    typeof token !== "string" ||
    !TOKEN_PATTERN.test(token) ||
    !isValidPassword(password)
  ) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Enter a valid email, reset token, and password.",
      requestId,
    );
  }

  const database = getPrismaClient();
  const user = await database.user.findFirst({
    where: {
      email,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: { not: null },
      credential: { is: { disabledAt: null } },
    },
    select: { id: true },
  });
  if (!user) {
    return errorResponse(
      400,
      "INVALID_RESET_TOKEN",
      "The reset token is invalid or expired.",
      requestId,
    );
  }

  const now = new Date();
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const challenge = await database.passwordResetChallenge.findFirst({
    where: {
      userId: user.id,
      tokenHash,
      consumedAt: null,
      expiresAt: { gt: now },
    },
    select: { id: true, attempts: true, expiresAt: true },
  });

  if (!challenge) {
    const attempt = await recordInvalidAttempt(user.id, now);
    if (attempt.kind === "rate-limited") {
      return errorResponse(
        429,
        "RATE_LIMITED",
        "Too many invalid reset attempts. Request a new reset token.",
        requestId,
        attempt.retryAfter,
      );
    }
    return errorResponse(
      400,
      "INVALID_RESET_TOKEN",
      "The reset token is invalid or expired.",
      requestId,
    );
  }
  if (challenge.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
    return errorResponse(
      429,
      "RATE_LIMITED",
      "Too many invalid reset attempts. Request a new reset token.",
      requestId,
      Math.max(1, Math.ceil((challenge.expiresAt.getTime() - now.getTime()) / 1000)),
    );
  }

  const passwordHash = await hashPassword(password);
  const result = await database.$transaction(async (transaction) => {
    await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE
    `;
    await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "PasswordResetChallenge"
      WHERE "id" = ${challenge.id}
      FOR UPDATE
    `;

    const currentChallenge = await transaction.passwordResetChallenge.findUnique({
      where: { id: challenge.id },
      select: { consumedAt: true, expiresAt: true, attempts: true },
    });
    if (
      !currentChallenge ||
      currentChallenge.consumedAt ||
      currentChallenge.expiresAt <= now
    ) {
      return { kind: "invalid" as const };
    }
    if (currentChallenge.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
      return {
        kind: "rate-limited" as const,
        retryAfter: Math.max(
          1,
          Math.ceil((currentChallenge.expiresAt.getTime() - now.getTime()) / 1000),
        ),
      };
    }

    const consumed = await transaction.passwordResetChallenge.updateMany({
      where: {
        id: challenge.id,
        consumedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: PASSWORD_RESET_MAX_ATTEMPTS },
      },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      return { kind: "invalid" as const };
    }

    await transaction.credential.update({
      where: { userId: user.id },
      data: {
        passwordHash,
        passwordUpdatedAt: now,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    const revokedSessions = await transaction.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    });
    await transaction.passwordResetChallenge.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    });
    await transaction.userSecurityEvent.create({
      data: {
        userId: user.id,
        action: "password.reset.completed",
        resourceId: challenge.id,
        requestId,
        metadata: { revokedSessions: revokedSessions.count },
      },
    });

    return { kind: "completed" as const };
  });

  if (result.kind === "rate-limited") {
    return errorResponse(
      429,
      "RATE_LIMITED",
      "Too many invalid reset attempts. Request a new reset token.",
      requestId,
      result.retryAfter,
    );
  }
  if (result.kind !== "completed") {
    return errorResponse(
      400,
      "INVALID_RESET_TOKEN",
      "The reset token is invalid or expired.",
      requestId,
    );
  }

  return Response.json(
    { reset: true, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
