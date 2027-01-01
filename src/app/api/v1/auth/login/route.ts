import { randomUUID } from "node:crypto";
import { UserStatus } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeEmailAddress } from "@/server/auth/email";
import { verifyPassword, isValidPassword } from "@/server/auth/password";
import { issueSession, sessionCookie } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

const SESSION_LIFETIME_MS = 12 * 60 * 60 * 1000;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;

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
  const unknownFields = Object.keys(body).filter(
    (field) => field !== "email" && field !== "password",
  );
  const email = normalizeEmailAddress(body.email);
  const password = body.password;

  if (
    unknownFields.length > 0 ||
    !email ||
    typeof password !== "string" ||
    !isValidPassword(password)
  ) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Enter a valid email address and password.",
      requestId,
    );
  }

  const database = getPrismaClient();
  const now = new Date();

  const user = await database.user.findUnique({
    where: { email },
    select: {
      id: true,
      status: true,
      emailVerifiedAt: true,
      credential: true,
      totpFactors: {
        where: { confirmedAt: { not: null }, disabledAt: null },
        select: { id: true },
      },
    },
  });

  if (
    !user ||
    user.status !== UserStatus.ACTIVE ||
    !user.emailVerifiedAt ||
    !user.credential ||
    user.credential.disabledAt
  ) {
    return errorResponse(
      401,
      "INVALID_CREDENTIALS",
      "The email address or password is incorrect.",
      requestId,
    );
  }

  const credential = user.credential;
  if (credential.lockedUntil && credential.lockedUntil > now) {
    const retryAfter = Math.max(
      1,
      Math.ceil((credential.lockedUntil.getTime() - now.getTime()) / 1000),
    );
    return errorResponse(
      429,
      "RATE_LIMITED",
      "Too many login attempts. Try again later.",
      requestId,
      retryAfter,
    );
  }

  let validPassword = false;
  try {
    validPassword = await verifyPassword(credential.passwordHash, password);
  } catch {
    validPassword = false;
  }

  if (!validPassword) {
    const failedAttempts = credential.lockedUntil
      ? 1
      : credential.failedLoginAttempts + 1;
    const lockedUntil =
      failedAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
        ? new Date(now.getTime() + LOGIN_LOCKOUT_MS)
        : null;

    await database.credential.updateMany({
      where: { userId: user.id },
      data: {
        failedLoginAttempts: failedAttempts,
        ...(lockedUntil ? { lockedUntil } : {}),
      },
    });

    if (lockedUntil) {
      const retryAfter = Math.ceil(LOGIN_LOCKOUT_MS / 1000);
      return errorResponse(
        429,
        "RATE_LIMITED",
        "Too many login attempts. Try again later.",
        requestId,
        retryAfter,
      );
    }

    return errorResponse(
      401,
      "INVALID_CREDENTIALS",
      "The email address or password is incorrect.",
      requestId,
    );
  }

  await database.credential.update({
    where: { userId: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  });

  const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_MS);
  const token = await issueSession(user.id, expiresAt);

  return Response.json(
    {
      authenticated: true,
      mfaRequired: user.totpFactors.length > 0,
      requestId,
    },
    {
      headers: {
        "Cache-Control": "no-store",
        "Set-Cookie": sessionCookie(token, expiresAt),
      },
    },
  );
}
