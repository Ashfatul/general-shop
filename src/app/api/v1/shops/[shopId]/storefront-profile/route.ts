import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import {
  authorizeShop,
  errorResponse,
  parseJsonObject,
  UUID_PATTERN,
} from "@/server/catalog/api";
import { parseStorefrontPatch } from "@/server/storefront/profile";
import { loadStorefrontState } from "@/server/storefront/profile-service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

function versionConflictResponse(requestId: string) {
  return errorResponse(
    409,
    "VERSION_CONFLICT",
    "The storefront profile changed. Reload it before saving again.",
    requestId,
  );
}

export async function GET(_request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested shop is unavailable.",
      requestId,
    );
  }

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) {
    return authorization.response;
  }

  const state = await loadStorefrontState(shopId);
  if (!state) {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested shop is unavailable.",
      requestId,
    );
  }

  return Response.json(
    { ...state, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request, { params }: RouteContext) {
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
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested shop is unavailable.",
      requestId,
    );
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(
      401,
      "UNAUTHENTICATED",
      "Sign in to update the storefront profile.",
      requestId,
    );
  }
  if (!session.user.hasTotp || !session.mfaVerifiedAt) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Verify two-factor authentication before changing the storefront profile.",
      requestId,
    );
  }

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) {
    return authorization.response;
  }

  const parsedBody = await parseJsonObject(request, requestId);
  if (parsedBody.response) {
    return parsedBody.response;
  }

  const before = await loadStorefrontState(shopId);
  if (!before) {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested shop is unavailable.",
      requestId,
    );
  }

  const parsed = parseStorefrontPatch(parsedBody.body, before.profile);
  if ("fieldErrors" in parsed) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Check the storefront profile fields.",
      requestId,
      parsed.fieldErrors,
    );
  }

  if (parsed.draftVersion !== before.profile.draftVersion) {
    return versionConflictResponse(requestId);
  }

  try {
    await getPrismaClient().$transaction(async (transaction) => {
      const lockedShop = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Shop" WHERE "id" = ${shopId} FOR UPDATE
      `;
      if (lockedShop.length !== 1) {
        throw new MissingShopError();
      }

      const current = await transaction.storefrontProfile.findUnique({
        where: { shopId },
        select: { id: true, draftVersion: true },
      });
      const currentVersion = current?.draftVersion ?? 0;
      if (currentVersion !== parsed.draftVersion) {
        throw new VersionConflictError();
      }

      const data = {
        displayName: parsed.content.displayName,
        story: parsed.content.story,
        contact: parsed.content.contact as Prisma.InputJsonValue,
        hours: parsed.content.hours as Prisma.InputJsonValue,
        policies: parsed.content.policies as Prisma.InputJsonValue,
        socialLinks: parsed.content.socialLinks as Prisma.InputJsonValue,
        themeToken: parsed.content.themeToken,
        catalogVisible: parsed.content.catalogVisible,
      };

      let profileId: string;
      if (current) {
        const updated = await transaction.storefrontProfile.updateMany({
          where: { id: current.id, draftVersion: currentVersion },
          data: { ...data, draftVersion: { increment: 1 } },
        });
        if (updated.count !== 1) {
          throw new VersionConflictError();
        }
        profileId = current.id;
      } else {
        const created = await transaction.storefrontProfile.create({
          data: {
            shopId,
            ...data,
            draftVersion: 1,
          },
          select: { id: true },
        });
        profileId = created.id;
      }

      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: "storefront.profile_updated",
          resourceType: "storefront_profile",
          resourceId: profileId,
          reason: "Store owner updated the storefront draft profile.",
          requestId,
          metadata: {
            draftVersion: parsed.draftVersion + 1,
            fields: Object.keys(parsedBody.body).filter(
              (field) => field !== "draftVersion",
            ),
          },
        },
      });
    });
  } catch (error) {
    if (error instanceof MissingShopError) {
      return errorResponse(
        404,
        "NOT_FOUND",
        "The requested shop is unavailable.",
        requestId,
      );
    }
    if (error instanceof VersionConflictError) {
      return versionConflictResponse(requestId);
    }
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return versionConflictResponse(requestId);
    }
    throw error;
  }

  const state = await loadStorefrontState(shopId);
  if (!state) {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested shop is unavailable.",
      requestId,
    );
  }

  return Response.json(
    { ...state, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}

class VersionConflictError extends Error {
  constructor() {
    super("Storefront profile version conflict.");
    this.name = "VersionConflictError";
  }
}

class MissingShopError extends Error {
  constructor() {
    super("Shop not found.");
    this.name = "MissingShopError";
  }
}
