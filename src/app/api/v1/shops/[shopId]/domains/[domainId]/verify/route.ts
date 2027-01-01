import { resolveTxt } from "node:dns/promises";
import { randomUUID } from "node:crypto";
import {
  StoreDomainState,
  StoreDomainType,
} from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import {
  domainVerificationRecordName,
  matchesDomainVerificationValue,
} from "@/server/storefront/custom-domain";
import {
  authorizeShop,
  errorResponse,
  UUID_PATTERN,
} from "@/server/catalog/api";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string; domainId: string }>;
};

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

  const { shopId, domainId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(domainId)) {
    return errorResponse(404, "NOT_FOUND", "The requested domain is unavailable.", requestId);
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to verify store domains.", requestId);
  }
  if (!session.user.hasTotp || !session.mfaVerifiedAt) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Verify two-factor authentication before changing store domains.",
      requestId,
    );
  }

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) {
    return authorization.response;
  }

  const database = getPrismaClient();
  const domain = await database.storeDomain.findFirst({
    where: {
      id: domainId,
      shopId,
      type: StoreDomainType.CUSTOM,
    },
    select: {
      id: true,
      hostname: true,
      state: true,
      dnsChallengeHash: true,
    },
  });
  if (!domain) {
    return errorResponse(404, "NOT_FOUND", "The requested domain is unavailable.", requestId);
  }
  const expectedHash = domain.dnsChallengeHash;
  if (domain.state !== StoreDomainState.PENDING_VERIFICATION || !expectedHash) {
    return errorResponse(409, "CONFLICT", "This domain is not awaiting verification.", requestId);
  }

  let txtRecords: string[][];
  try {
    txtRecords = await resolveTxt(domainVerificationRecordName(domain.hostname));
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error.code === "ENOTFOUND" || error.code === "ENODATA")
    ) {
      return errorResponse(
        409,
        "DNS_NOT_READY",
        "The verification TXT record was not found. Add it and try again.",
        requestId,
      );
    }
    throw error;
  }

  const matches = txtRecords
    .map((record) => record.join(""))
    .some((value) => matchesDomainVerificationValue(expectedHash, value));
  if (!matches) {
    return errorResponse(
      409,
      "DNS_NOT_READY",
      "The verification TXT record does not match. Check its name and value.",
      requestId,
    );
  }

  const verifiedAt = new Date();
  const updated = await database.$transaction(async (transaction) => {
    const changed = await transaction.storeDomain.updateMany({
      where: {
        id: domain.id,
        shopId,
        state: StoreDomainState.PENDING_VERIFICATION,
      },
      data: {
        state: StoreDomainState.VERIFIED,
        verifiedAt,
      },
    });
    if (changed.count !== 1) {
      return false;
    }

    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "store_domain.verified",
        resourceType: "store_domain",
        resourceId: domain.id,
        reason: "DNS TXT ownership challenge was observed and verified.",
        requestId,
        metadata: { hostname: domain.hostname, state: StoreDomainState.VERIFIED },
      },
    });
    return true;
  });
  if (!updated) {
    return errorResponse(409, "CONFLICT", "The domain verification state changed. Reload and retry.", requestId);
  }

  return Response.json(
    {
      domain: {
        id: domain.id,
        hostname: domain.hostname,
        state: StoreDomainState.VERIFIED,
        verifiedAt: verifiedAt.toISOString(),
        tlsReadyAt: null,
      },
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
