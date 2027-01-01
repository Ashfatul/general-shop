import { randomUUID } from "node:crypto";
import { authorizeShop, errorResponse, UUID_PATTERN } from "@/server/catalog/api";
import { getPrismaClient } from "@/server/db/client";
import { saleSelect, serializeSale } from "@/server/sales/serialization";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string; saleId: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId, saleId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(saleId)) {
    return errorResponse(404, "NOT_FOUND", "The requested receipt is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "sales.read", requestId);
  if (authorization.response) return authorization.response;

  const sale = await getPrismaClient().sale.findFirst({
    where: { id: saleId, shopId },
    select: saleSelect,
  });
  if (!sale) {
    return errorResponse(404, "NOT_FOUND", "The requested receipt is unavailable.", requestId);
  }

  return Response.json(
    { sale: serializeSale(sale), requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
