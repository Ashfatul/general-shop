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
import {
  getSystemSetting,
  normalizePaymentSettings,
} from "@/server/system/settings";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

async function serializeSettings(shopId: string) {
  const database = getPrismaClient();
  const [shop, system] = await Promise.all([
    database.shop.findUnique({
      where: { id: shopId },
      select: {
        id: true,
        name: true,
        slug: true,
        businessType: true,
        description: true,
        contactPhone: true,
        timezone: true,
        defaultLocale: true,
        currency: true,
        defaultTaxRateBps: true,
        useSystemTax: true,
        paymentSettings: true,
        reviewStatus: true,
        serviceStatus: true,
        locations: {
          where: { isDefault: true },
          take: 1,
          select: { id: true, name: true, address: true },
        },
      },
    }),
    getSystemSetting(),
  ]);
  if (!shop) return null;
  return {
    id: shop.id,
    name: shop.name,
    slug: shop.slug,
    businessType: shop.businessType,
    description: shop.description ?? "",
    contactPhone: shop.contactPhone ?? "",
    timezone: shop.timezone,
    defaultLocale: shop.defaultLocale,
    currency: shop.currency,
    defaultTaxRateBps: shop.defaultTaxRateBps,
    useSystemTax: shop.useSystemTax,
    paymentSettings: normalizePaymentSettings(shop.paymentSettings),
    reviewStatus: shop.reviewStatus,
    serviceStatus: shop.serviceStatus,
    address: shop.locations[0]?.address ?? "",
    systemDefaults: {
      systemName: system.systemName,
      description: system.description,
      currency: system.currency,
      defaultTaxRateBps: system.defaultTaxRateBps,
      timezone: system.timezone,
      defaultLocale: system.defaultLocale,
      paymentSettings: system.paymentSettings,
    },
  };
}

export async function GET(_request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) return authorization.response;

  const settings = await serializeSettings(shopId);
  if (!settings) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }
  return Response.json(
    { settings, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }

  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to update shop settings.", requestId);
  }
  if (session.user.hasTotp && !session.mfaVerifiedAt) {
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
    "description",
    "contactPhone",
    "timezone",
    "defaultLocale",
    "address",
    "currency",
    "defaultTaxRateBps",
    "useSystemTax",
    "paymentSettings",
  ]);
  for (const field of Object.keys(body)) {
    if (!allowedFields.has(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  const database = getPrismaClient();
  const current = await database.shop.findUnique({
    where: { id: shopId },
    select: {
      name: true,
      businessType: true,
      description: true,
      contactPhone: true,
      timezone: true,
      defaultLocale: true,
      currency: true,
      defaultTaxRateBps: true,
      useSystemTax: true,
      paymentSettings: true,
      locations: {
        where: { isDefault: true },
        take: 1,
        select: { id: true, address: true },
      },
    },
  });
  if (!current) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const name =
    body.name === undefined
      ? current.name
      : typeof body.name === "string"
        ? body.name.trim()
        : "";
  const businessType =
    body.businessType === undefined
      ? current.businessType ?? ""
      : typeof body.businessType === "string"
        ? body.businessType.trim()
        : "";
  const description =
    body.description === undefined
      ? current.description ?? ""
      : typeof body.description === "string"
        ? body.description.trim()
        : "";
  const rawPhone =
    body.contactPhone === undefined
      ? current.contactPhone ?? ""
      : typeof body.contactPhone === "string"
        ? body.contactPhone.trim()
        : "";
  const contactPhone = rawPhone ? normalizeBangladeshMobile(rawPhone) : null;
  const timezone =
    body.timezone === undefined
      ? current.timezone
      : typeof body.timezone === "string"
        ? body.timezone.trim()
        : "";
  const defaultLocale =
    body.defaultLocale === undefined
      ? current.defaultLocale
      : body.defaultLocale === "bn" || body.defaultLocale === "en"
        ? body.defaultLocale
        : null;
  const address =
    body.address === undefined
      ? current.locations[0]?.address ?? ""
      : typeof body.address === "string"
        ? body.address.trim()
        : "";
  const currency =
    body.currency === undefined
      ? current.currency
      : typeof body.currency === "string" && /^[A-Za-z]{3}$/.test(body.currency.trim())
        ? body.currency.trim().toUpperCase()
        : "";
  const defaultTaxRateBps =
    body.defaultTaxRateBps === undefined
      ? current.defaultTaxRateBps
      : body.defaultTaxRateBps;
  const useSystemTax =
    body.useSystemTax === undefined
      ? current.useSystemTax
      : typeof body.useSystemTax === "boolean"
        ? body.useSystemTax
        : null;
  const paymentSettings =
    body.paymentSettings === undefined
      ? normalizePaymentSettings(current.paymentSettings)
      : normalizePaymentSettings(body.paymentSettings);

  if (name.length < 2 || name.length > 100) {
    fieldErrors.push({ field: "name", message: "Store name must be between 2 and 100 characters." });
  }
  if (businessType.length < 2 || businessType.length > 80) {
    fieldErrors.push({ field: "businessType", message: "Business type must be between 2 and 80 characters." });
  }
  if (description.length > 600) {
    fieldErrors.push({ field: "description", message: "Description must be at most 600 characters." });
  }
  if (rawPhone && !contactPhone) {
    fieldErrors.push({ field: "contactPhone", message: "Enter a valid Bangladesh mobile number." });
  }
  let validTimezone = false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
    validTimezone = timezone.length > 0 && timezone.length <= 64;
  } catch {
    validTimezone = false;
  }
  if (!validTimezone) {
    fieldErrors.push({ field: "timezone", message: "Enter a valid time zone, such as Asia/Dhaka." });
  }
  if (!defaultLocale) {
    fieldErrors.push({ field: "defaultLocale", message: "Choose Bangla or English." });
  }
  if (address.length < 5 || address.length > 300) {
    fieldErrors.push({ field: "address", message: "Address must be between 5 and 300 characters." });
  }
  if (!currency) {
    fieldErrors.push({ field: "currency", message: "Enter a 3-letter currency code." });
  }
  if (
    typeof defaultTaxRateBps !== "number" ||
    !Number.isInteger(defaultTaxRateBps) ||
    defaultTaxRateBps < 0 ||
    defaultTaxRateBps > 10_000
  ) {
    fieldErrors.push({ field: "defaultTaxRateBps", message: "Tax rate must be a whole number from 0 to 10000 basis points." });
  }
  if (useSystemTax === null) {
    fieldErrors.push({ field: "useSystemTax", message: "Choose whether to use the system default tax." });
  }

  if (fieldErrors.length > 0 || !defaultLocale || useSystemTax === null) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the shop settings fields.", requestId, fieldErrors);
  }

  const updated = await database.$transaction(async (transaction) => {
    const shop = await transaction.shop.update({
      where: { id: shopId },
      data: {
        name,
        businessType,
        description: description || null,
        contactPhone,
        timezone,
        defaultLocale,
        currency,
        defaultTaxRateBps: defaultTaxRateBps as number,
        useSystemTax,
        paymentSettings,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        businessType: true,
        description: true,
        contactPhone: true,
        timezone: true,
        defaultLocale: true,
        currency: true,
        defaultTaxRateBps: true,
        useSystemTax: true,
        paymentSettings: true,
        reviewStatus: true,
        serviceStatus: true,
      },
    });

    if (current.locations[0]) {
      await transaction.location.updateMany({
        where: { shopId, isDefault: true },
        data: { address },
      });
    }

    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "shop.settings_updated",
        resourceType: "shop",
        resourceId: shopId,
        reason: "Shop member updated shop settings.",
        requestId,
        metadata: {
          businessType,
          timezone,
          defaultLocale,
          currency,
          defaultTaxRateBps,
          useSystemTax,
        },
      },
    });

    return shop;
  });

  const settings = await serializeSettings(shopId);
  return Response.json(
    { settings: settings ?? { ...updated, address }, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
