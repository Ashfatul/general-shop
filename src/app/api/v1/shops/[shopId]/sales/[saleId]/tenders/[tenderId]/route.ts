import { randomUUID } from "node:crypto";
import { TenderStatus } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import {
  authorizeShop,
  errorResponse,
  parseJsonObject,
  unsupportedFields,
  UUID_PATTERN,
} from "@/server/catalog/api";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string; saleId: string; tenderId: string }>;
};

export async function POST(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }

  const { shopId, saleId, tenderId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(saleId) || !UUID_PATTERN.test(tenderId)) {
    return errorResponse(404, "NOT_FOUND", "The requested tender is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "payments.verify", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;
  const body = parsed.body;
  const fieldErrors = unsupportedFields(body, ["decision", "reason"]);
  const decision = body.decision === "confirm" || body.decision === "reject"
    ? body.decision
    : null;
  if (!decision) {
    fieldErrors.push({ field: "decision", message: "Choose whether to confirm or reject this payment." });
  }
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 3 || reason.length > 500) {
    fieldErrors.push({ field: "reason", message: "Enter a resolution reason from 3 to 500 characters." });
  }
  if (fieldErrors.length > 0 || !decision) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the payment resolution fields.", requestId, fieldErrors);
  }

  const prisma = getPrismaClient();
  const result = await prisma.$transaction(async (transaction) => {
    const tender = await transaction.tender.findFirst({
      where: { id: tenderId, saleId, sale: { shopId } },
      select: {
        id: true,
        method: true,
        status: true,
        amountMinor: true,
        sale: { select: { id: true, cashierId: true, receiptNumber: true } },
      },
    });
    if (!tender) return { kind: "not-found" as const };
    if (tender.sale.cashierId === authorization.access.userId) {
      return { kind: "self-verification" as const };
    }
    if (tender.status !== TenderStatus.PENDING_VERIFICATION) {
      return { kind: "already-resolved" as const };
    }

    const status = decision === "confirm" ? TenderStatus.CONFIRMED : TenderStatus.REJECTED;
    const resolvedAt = new Date();
    const updated = await transaction.tender.updateMany({
      where: {
        id: tender.id,
        saleId: tender.sale.id,
        status: TenderStatus.PENDING_VERIFICATION,
      },
      data: {
        status,
        verifiedAt: resolvedAt,
        verifiedById: authorization.access.userId,
        resolutionReason: reason,
      },
    });
    if (updated.count !== 1) return { kind: "already-resolved" as const };

    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: decision === "confirm" ? "payments.tender.verified" : "payments.tender.rejected",
        resourceType: "tender",
        resourceId: tender.id,
        reason,
        requestId,
        metadata: {
          saleId: tender.sale.id,
          receiptNumber: tender.sale.receiptNumber,
          method: tender.method,
          amountMinor: tender.amountMinor.toString(),
          decision,
        },
      },
    });
    return {
      kind: "resolved" as const,
      tender: {
        id: tender.id,
        saleId: tender.sale.id,
        method: tender.method,
        status,
        amountMinor: tender.amountMinor.toString(),
        verifiedAt: resolvedAt.toISOString(),
        resolutionReason: reason,
      },
    };
  });

  if (result.kind === "not-found") {
    return errorResponse(404, "NOT_FOUND", "The requested tender is unavailable.", requestId);
  }
  if (result.kind === "self-verification") {
    return errorResponse(403, "FORBIDDEN", "A cashier cannot verify their own sale's payment.", requestId);
  }
  if (result.kind === "already-resolved") {
    return errorResponse(409, "CONFLICT", "This payment is no longer pending verification.", requestId);
  }
  return Response.json(
    { tender: result.tender, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
