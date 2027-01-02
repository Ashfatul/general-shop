import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { MembershipStatus, UserStatus } from "@/generated/prisma/client";
import type { Prisma } from "@/generated/prisma/client";
import { getPrismaClient } from "@/server/db/client";

export const SESSION_COOKIE_NAME = "gs_session";

const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const SESSION_ACTIVITY_UPDATE_INTERVAL_MS = 5 * 60 * 1000;

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueSession(
  userId: string,
  expiresAt: Date,
  transaction?: Prisma.TransactionClient,
) {
  const now = new Date();
  if (expiresAt <= now) {
    throw new Error("Session expiry must be in the future.");
  }

  const database = transaction ?? getPrismaClient();
  const user = await database.user.findFirst({
    where: {
      id: userId,
      status: UserStatus.ACTIVE,
      emailVerifiedAt: { not: null },
    },
    select: { id: true },
  });

  if (!user) {
    throw new Error("Only an active, email-verified account can receive a session.");
  }

  const token = randomBytes(32).toString("base64url");
  await database.session.create({
    data: {
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt,
    },
  });

  return token;
}

export async function getCurrentSession() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token || !SESSION_TOKEN_PATTERN.test(token)) {
    return null;
  }

  const now = new Date();
  const session = await getPrismaClient().session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    select: {
      id: true,
      expiresAt: true,
      revokedAt: true,
      lastUsedAt: true,
      mfaVerifiedAt: true,
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          locale: true,
          phoneVerifiedAt: true,
          emailVerifiedAt: true,
          status: true,
          platformRoleGrants: {
            where: { revokedAt: null },
            select: { role: true },
          },
          totpFactors: {
            where: { confirmedAt: { not: null }, disabledAt: null },
            select: { id: true },
          },
          memberships: {
            where: { status: MembershipStatus.ACTIVE },
            select: {
              shop: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  currency: true,
                  reviewStatus: true,
                  serviceStatus: true,
                },
              },
              role: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt <= now ||
    session.user.status !== UserStatus.ACTIVE ||
    !session.user.emailVerifiedAt
  ) {
    return null;
  }

  if (
    !session.lastUsedAt ||
    now.getTime() - session.lastUsedAt.getTime() >=
      SESSION_ACTIVITY_UPDATE_INTERVAL_MS
  ) {
    const updated = await getPrismaClient().session.updateMany({
      where: {
        id: session.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { lastUsedAt: now },
    });

    if (updated.count !== 1) {
      return null;
    }
  }

  return {
    id: session.id,
    expiresAt: session.expiresAt,
    mfaVerifiedAt: session.mfaVerifiedAt,
    user: {
      id: session.user.id,
      name: session.user.name,
      phone: session.user.phone,
      email: session.user.email,
      locale: session.user.locale,
      phoneVerifiedAt: session.user.phoneVerifiedAt,
      emailVerifiedAt: session.user.emailVerifiedAt,
      hasTotp: session.user.totpFactors.length > 0,
      platformRoles: session.user.platformRoleGrants.map(({ role }) => role),
      stores: session.user.memberships.map(({ shop, role }) => ({
        ...shop,
        role: role.name,
      })),
    },
  };
}

export function sessionRequiresMfa(session: {
  mfaVerifiedAt: Date | null;
  user: { hasTotp: boolean };
}) {
  return session.user.hasTotp && !session.mfaVerifiedAt;
}

export async function revokeSessionToken(token: string | undefined) {
  if (!token || !SESSION_TOKEN_PATTERN.test(token)) {
    return;
  }

  await getPrismaClient().session.updateMany({
    where: {
      tokenHash: hashSessionToken(token),
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
}

export function sessionCookie(token: string, expiresAt: Date) {
  const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function expiredSessionCookie() {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`;
}
