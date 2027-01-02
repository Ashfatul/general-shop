import { randomUUID } from "node:crypto";
import {
  Prisma,
  StoreDomainState,
  StoreDomainType,
} from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import {
  domainVerificationValue,
  hashDomainVerificationValue,
  normalizeCustomDomain,
} from "@/server/storefront/custom-domain";
import {
  authorizeShop,
  errorResponse,
  UUID_PATTERN,
} from "@/server/catalog/api";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

function unauthorizedResponse(requestId: string) {
  return errorResponse(
    403,
    "MFA_REQUIRED",
    "Verify two-factor authentication before changing store domains.",
    requestId,
  );
}

export async function GET(_request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) {
    return authorization.response;
  }

  const domains = await getPrismaClient().storeDomain.findMany({
    where: { shopId, type: StoreDomainType.CUSTOM },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      hostname: true,
      state: true,
      createdAt: true,
      tlsReadyAt: true,
    },
  });

  return Response.json(
    {
      domains: domains.map((domain) => ({
        ...domain,
        createdAt: domain.createdAt.toISOString(),
        tlsReadyAt: domain.tlsReadyAt?.toISOString() ?? null,
        verificationValue:
          domain.state === StoreDomainState.PENDING_VERIFICATION
            ? domainVerificationValue(domain.id)
            : null,
      })),
      dnsTarget: {
        cname: process.env.PLATFORM_DOMAIN?.trim() || "localhost",
      },
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(
      403,
      "FORBIDDEN",
      "This request must come from the same origin.",
      requestId,
    );
  }

  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to manage store domains.", requestId);
  }
  if (session.user.hasTotp && !session.mfaVerifiedAt) {
    return unauthorizedResponse(requestId);
  }

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) {
    return authorization.response;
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
  if (Object.keys(body).some((key) => key !== "hostname")) {
    return errorResponse(400, "VALIDATION_ERROR", "Only hostname is supported.", requestId);
  }
  const hostname =
    typeof body.hostname === "string"
      ? normalizeCustomDomain(body.hostname)
      : null;
  if (!hostname) {
    return Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Enter a valid external domain hostname.",
          fieldErrors: [{ field: "hostname", message: "Enter a valid external domain hostname." }],
          requestId,
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const id = randomUUID();
  const verificationValue = domainVerificationValue(id);
  try {
    const result = await getPrismaClient().$transaction(async (transaction) => {
      await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Shop" WHERE "id" = ${shopId} FOR UPDATE
      `;
      const existing = await transaction.storeDomain.findFirst({
        where: { shopId, type: StoreDomainType.CUSTOM },
        select: { id: true },
      });
      if (existing) {
        return { kind: "already-configured" as const };
      }

      const domain = await transaction.storeDomain.create({
        data: {
          id,
          shopId,
          hostname,
          type: StoreDomainType.CUSTOM,
          isPrimary: true,
          state: StoreDomainState.PENDING_VERIFICATION,
          dnsChallengeHash: hashDomainVerificationValue(verificationValue),
        },
        select: { id: true, hostname: true, state: true, createdAt: true },
      });
      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: "store_domain.created",
          resourceType: "store_domain",
          resourceId: domain.id,
          reason: "Store owner registered a custom domain for DNS verification.",
          requestId,
          metadata: { hostname, state: domain.state },
        },
      });
      return { kind: "created" as const, domain };
    });

    if (result.kind === "already-configured") {
      return errorResponse(
        409,
        "CONFLICT",
        "This store already has a custom domain configured.",
        requestId,
      );
    }

    return Response.json(
      {
        domain: {
          ...result.domain,
          createdAt: result.domain.createdAt.toISOString(),
          tlsReadyAt: null,
          verificationValue,
        },
        requestId,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return errorResponse(409, "CONFLICT", "That domain is already connected to a store.", requestId);
    }
    throw error;
  }
}
