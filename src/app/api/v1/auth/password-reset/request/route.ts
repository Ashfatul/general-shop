import { createHash, randomBytes, randomUUID } from "node:crypto";
import { UserStatus } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeEmailAddress } from "@/server/auth/email";
import {
  isLocalPasswordRecoveryEnabled,
  PASSWORD_RESET_MAX_ISSUES_PER_HOUR,
  PASSWORD_RESET_RESEND_COOLDOWN_MS,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from "@/server/auth/password-reset-policy";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

function errorResponse(status: number, code: string, message: string, requestId: string) {
  return Response.json(
    { error: { code, message, fieldErrors: [], requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function genericResponse(requestId: string, developmentToken?: string) {
  return Response.json(
    {
      message: "If the account is eligible, password-reset instructions will be sent.",
      ...(developmentToken ? { developmentToken } : {}),
      requestId,
    },
    { status: 202, headers: { "Cache-Control": "no-store" } },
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
  if (Object.keys(body).some((field) => field !== "email") || !email) {
    return errorResponse(400, "VALIDATION_ERROR", "Enter a valid email address.", requestId);
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const now = new Date();
  const database = getPrismaClient();
  const user = await database.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (!user) {
    return genericResponse(requestId);
  }

  const result = await database.$transaction(async (transaction) => {
    await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE
    `;

    const eligibleUser = await transaction.user.findFirst({
      where: {
        id: user.id,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: { not: null },
        credential: { is: { disabledAt: null } },
      },
      select: { id: true },
    });
    if (!eligibleUser) {
      return { kind: "ineligible" as const };
    }

    await transaction.passwordResetChallenge.deleteMany({
      where: {
        userId: user.id,
        createdAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
      },
    });

    const recentChallenges = await transaction.passwordResetChallenge.findMany({
      where: {
        userId: user.id,
        createdAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) },
      },
      orderBy: { createdAt: "desc" },
      take: PASSWORD_RESET_MAX_ISSUES_PER_HOUR,
      select: { createdAt: true },
    });
    const latestChallenge = recentChallenges[0];
    if (
      recentChallenges.length >= PASSWORD_RESET_MAX_ISSUES_PER_HOUR ||
      (latestChallenge &&
        now.getTime() - latestChallenge.createdAt.getTime() <
          PASSWORD_RESET_RESEND_COOLDOWN_MS)
    ) {
      return { kind: "rate-limited" as const };
    }

    await transaction.passwordResetChallenge.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    });
    const challenge = await transaction.passwordResetChallenge.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(now.getTime() + PASSWORD_RESET_TOKEN_TTL_MS),
      },
      select: { id: true },
    });
    await transaction.userSecurityEvent.create({
      data: {
        userId: user.id,
        action: "password.reset.requested",
        resourceId: challenge.id,
        requestId,
        metadata: {},
      },
    });

    return { kind: "created" as const };
  });

  return genericResponse(
    requestId,
    result.kind === "created" ? token : undefined,
  );
}
