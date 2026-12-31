import { randomUUID } from "node:crypto";
import { getCurrentSession } from "@/server/auth/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSession();

  if (!session) {
    return Response.json(
      {
        error: {
          code: "UNAUTHENTICATED",
          message: "Sign in to continue.",
          fieldErrors: [],
          requestId: randomUUID(),
        },
      },
      {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  return Response.json(
    {
      user: session.user,
      session: {
        expiresAt: session.expiresAt.toISOString(),
        mfaVerifiedAt: session.mfaVerifiedAt?.toISOString() ?? null,
      },
    },
    {
      headers: { "Cache-Control": "no-store" },
    },
  );
}
