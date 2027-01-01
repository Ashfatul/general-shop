import { randomUUID } from "node:crypto";
import { hasSameOrigin } from "@/server/auth/csrf";
import {
  createDemoSession,
  DemoAccountUnavailableError,
  isDemoRole,
} from "@/server/auth/demo-accounts";
import { sessionCookie } from "@/server/auth/session";

export const dynamic = "force-dynamic";

function errorResponse(status: number, code: string, message: string, requestId: string) {
  return Response.json(
    { error: { code, message, fieldErrors: [], requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(
      403,
      "FORBIDDEN",
      "This request must come from the same origin.",
      requestId,
    );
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
      "Choose a supported demo account.",
      requestId,
    );
  }

  const body = payload as Record<string, unknown>;
  if (
    Object.keys(body).length !== 1 ||
    !isDemoRole(body.role)
  ) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Choose a supported demo account.",
      requestId,
    );
  }

  try {
    const { token, expiresAt } = await createDemoSession(body.role);
    return Response.json(
      { authenticated: true, demo: true, requestId },
      {
        headers: {
          "Cache-Control": "no-store",
          "Set-Cookie": sessionCookie(token, expiresAt),
        },
      },
    );
  } catch (error) {
    if (error instanceof DemoAccountUnavailableError) {
      return errorResponse(
        503,
        "DEMO_UNAVAILABLE",
        error.message,
        requestId,
      );
    }
    throw error;
  }
}
