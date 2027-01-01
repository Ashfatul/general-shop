import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import {
  authorizeShop,
  errorResponse,
  UUID_PATTERN,
} from "@/server/catalog/api";
import { loadStorefrontState } from "@/server/storefront/profile-service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

export async function POST(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(
      403,
      "FORBIDDEN",
      "This request must come from the same origin.",
      requestId,
    );
  }

  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to unpublish the storefront.", requestId);
  }
  if (!session.user.hasTotp || !session.mfaVerifiedAt) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Verify two-factor authentication before unpublishing the storefront.",
      requestId,
    );
  }

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) {
    return authorization.response;
  }

  const result = await getPrismaClient().$transaction(async (transaction) => {
    await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "StorefrontProfile" WHERE "shopId" = ${shopId} FOR UPDATE
    `;

    const state = await loadStorefrontState(shopId, transaction);
    if (!state) {
      return { kind: "not-found" as const };
    }
    const existing = await transaction.storefrontProfile.findUnique({
      where: { shopId },
      select: { id: true, publishedAt: true },
    });
    if (!existing || !existing.publishedAt) {
      return { kind: "unchanged" as const, state };
    }

    await transaction.storefrontProfile.update({
      where: { shopId },
      data: {
        publishedAt: null,
        publishedVersion: null,
        publishedSnapshot: Prisma.DbNull,
      },
    });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "storefront.unpublished",
        resourceType: "storefront_profile",
        resourceId: existing.id,
        reason: "Store owner unpublished the storefront.",
        requestId,
        metadata: {},
      },
    });
    return { kind: "unpublished" as const, state: await loadStorefrontState(shopId, transaction) };
  });

  if (result.kind === "not-found" || !result.state) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  return Response.json(
    { ...result.state, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
