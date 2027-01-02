import { randomUUID } from "node:crypto";
import { hasSameOrigin } from "@/server/auth/csrf";
import {
  PlatformAccessDeniedError,
  PlatformAuthenticationRequiredError,
  PlatformMfaRequiredError,
  requireSuperAdmin,
} from "@/server/platform/platform-access";
import {
  getSystemSetting,
  normalizePaymentSettings,
} from "@/server/system/settings";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
) {
  return Response.json(
    { error: { code, message, fieldErrors: [], requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function authorize(requestId: string) {
  try {
    return { actor: await requireSuperAdmin() } as const;
  } catch (error) {
    if (error instanceof PlatformAuthenticationRequiredError) {
      return { response: errorResponse(401, "UNAUTHENTICATED", "Sign in to manage system settings.", requestId) } as const;
    }
    if (error instanceof PlatformMfaRequiredError) {
      return { response: errorResponse(403, "MFA_REQUIRED", "Verify two-factor authentication first.", requestId) } as const;
    }
    if (error instanceof PlatformAccessDeniedError) {
      return { response: errorResponse(403, "FORBIDDEN", "Only a platform super admin can manage system settings.", requestId) } as const;
    }
    throw error;
  }
}

export async function GET() {
  const requestId = randomUUID();
  const authorization = await authorize(requestId);
  if ("response" in authorization) return authorization.response;
  const settings = await getSystemSetting();
  return Response.json({ settings, requestId }, { headers: { "Cache-Control": "no-store" } });
}

function isValidTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export async function PUT(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const authorization = await authorize(requestId);
  if ("response" in authorization) return authorization.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(400, "VALIDATION_ERROR", "Request body must be valid JSON.", requestId);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return errorResponse(400, "VALIDATION_ERROR", "Request body must be a JSON object.", requestId);
  }
  const body = payload as Record<string, unknown>;
  const systemName = typeof body.systemName === "string" ? body.systemName.trim() : "";
  if (systemName.length < 2 || systemName.length > 100) {
    return errorResponse(400, "VALIDATION_ERROR", "System name must be between 2 and 100 characters.", requestId);
  }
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
    typeof body.timezone === "string" && isValidTimezone(body.timezone.trim())
      ? body.timezone.trim()
      : "Asia/Dhaka";
  const defaultLocale = body.defaultLocale === "bn" ? "bn" : "en";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const supportEmail = typeof body.supportEmail === "string" ? body.supportEmail.trim() : "";
  const supportPhone = typeof body.supportPhone === "string" ? body.supportPhone.trim() : "";
  const paymentSettings = normalizePaymentSettings(body.paymentSettings);

  const database = getPrismaClient();
  await database.systemSetting.upsert({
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
      paymentSettings,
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
      paymentSettings,
    },
  });
  await database.platformAuditEvent.create({
    data: {
      actorId: authorization.actor.userId,
      action: "system.settings.updated",
      resourceType: "system",
      resourceId: "1",
      reason: "Super admin updated system settings.",
      requestId,
      metadata: { systemName, currency, defaultTaxRateBps: taxBps, timezone, defaultLocale },
    },
  });

  return Response.json(
    { settings: await getSystemSetting(), requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
