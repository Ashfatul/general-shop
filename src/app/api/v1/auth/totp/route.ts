import { randomUUID } from "node:crypto";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import {
  createTotpProvisioningUri,
  createTotpSecret,
  encryptTotpSecret,
  TotpConfigurationError,
} from "@/server/auth/totp";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

function errorResponse(status: number, code: string, message: string, requestId: string) {
  return Response.json(
    { error: { code, message, fieldErrors: [], requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET() {
  const requestId = randomUUID();
  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to manage account security.", requestId);
  }

  const database = getPrismaClient();
  const [activeFactor, pendingFactor, recoveryCodesRemaining] = await Promise.all([
    database.totpFactor.findFirst({
      where: { userId: session.user.id, confirmedAt: { not: null }, disabledAt: null },
      select: { id: true },
    }),
    database.totpFactor.findFirst({
      where: { userId: session.user.id, confirmedAt: null, disabledAt: null },
      select: { id: true },
    }),
    database.recoveryCode.count({
      where: { userId: session.user.id, consumedAt: null },
    }),
  ]);

  return Response.json(
    {
      enabled: Boolean(activeFactor),
      enrollmentPending: Boolean(pendingFactor),
      recoveryCodesRemaining,
      mfaVerifiedAt: session.mfaVerifiedAt?.toISOString() ?? null,
      hasStores: session.user.stores.length > 0,
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to manage account security.", requestId);
  }

  const secret = createTotpSecret();
  let encrypted: ReturnType<typeof encryptTotpSecret>;
  try {
    encrypted = encryptTotpSecret(secret, session.user.id);
  } catch (error) {
    if (error instanceof TotpConfigurationError) {
      return errorResponse(
        503,
        "INTEGRATION_UNAVAILABLE",
        "Authenticator setup is unavailable until encryption is configured.",
        requestId,
      );
    }
    throw error;
  }

  const result = await getPrismaClient().$transaction(async (transaction) => {
    await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User" WHERE "id" = ${session.user.id} FOR UPDATE
    `;

    const activeFactor = await transaction.totpFactor.findFirst({
      where: {
        userId: session.user.id,
        confirmedAt: { not: null },
        disabledAt: null,
      },
      select: { id: true },
    });
    if (activeFactor) {
      return { kind: "already-enabled" as const };
    }

    const pendingFactor = await transaction.totpFactor.findFirst({
      where: {
        userId: session.user.id,
        confirmedAt: null,
        disabledAt: null,
      },
      select: { id: true },
    });

    const factor = pendingFactor
      ? await transaction.totpFactor.update({
          where: { id: pendingFactor.id },
          data: {
            encryptedSecret: encrypted.encryptedSecret,
            keyVersion: encrypted.keyVersion,
            failedAttempts: 0,
            lockedUntil: null,
            lastUsedStep: null,
          },
          select: { id: true },
        })
      : await transaction.totpFactor.create({
          data: {
            userId: session.user.id,
            encryptedSecret: encrypted.encryptedSecret,
            keyVersion: encrypted.keyVersion,
          },
          select: { id: true },
        });

    await transaction.userSecurityEvent.create({
      data: {
        userId: session.user.id,
        action: "totp.enrollment.started",
        resourceId: factor.id,
        requestId,
        metadata: {},
      },
    });

    return { kind: "started" as const };
  });

  if (result.kind === "already-enabled") {
    return errorResponse(
      409,
      "TOTP_ALREADY_ENABLED",
      "An authenticator is already enabled for this account.",
      requestId,
    );
  }

  return Response.json(
    {
      secret,
      provisioningUri: createTotpProvisioningUri(
        secret,
        session.user.email ?? session.user.id,
      ),
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
