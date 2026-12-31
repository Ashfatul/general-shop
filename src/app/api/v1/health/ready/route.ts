import { randomUUID } from "node:crypto";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = randomUUID();

  try {
    await getPrismaClient().$queryRaw`SELECT 1`;

    return Response.json(
      { status: "ok", dependency: "database" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Database readiness probe failed", {
      requestId,
      errorType: error instanceof Error ? error.name : "UnknownError",
    });

    return Response.json(
      { status: "not_ready", dependency: "database", requestId },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
