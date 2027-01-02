import { randomUUID } from "node:crypto";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeBangladeshMobile } from "@/server/auth/bangladesh-phone";
import { getCurrentSession, sessionRequiresMfa } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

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

export async function GET() {
  const requestId = randomUUID();
  const session = await getCurrentSession();

  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to continue.", requestId);
  }
  if (sessionRequiresMfa(session)) {
    return errorResponse(403, "MFA_REQUIRED", "Verify two-factor authentication to continue.", requestId);
  }

  return Response.json(
    {
      user: session.user,
      session: {
        expiresAt: session.expiresAt.toISOString(),
        mfaVerifiedAt: session.mfaVerifiedAt?.toISOString() ?? null,
      },
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to update your profile.", requestId);
  }
  if (sessionRequiresMfa(session)) {
    return errorResponse(403, "MFA_REQUIRED", "Verify two-factor authentication to update your profile.", requestId);
  }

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
  const fieldErrors: { field: string; message: string }[] = [];
  for (const field of Object.keys(body)) {
    if (!["name", "phone", "locale"].includes(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > 100) {
    fieldErrors.push({ field: "name", message: "Name must be between 2 and 100 characters." });
  }
  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  const phone = rawPhone ? normalizeBangladeshMobile(rawPhone) : null;
  if (rawPhone && !phone) {
    fieldErrors.push({ field: "phone", message: "Enter a valid Bangladesh mobile number." });
  }
  const locale = body.locale === "bn" || body.locale === "en" ? body.locale : null;
  if (body.locale !== undefined && !locale) {
    fieldErrors.push({ field: "locale", message: "Choose Bangla or English." });
  }
  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the profile fields.", requestId, fieldErrors);
  }

  try {
    const updated = await getPrismaClient().user.update({
      where: { id: session.user.id },
      data: {
        name,
        ...(body.phone !== undefined ? { phone: phone ?? null } : {}),
        ...(locale ? { locale } : {}),
      },
      select: { id: true, name: true, phone: true, email: true, locale: true },
    });
    return Response.json(
      { user: updated, requestId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return errorResponse(409, "CONFLICT", "That phone number is already in use.", requestId);
  }
}
