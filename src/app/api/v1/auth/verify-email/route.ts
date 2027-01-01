import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import { UserStatus } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeEmailAddress } from "@/server/auth/email";
import {
  EMAIL_CODE_MAX_ATTEMPTS,
  EMAIL_CODE_PATTERN,
} from "@/server/auth/email-verification-policy";
import {
  issueSession,
  sessionCookie,
} from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000;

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

export async function POST(request: Request) {
  const requestId = randomUUID();

  if (!hasSameOrigin(request)) {
    return errorResponse(
      403,
      "FORBIDDEN",
      "This request must come from the same origin.",
      requestId,
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Request body must be valid JSON.",
      requestId,
    );
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Request body must be a JSON object.",
      requestId,
    );
  }

  const body = payload as Record<string, unknown>;
  const email = normalizeEmailAddress(body.email);
  const code = body.code;
  if (
    Object.keys(body).some((field) => field !== "email" && field !== "code") ||
    !email ||
    typeof code !== "string" ||
    !EMAIL_CODE_PATTERN.test(code)
  ) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Enter a valid email address and six-digit code.",
      requestId,
    );
  }

  const database = getPrismaClient();
  const now = new Date();
  const challenge = await database.emailVerificationChallenge.findFirst({
    where: {
      consumedAt: null,
      expiresAt: { gt: now },
      user: {
        email,
        status: UserStatus.PENDING_EMAIL_VERIFICATION,
        emailVerifiedAt: null,
      },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      userId: true,
      codeHash: true,
      attempts: true,
      expiresAt: true,
    },
  });

  if (!challenge) {
    return errorResponse(
      400,
      "INVALID_VERIFICATION_CODE",
      "The verification code is invalid or expired.",
      requestId,
    );
  }

  if (challenge.attempts >= EMAIL_CODE_MAX_ATTEMPTS) {
    return errorResponse(
      429,
      "RATE_LIMITED",
      "Too many incorrect codes. Request another verification code.",
      requestId,
      Math.max(1, Math.ceil((challenge.expiresAt.getTime() - now.getTime()) / 1000)),
    );
  }

  const attempt = await database.emailVerificationChallenge.updateMany({
    where: {
      id: challenge.id,
      consumedAt: null,
      expiresAt: { gt: now },
      attempts: { lt: EMAIL_CODE_MAX_ATTEMPTS },
    },
    data: { attempts: { increment: 1 } },
  });

  if (attempt.count !== 1) {
    return errorResponse(
      429,
      "RATE_LIMITED",
      "Too many incorrect codes. Request another verification code.",
      requestId,
      Math.max(1, Math.ceil((challenge.expiresAt.getTime() - now.getTime()) / 1000)),
    );
  }

  if (!(await argon2.verify(challenge.codeHash, code))) {
    return errorResponse(
      400,
      "INVALID_VERIFICATION_CODE",
      "The verification code is invalid or expired.",
      requestId,
    );
  }

  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
  const token = await database.$transaction(async (transaction) => {
    const consumed = await transaction.emailVerificationChallenge.updateMany({
      where: {
        id: challenge.id,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });

    if (consumed.count !== 1) {
      return null;
    }

    const activated = await transaction.user.updateMany({
      where: {
        id: challenge.userId,
        status: UserStatus.PENDING_EMAIL_VERIFICATION,
        emailVerifiedAt: null,
      },
      data: {
        status: UserStatus.ACTIVE,
        emailVerifiedAt: now,
      },
    });

    if (activated.count !== 1) {
      return null;
    }

    await transaction.emailVerificationChallenge.deleteMany({
      where: { userId: challenge.userId },
    });

    return issueSession(challenge.userId, expiresAt, transaction);
  });

  if (!token) {
    return errorResponse(
      400,
      "INVALID_VERIFICATION_CODE",
      "The verification code is invalid or expired.",
      requestId,
    );
  }

  return Response.json(
    { verified: true, requestId },
    {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": sessionCookie(token, expiresAt),
      },
    },
  );
}
