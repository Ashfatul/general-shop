import { randomUUID } from "node:crypto";
import { isAvailableStoreSlugFormat, STORE_SLUG_PATTERN } from "@/server/storefront/slug";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestId = randomUUID();
  const slug = new URL(request.url).searchParams.get("slug")?.trim() ?? "";
  if (
    slug.length < 3 ||
    slug.length > 40 ||
    !STORE_SLUG_PATTERN.test(slug) ||
    slug !== slug.toLowerCase()
  ) {
    return Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Enter a valid platform subdomain.",
          requestId,
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isAvailableStoreSlugFormat(slug)) {
    return Response.json(
      { available: false, reason: "reserved", requestId },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const existing = await getPrismaClient().shop.findUnique({
    where: { slug },
    select: { id: true },
  });

  return Response.json(
    {
      available: !existing,
      reason: existing ? "taken" : null,
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
