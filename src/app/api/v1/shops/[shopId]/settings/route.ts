import { randomUUID } from "node:crypto";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { normalizeBangladeshMobile } from "@/server/auth/bangladesh-phone";
import {
  authorizeShop,
  errorResponse,
  parseJsonObject,
  UUID_PATTERN,
} from "@/server/catalog/api";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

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
  if (authorization.response) return authorization.response;

  const shop = await getPrismaClient().shop.findUnique({
    where: { id: shopId },
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
      contactPhone: true,
      timezone: true,
      defaultLocale: true,
      currency: true,
      reviewStatus: true,
      serviceStatus: true,
      locations: {
        where: { isDefault: true },
        take: 1,
        select: { id: true, name: true, address: true },
      },
    },
  });

  if (!shop) {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested shop is unavailable.",
      requestId,
    );
  }

  return Response.json(
    {
      settings: {
        id: shop.id,
        name: shop.name,
        slug: shop.slug,
        businessType: shop.businessType,
        contactPhone: shop.contactPhone ?? "",
        timezone: shop.timezone,
        defaultLocale: shop.defaultLocale,
        currency: shop.currency,
        reviewStatus: shop.reviewStatus,
        serviceStatus: shop.serviceStatus,
        address: shop.locations[0]?.address ?? "",
      },
      requestId,
    },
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
      "Sign in to update shop settings.",
      requestId,
    );
  }
  if (!session.user.hasTotp || !session.mfaVerifiedAt) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Verify two-factor authentication before changing shop settings.",
      requestId,
    );
  }

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;

  const body = parsed.body;
  const fieldErrors: { field: string; message: string }[] = [];
  const allowedFields = new Set([
    "name",
    "businessType",
    "contactPhone",
    "timezone",
    "defaultLocale",
    "address",
  ]);
  for (const field of Object.keys(body)) {
    if (!allowedFields.has(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const businessType =
    typeof body.businessType === "string" ? body.businessType.trim() : "";
  const rawPhone =
    typeof body.contactPhone === "string" ? body.contactPhone.trim() : "";
  const contactPhone = rawPhone ? normalizeBangladeshMobile(rawPhone) : null;
  const timezone =
    typeof body.timezone === "string" ? body.timezone.trim() : "";
  const defaultLocale =
    body.defaultLocale === "bn" || body.defaultLocale === "en"
      ? body.defaultLocale
      : null;
  const address = typeof body.address === "string" ? body.address.trim() : "";

  if (name.length < 2 || name.length > 100) {
    fieldErrors.push({
      field: "name",
      message: "Store name must be between 2 and 100 characters.",
    });
  }
  if (businessType.length < 2 || businessType.length > 80) {
    fieldErrors.push({
      field: "businessType",
      message: "Business type must be between 2 and 80 characters.",
    });
  }
  if (rawPhone && !contactPhone) {
    fieldErrors.push({
      field: "contactPhone",
      message: "Enter a valid Bangladesh mobile number.",
    });
  }
  if (!timezone || timezone.length > 64) {
    fieldErrors.push({
      field: "timezone",
      message: "Enter a valid time zone.",
    });
  }
  if (!defaultLocale) {
    fieldErrors.push({
      field: "defaultLocale",
      message: "Choose Bangla or English.",
    });
  }
  if (address.length < 5 || address.length > 300) {
    fieldErrors.push({
      field: "address",
      message: "Address must be between 5 and 300 characters.",
    });
  }

  if (fieldErrors.length > 0 || !defaultLocale) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Check the shop settings fields.",
      requestId,
      fieldErrors,
    );
  }

  const updated = await getPrismaClient().$transaction(async (transaction) => {
    const shop = await transaction.shop.update({
      where: { id: shopId },
      data: {
        name,
        businessType,
        contactPhone,
        timezone,
        defaultLocale,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        businessType: true,
        contactPhone: true,
        timezone: true,
        defaultLocale: true,
        currency: true,
        reviewStatus: true,
        serviceStatus: true,
      },
    });

    await transaction.location.updateMany({
      where: { shopId, isDefault: true },
      data: { address },
    });

    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "shop.settings_updated",
        resourceType: "shop",
        resourceId: shopId,
        reason: "Store owner updated shop settings.",
        requestId,
        metadata: { businessType, timezone, defaultLocale },
      },
    });

    return {
      ...shop,
      contactPhone: shop.contactPhone ?? "",
      address,
    };
  });

  return Response.json(
    { settings: updated, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
