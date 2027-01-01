import { randomUUID } from "node:crypto";
import { StockMovementType } from "@/generated/prisma/client";
import {
  authorizeShop,
  errorResponse,
  UUID_PATTERN,
} from "@/server/catalog/api";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested shop is unavailable.",
      requestId,
    );
  }

  const authorization = await authorizeShop(shopId, "inventory.read", requestId);
  if (authorization.response) return authorization.response;

  const movements = await getPrismaClient().stockMovement.findMany({
    where: {
      shopId,
      type: StockMovementType.RECEIPT,
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      quantity: true,
      reason: true,
      requestId: true,
      createdAt: true,
      variant: {
        select: {
          label: true,
          unit: true,
          product: { select: { name: true } },
        },
      },
      actor: {
        select: { email: true },
      },
    },
  });

  return Response.json(
    {
      receipts: movements.map((entry) => ({
        id: entry.id,
        productName: entry.variant.product.name,
        variantLabel: entry.variant.label,
        unit: entry.variant.unit,
        quantity: entry.quantity.toString(),
        reason: entry.reason ?? "",
        referenceId: entry.requestId,
        receivedBy: entry.actor.email ?? "",
        createdAt: entry.createdAt.toISOString(),
      })),
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
