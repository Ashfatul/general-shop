import { randomUUID } from "node:crypto";
import { getCurrentSession, sessionRequiresMfa } from "@/server/auth/session";
import { hasSameOrigin } from "@/server/auth/csrf";
import {
  hashPassword,
  isValidPassword,
  verifyPassword,
} from "@/server/auth/password";
import { isLocalPasswordRecoveryEnabled } from "@/server/auth/password-reset-policy";
import { getPrismaClient } from "@/server/db/client";
import { verifyTotpOrRecoveryCode } from "@/server/auth/totp-verify";

export const dynamic = "force-dynamic";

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

  if (!isLocalPasswordRecoveryEnabled()) {
    return errorResponse(
      503,
      "INTEGRATION_UNAVAILABLE",
      "Password changes are unavailable until the security-notification email provider is configured.",
      requestId,
    );
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to change your password.", requestId);
  }
  if (sessionRequiresMfa(session)) {
    return errorResponse(403, "MFA_REQUIRED", "Verify two-factor authentication before changing your password.", requestId);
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
  const currentPassword = body.currentPassword;
  const newPassword = body.newPassword;
  const verificationCode = typeof body.code === "string" ? body.code : "";
  if (
    Object.keys(body).some(
      (field) => !["currentPassword", "newPassword", "code"].includes(field),
    ) ||
    typeof currentPassword !== "string" ||
    !isValidPassword(newPassword)
  ) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Enter your current password and a valid new password.",
      requestId,
    );
  }

  const database = getPrismaClient();
  const credential = await database.credential.findUnique({
    where: { userId: session.user.id },
    select: { passwordHash: true, disabledAt: true },
  });
  if (
    !credential ||
    credential.disabledAt ||
    !(await verifyPassword(credential.passwordHash, currentPassword))
  ) {
    return errorResponse(401, "INVALID_CREDENTIALS", "The current password is incorrect.", requestId);
  }
  if (currentPassword === newPassword) {
    return errorResponse(400, "VALIDATION_ERROR", "Choose a different new password.", requestId);
  }

  const activeFactor = await database.totpFactor.findFirst({
    where: {
      userId: session.user.id,
      confirmedAt: { not: null },
      disabledAt: null,
    },
    select: { id: true },
  });
  if (activeFactor) {
    if (!verificationCode) {
      return errorResponse(
        400,
        "TOTP_REQUIRED",
        "Enter the six-digit code from your authenticator app to change your password.",
        requestId,
      );
    }
    const verification = await verifyTotpOrRecoveryCode(
      session.user.id,
      verificationCode,
    );
    if (verification.kind === "invalid" || verification.kind === "not-enrolled") {
      return errorResponse(
        401,
        "INVALID_CODE",
        "The verification code is invalid or has already been used.",
        requestId,
      );
    }
    if (verification.kind === "rate-limited") {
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
            "Retry-After": String(verification.retryAfter),
          },
        },
      );
    }
    if (verification.kind === "configuration-error") {
      return errorResponse(
        503,
        "INTEGRATION_UNAVAILABLE",
        "Authenticator verification is unavailable because encryption configuration is invalid.",
        requestId,
      );
    }
  }

  const passwordHash = await hashPassword(newPassword);
  const now = new Date();
  const result = await database.$transaction(async (transaction) => {
    await transaction.$queryRaw<{ userId: string }[]>`
      SELECT "userId" FROM "Credential" WHERE "userId" = ${session.user.id} FOR UPDATE
    `;
    const currentCredential = await transaction.credential.findUnique({
      where: { userId: session.user.id },
      select: { passwordHash: true, disabledAt: true },
    });
    if (
      !currentCredential ||
      currentCredential.disabledAt ||
      currentCredential.passwordHash !== credential.passwordHash
    ) {
      return { kind: "conflict" as const };
    }

    await transaction.credential.update({
      where: { userId: session.user.id },
      data: {
        passwordHash,
        passwordUpdatedAt: now,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    const revokedSessions = await transaction.session.updateMany({
      where: {
        userId: session.user.id,
        id: { not: session.id },
        revokedAt: null,
      },
      data: { revokedAt: now },
    });
    const currentSession = await transaction.session.updateMany({
      where: {
        id: session.id,
        userId: session.user.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { mfaVerifiedAt: activeFactor ? now : null },
    });
    if (currentSession.count !== 1) {
      throw new Error("The authenticated session changed during password update.");
    }

    await transaction.userSecurityEvent.create({
      data: {
        userId: session.user.id,
        action: "password.changed",
        requestId,
        metadata: { revokedOtherSessions: revokedSessions.count },
      },
    });
    return { kind: "updated" as const };
  });

  if (result.kind === "conflict") {
    return errorResponse(
      409,
      "CONFLICT",
      "The password changed in another request. Sign in again before retrying.",
      requestId,
    );
  }

  return Response.json(
    { updated: true, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
