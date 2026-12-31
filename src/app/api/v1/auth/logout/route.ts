import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import {
  expiredSessionCookie,
  revokeSessionToken,
  SESSION_COOKIE_NAME,
} from "@/server/auth/session";
import { hasSameOrigin } from "@/server/auth/csrf";

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return Response.json(
      {
        error: {
          code: "FORBIDDEN",
          message: "This request must come from the same origin.",
          fieldErrors: [],
          requestId: randomUUID(),
        },
      },
      {
        status: 403,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  const cookieStore = await cookies();
  await revokeSessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);

  return new Response(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store",
      "Set-Cookie": expiredSessionCookie(),
    },
  });
}
