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
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to publish the storefront.", requestId);
  }
  if (!session.user.hasTotp || !session.mfaVerifiedAt) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Verify two-factor authentication before publishing the storefront.",
      requestId,
    );
  }

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) {
    return authorization.response;
  }

  const result = await getPrismaClient().$transaction(async (transaction) => {
    await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Shop" WHERE "id" = ${shopId} FOR UPDATE
    `;
    await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "StorefrontProfile" WHERE "shopId" = ${shopId} FOR UPDATE
    `;

    const state = await loadStorefrontState(shopId, transaction);
    if (!state) {
      return { kind: "not-found" as const };
    }
    if (!state.shop.canPublish) {
      return {
        kind: "blocked" as const,
        reason: state.shop.publishBlockReason,
      };
    }

    const now = new Date();
    const existing = await transaction.storefrontProfile.findUnique({
      where: { shopId },
      select: {
        id: true,
        draftVersion: true,
        publishedAt: true,
        publishedVersion: true,
        publishedSnapshot: true,
      },
    });

    const content = {
      displayName: state.profile.displayName,
      story: state.profile.story,
      contact: state.profile.contact,
      hours: state.profile.hours,
      policies: state.profile.policies,
      socialLinks: state.profile.socialLinks,
      themeToken: state.profile.themeToken,
      catalogVisible: state.profile.catalogVisible,
    } satisfies Prisma.InputJsonObject;

    if (!existing) {
      const created = await transaction.storefrontProfile.create({
        data: {
          shopId,
          ...content,
          contact: content.contact as Prisma.InputJsonValue,
          hours: content.hours as Prisma.InputJsonValue,
          policies: content.policies as Prisma.InputJsonValue,
          socialLinks: content.socialLinks as Prisma.InputJsonValue,
          draftVersion: 1,
          publishedVersion: 1,
          publishedSnapshot: content,
          publishedAt: now,
        },
        select: { id: true },
      });
      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: "storefront.published",
          resourceType: "storefront_profile",
          resourceId: created.id,
          reason: "Store owner published the storefront profile.",
          requestId,
          metadata: { publishedVersion: 1 },
        },
      });
      return { kind: "published" as const, state: await loadStorefrontState(shopId, transaction) };
    }

    if (
      existing.publishedAt &&
      existing.publishedVersion === existing.draftVersion &&
      existing.publishedSnapshot !== null
    ) {
      return { kind: "unchanged" as const, state };
    }

    await transaction.storefrontProfile.update({
      where: { shopId },
      data: {
        publishedSnapshot: content,
        publishedVersion: existing.draftVersion,
        publishedAt: now,
      },
    });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "storefront.published",
        resourceType: "storefront_profile",
        resourceId: existing.id,
        reason: "Store owner published the storefront profile.",
        requestId,
        metadata: { publishedVersion: existing.draftVersion },
      },
    });

    return { kind: "published" as const, state: await loadStorefrontState(shopId, transaction) };
  });

  if (result.kind === "blocked") {
    const message =
      result.reason === "REVIEW_NOT_APPROVED"
        ? "Storefront publishing requires an approved store review."
        : "Storefront publishing requires an active store service.";
    return errorResponse(409, "CONFLICT", message, requestId);
  }
  if (result.kind === "not-found" || !result.state) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  return Response.json(
    { ...result.state, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
