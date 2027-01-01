import { randomUUID } from "node:crypto";
import {
  ShopReviewStatus,
  ShopServiceStatus,
  StoreStatusMachine,
} from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import {
  PlatformAccessDeniedError,
  PlatformAuthenticationRequiredError,
  PlatformMfaRequiredError,
  requireSuperAdmin,
} from "@/server/platform/platform-access";
import { getPrismaClient } from "@/server/db/client";
import { UUID_PATTERN } from "@/server/catalog/api";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

const ALLOWED_REVIEW_STATUSES = new Set<ShopReviewStatus>([
  ShopReviewStatus.DRAFT,
  ShopReviewStatus.PENDING,
  ShopReviewStatus.CHANGES_REQUESTED,
  ShopReviewStatus.APPROVED,
  ShopReviewStatus.REJECTED,
]);

const ALLOWED_SERVICE_STATUSES = new Set<ShopServiceStatus>([
  ShopServiceStatus.SETUP_ONLY,
  ShopServiceStatus.ACTIVE,
  ShopServiceStatus.READ_ONLY,
  ShopServiceStatus.SUSPENDED,
  ShopServiceStatus.CLOSED,
]);

function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
  fieldErrors: { field: string; message: string }[] = [],
) {
  return Response.json(
    { error: { code, message, fieldErrors, requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function authorize(requestId: string) {
  try {
    return { actor: await requireSuperAdmin() } as const;
  } catch (error) {
    if (error instanceof PlatformAuthenticationRequiredError) {
      return {
        response: errorResponse(
          401,
          "UNAUTHENTICATED",
          "Sign in to manage stores.",
          requestId,
        ),
      } as const;
    }

    if (error instanceof PlatformMfaRequiredError) {
      return {
        response: errorResponse(
          403,
          "MFA_REQUIRED",
          "Verify two-factor authentication before managing stores.",
          requestId,
        ),
      } as const;
    }

    if (error instanceof PlatformAccessDeniedError) {
      return {
        response: errorResponse(
          403,
          "FORBIDDEN",
          "Only a platform super admin can manage stores.",
          requestId,
        ),
      } as const;
    }

    throw error;
  }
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
      "The requested store is unavailable.",
      requestId,
    );
  }

  const authorization = await authorize(requestId);
  if ("response" in authorization) {
    return authorization.response;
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
  const allowedFields = new Set(["reviewStatus", "serviceStatus", "reason"]);
  const fieldErrors: { field: string; message: string }[] = [];

  for (const field of Object.keys(body)) {
    if (!allowedFields.has(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  const reviewStatus = body.reviewStatus as ShopReviewStatus | undefined;
  const serviceStatus = body.serviceStatus as ShopServiceStatus | undefined;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";

  if (reviewStatus === undefined && serviceStatus === undefined) {
    fieldErrors.push({
      field: "reviewStatus",
      message: "Provide a reviewStatus or serviceStatus update.",
    });
  }

  if (
    reviewStatus !== undefined &&
    !ALLOWED_REVIEW_STATUSES.has(reviewStatus)
  ) {
    fieldErrors.push({
      field: "reviewStatus",
      message: "Choose a valid review status.",
    });
  }

  if (
    serviceStatus !== undefined &&
    !ALLOWED_SERVICE_STATUSES.has(serviceStatus)
  ) {
    fieldErrors.push({
      field: "serviceStatus",
      message: "Choose a valid service status.",
    });
  }

  if (reason.length < 5 || reason.length > 500) {
    fieldErrors.push({
      field: "reason",
      message: "Provide a reason between 5 and 500 characters.",
    });
  }

  if (fieldErrors.length > 0) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Check the store status update fields.",
      requestId,
      fieldErrors,
    );
  }

  const result = await getPrismaClient().$transaction(async (transaction) => {
    const locked = await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Shop" WHERE "id" = ${shopId} FOR UPDATE
    `;
    if (locked.length !== 1) {
      return null;
    }

    const existing = await transaction.shop.findUnique({
      where: { id: shopId },
      select: {
        id: true,
        reviewStatus: true,
        serviceStatus: true,
      },
    });
    if (!existing) {
      return null;
    }

    const nextReviewStatus = reviewStatus ?? existing.reviewStatus;
    const nextServiceStatus = serviceStatus ?? existing.serviceStatus;
    const historyRows: {
      shopId: string;
      actorId: string;
      machine: StoreStatusMachine;
      fromState: string;
      toState: string;
      reason: string;
      requestId: string;
    }[] = [];

    if (nextReviewStatus !== existing.reviewStatus) {
      historyRows.push({
        shopId,
        actorId: authorization.actor.userId,
        machine: StoreStatusMachine.REVIEW,
        fromState: existing.reviewStatus,
        toState: nextReviewStatus,
        reason,
        requestId,
      });
    }

    if (nextServiceStatus !== existing.serviceStatus) {
      historyRows.push({
        shopId,
        actorId: authorization.actor.userId,
        machine: StoreStatusMachine.SERVICE,
        fromState: existing.serviceStatus,
        toState: nextServiceStatus,
        reason,
        requestId,
      });
    }

    const updated = await transaction.shop.update({
      where: { id: shopId },
      data: {
        reviewStatus: nextReviewStatus,
        serviceStatus: nextServiceStatus,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        businessType: true,
        contactPhone: true,
        timezone: true,
        defaultLocale: true,
        reviewStatus: true,
        serviceStatus: true,
        createdAt: true,
        createdBy: { select: { email: true } },
        locations: {
          where: { isDefault: true },
          take: 1,
          select: { address: true },
        },
        storefront: {
          select: {
            publishedAt: true,
            publishedVersion: true,
          },
        },
      },
    });

    if (historyRows.length > 0) {
      await transaction.storeStatusHistory.createMany({ data: historyRows });
    }

    await transaction.platformAuditEvent.create({
      data: {
        actorId: authorization.actor.userId,
        action: "store.status.updated",
        resourceType: "shop",
        resourceId: shopId,
        reason,
        requestId,
        metadata: {
          fromReviewStatus: existing.reviewStatus,
          toReviewStatus: nextReviewStatus,
          fromServiceStatus: existing.serviceStatus,
          toServiceStatus: nextServiceStatus,
        },
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      businessType: updated.businessType,
      contactPhone: updated.contactPhone,
      timezone: updated.timezone,
      defaultLocale: updated.defaultLocale,
      reviewStatus: updated.reviewStatus,
      serviceStatus: updated.serviceStatus,
      createdAt: updated.createdAt.toISOString(),
      ownerEmail: updated.createdBy.email,
      address: updated.locations[0]?.address ?? "",
      publishedAt: updated.storefront?.publishedAt?.toISOString() ?? null,
      publishedVersion: updated.storefront?.publishedVersion ?? null,
    };
  });

  if (!result) {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested store is unavailable.",
      requestId,
    );
  }

  return Response.json(
    { store: result, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
