import { randomUUID } from "node:crypto";
import { StoreDomainType } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { authorizeShop, errorResponse, UUID_PATTERN } from "@/server/catalog/api";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string; domainId: string }>;
};

export async function DELETE(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const { shopId, domainId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(domainId)) {
    return errorResponse(404, "NOT_FOUND", "The requested domain is unavailable.", requestId);
  }
  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to manage store domains.", requestId);
  }
  if (session.user.hasTotp && !session.mfaVerifiedAt) {
    return errorResponse(403, "MFA_REQUIRED", "Verify two-factor authentication before changing store domains.", requestId);
  }
  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) return authorization.response;

  const database = getPrismaClient();
  const domain = await database.storeDomain.findFirst({
    where: { id: domainId, shopId, type: StoreDomainType.CUSTOM },
    select: { id: true, hostname: true },
  });
  if (!domain) {
    return errorResponse(404, "NOT_FOUND", "The requested domain is unavailable.", requestId);
  }
  await database.$transaction(async (transaction) => {
    await transaction.storeDomain.delete({ where: { id: domain.id } });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "store_domain.deleted",
        resourceType: "store_domain",
        resourceId: domain.id,
        reason: "Store owner removed a custom domain.",
        requestId,
        metadata: { hostname: domain.hostname },
      },
    });
  });
  return Response.json({ deleted: true, requestId }, { headers: { "Cache-Control": "no-store" } });
}
