import { randomUUID } from "node:crypto";
import {
  MembershipStatus,
  PlatformRole,
  UserStatus,
} from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeEmailAddress } from "@/server/auth/email";
import { hashPassword, isValidPassword } from "@/server/auth/password";
import { isAvailableStoreSlugFormat } from "@/server/storefront/slug";
import { createDefaultShopRoles } from "@/server/tenancy/default-shop-roles";
import {
  normalizePaymentSettings,
  needsSystemSetup,
} from "@/server/system/settings";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

function error(message: string, requestId: string, status = 400) {
  return Response.json(
    { error: { code: "VALIDATION_ERROR", message, fieldErrors: [], requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function isValidTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return error("This request must come from the same origin.", requestId, 403);
  }
  if (!(await needsSystemSetup())) {
    return error("System setup has already been completed.", requestId, 409);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return error("Request body must be valid JSON.", requestId);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return error("Request body must be a JSON object.", requestId);
  }

  const body = payload as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = normalizeEmailAddress(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  const systemName =
    typeof body.systemName === "string" && body.systemName.trim()
      ? body.systemName.trim()
      : "General Shop";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const currency =
    typeof body.currency === "string" && /^[A-Za-z]{3}$/.test(body.currency.trim())
      ? body.currency.trim().toUpperCase()
      : "BDT";
  const taxBps =
    typeof body.defaultTaxRateBps === "number" &&
    Number.isInteger(body.defaultTaxRateBps) &&
    body.defaultTaxRateBps >= 0 &&
    body.defaultTaxRateBps <= 10_000
      ? body.defaultTaxRateBps
      : 0;
  const timezone =
    typeof body.timezone === "string" && body.timezone.trim()
      ? body.timezone.trim()
      : "Asia/Dhaka";
  const defaultLocale = body.defaultLocale === "bn" ? "bn" : "en";
  const supportEmail =
    typeof body.supportEmail === "string" ? body.supportEmail.trim() : "";
  const supportPhone =
    typeof body.supportPhone === "string" ? body.supportPhone.trim() : "";
  const storeName =
    typeof body.storeName === "string" ? body.storeName.trim() : "";
  const storeSlug =
    typeof body.storeSlug === "string"
      ? body.storeSlug.trim().toLowerCase()
      : "";
  const storeBusinessType =
    typeof body.storeBusinessType === "string" && body.storeBusinessType.trim()
      ? body.storeBusinessType.trim()
      : "General retail";
  const storeAddress =
    typeof body.storeAddress === "string" ? body.storeAddress.trim() : "";

  if (name.length < 2 || name.length > 100) return error("Enter the super admin name.", requestId);
  if (!email) return error("Enter a valid super admin email.", requestId);
  if (!isValidPassword(password)) {
    return error("Password must be between 12 and 128 characters.", requestId);
  }
  if (systemName.length < 2 || systemName.length > 100) {
    return error("System name must be between 2 and 100 characters.", requestId);
  }
  if (!isValidTimezone(timezone)) return error("Enter a valid timezone.", requestId);
  if (storeName.length < 2 || storeName.length > 100) {
    return error("Initial store name must be between 2 and 100 characters.", requestId);
  }
  if (!isAvailableStoreSlugFormat(storeSlug)) {
    return error("Choose a valid 3–40 character store subdomain.", requestId);
  }
  if (storeAddress.length < 5 || storeAddress.length > 300) {
    return error("Initial store address must be between 5 and 300 characters.", requestId);
  }

  const database = getPrismaClient();
  const existingUser = await database.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    return error("An account already exists for that email address.", requestId, 409);
  }
  const existingSlug = await database.shop.findUnique({
    where: { slug: storeSlug },
    select: { id: true },
  });
  if (existingSlug) {
    return error("That store subdomain is already in use.", requestId, 409);
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  await database.$transaction(async (transaction) => {
    const user = await transaction.user.create({
      data: {
        name,
        email,
        locale: defaultLocale === "bn" ? "bn" : "en",
        status: UserStatus.ACTIVE,
        emailVerifiedAt: now,
        credential: { create: { passwordHash } },
      },
      select: { id: true },
    });

    await transaction.platformRoleGrant.create({
      data: {
        userId: user.id,
        role: PlatformRole.SUPER_ADMIN,
        grantedById: user.id,
        reason: "Initial system setup wizard super admin.",
      },
    });

    await transaction.systemSetting.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        systemName,
        description: description || null,
        currency,
        defaultTaxRateBps: taxBps,
        timezone,
        defaultLocale,
        supportEmail: supportEmail || null,
        supportPhone: supportPhone || null,
        paymentSettings: normalizePaymentSettings(null),
      },
      update: {
        systemName,
        description: description || null,
        currency,
        defaultTaxRateBps: taxBps,
        timezone,
        defaultLocale,
        supportEmail: supportEmail || null,
        supportPhone: supportPhone || null,
      },
    });

    const shop = await transaction.shop.create({
      data: {
        createdById: user.id,
        name: storeName,
        slug: storeSlug,
        businessType: storeBusinessType,
        description,
        currency,
        timezone,
        defaultLocale,
        defaultTaxRateBps: taxBps,
        useSystemTax: true,
        paymentSettings: normalizePaymentSettings(null),
      },
      select: { id: true },
    });

    const ownerRoleId = await createDefaultShopRoles(transaction, shop.id);
    await transaction.location.create({
      data: {
        shopId: shop.id,
        name: "Main location",
        address: storeAddress,
        isDefault: true,
      },
    });
    await transaction.membership.create({
      data: {
        shopId: shop.id,
        userId: user.id,
        roleId: ownerRoleId,
        status: MembershipStatus.ACTIVE,
        acceptedAt: now,
      },
    });
    await transaction.platformAuditEvent.create({
      data: {
        actorId: user.id,
        action: "system.setup.completed",
        resourceType: "system",
        resourceId: shop.id,
        reason: "Initial setup wizard completed.",
        requestId,
        metadata: { systemName, storeSlug, currency, defaultTaxRateBps: taxBps },
      },
    });
  });

  return Response.json(
    { completed: true, requestId },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
