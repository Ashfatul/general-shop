import "server-only";

import { PlatformRole } from "@/generated/prisma/client";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";

export class PlatformAuthenticationRequiredError extends Error {
  constructor() {
    super("An active platform session is required.");
    this.name = "PlatformAuthenticationRequiredError";
  }
}

export class PlatformMfaRequiredError extends Error {
  constructor() {
    super("A verified TOTP session is required.");
    this.name = "PlatformMfaRequiredError";
  }
}

export class PlatformAccessDeniedError extends Error {
  constructor() {
    super("The required platform role is not assigned.");
    this.name = "PlatformAccessDeniedError";
  }
}

export async function requireSuperAdmin() {
  const session = await getCurrentSession();
  if (!session) {
    throw new PlatformAuthenticationRequiredError();
  }

  if (!session.user.hasTotp || !session.mfaVerifiedAt) {
    throw new PlatformMfaRequiredError();
  }

  const grant = await getPrismaClient().platformRoleGrant.findFirst({
    where: {
      userId: session.user.id,
      role: PlatformRole.SUPER_ADMIN,
      revokedAt: null,
    },
    select: { id: true },
  });

  if (!grant) {
    throw new PlatformAccessDeniedError();
  }

  return { userId: session.user.id };
}
