import { randomUUID } from "node:crypto";
import {
  ShopAccessDeniedError,
  ShopAuthenticationRequiredError,
  ShopMfaRequiredError,
  requireShopPermission,
} from "@/server/tenancy/shop-access";

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type FieldError = { field: string; message: string };

export function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
  fieldErrors: FieldError[] = [],
) {
  return Response.json(
    { error: { code, message, fieldErrors, requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function authorizeShop(
  shopId: string,
  permission: string,
  requestId = randomUUID(),
) {
  try {
    const access = await requireShopPermission(shopId, permission);
    return { access, response: null } as const;
  } catch (error) {
    if (error instanceof ShopAuthenticationRequiredError) {
      return {
        access: null,
        response: errorResponse(
          401,
          "UNAUTHENTICATED",
          "Sign in to access this shop.",
          requestId,
        ),
      } as const;
    }

    if (error instanceof ShopMfaRequiredError) {
      return {
        access: null,
        response: errorResponse(
          403,
          "MFA_REQUIRED",
          "Verify two-factor authentication to continue.",
          requestId,
        ),
      } as const;
    }

    if (error instanceof ShopAccessDeniedError) {
      return {
        access: null,
        response: errorResponse(
          403,
          "FORBIDDEN",
          "You do not have permission to access this shop resource.",
          requestId,
        ),
      } as const;
    }

    throw error;
  }
}

export async function parseJsonObject(
  request: Request,
  requestId: string,
  maxBytes = 32_768,
) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maxBytes) {
    return {
      body: null,
      response: errorResponse(
        413,
        "PAYLOAD_TOO_LARGE",
        "Request body exceeds the allowed size.",
        requestId,
      ),
    } as const;
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return {
      body: null,
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Request body must be valid JSON.",
        requestId,
      ),
    } as const;
  }

  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload)
  ) {
    return {
      body: null,
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Request body must be a JSON object.",
        requestId,
      ),
    } as const;
  }

  return { body: payload as Record<string, unknown>, response: null } as const;
}

export function unsupportedFields(
  body: Record<string, unknown>,
  allowed: string[],
): FieldError[] {
  return Object.keys(body)
    .filter((field) => !allowed.includes(field))
    .map((field) => ({ field, message: "This field is not supported." }));
}
