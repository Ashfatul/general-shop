import { randomUUID } from "node:crypto";
import {
  PlatformAccessDeniedError,
  PlatformAuthenticationRequiredError,
  PlatformMfaRequiredError,
  requireSuperAdmin,
} from "@/server/platform/platform-access";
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
      return {
        response: errorResponse(
          401,
          "UNAUTHENTICATED",
          "Sign in to manage stores.",
          requestId,
        ),
      } as const;
    }

    if (error instanceof PlatformMfaRequiredError) {
      return {
        response: errorResponse(
          403,
          "MFA_REQUIRED",
          "Verify two-factor authentication before managing stores.",
          requestId,
        ),
      } as const;
    }

    if (error instanceof PlatformAccessDeniedError) {
      return {
        response: errorResponse(
          403,
          "FORBIDDEN",
          "Only a platform super admin can manage stores.",
          requestId,
        ),
      } as const;
    }

    throw error;
  }
}

export async function GET(request: Request) {
  const requestId = randomUUID();
  const authorization = await authorize(requestId);
  if ("response" in authorization) {
    return authorization.response;
  }

  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim() ?? "";
  const limitParam = Number(url.searchParams.get("limit") ?? "50");
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(Math.trunc(limitParam), 1), 100)
    : 50;

  const stores = await getPrismaClient().shop.findMany({
    where: query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { slug: { contains: query, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: limit,
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
      contactPhone: true,
      timezone: true,
      defaultLocale: true,
      reviewStatus: true,
      serviceStatus: true,
      createdAt: true,
      createdBy: {
        select: { email: true },
      },
      locations: {
        where: { isDefault: true },
        take: 1,
        select: { address: true },
      },
      storefront: {
        select: {
          publishedAt: true,
          publishedVersion: true,
        },
      },
    },
  });

  return Response.json(
    {
      stores: stores.map((store) => ({
        id: store.id,
        name: store.name,
        slug: store.slug,
        businessType: store.businessType,
        contactPhone: store.contactPhone,
        timezone: store.timezone,
        defaultLocale: store.defaultLocale,
        reviewStatus: store.reviewStatus,
        serviceStatus: store.serviceStatus,
        createdAt: store.createdAt.toISOString(),
        ownerEmail: store.createdBy.email,
        address: store.locations[0]?.address ?? "",
        publishedAt: store.storefront?.publishedAt?.toISOString() ?? null,
        publishedVersion: store.storefront?.publishedVersion ?? null,
      })),
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
