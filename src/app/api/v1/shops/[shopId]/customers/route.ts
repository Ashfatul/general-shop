import { randomUUID } from "node:crypto";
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

  const authorization = await authorizeShop(shopId, "customers.read", requestId);
  if (authorization.response) return authorization.response;

  const [shop, recentSales] = await Promise.all([
    getPrismaClient().shop.findUnique({
      where: { id: shopId },
      select: { currency: true },
    }),
    getPrismaClient().sale.findMany({
      where: { shopId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        receiptNumber: true,
        businessDate: true,
        totalMinor: true,
        status: true,
        createdAt: true,
        tenders: { select: { method: true, status: true } },
      },
    }),
  ]);

  return Response.json(
    {
      currency: shop?.currency ?? "BDT",
      activity: recentSales.map((sale) => ({
        id: sale.id,
        receiptNumber: sale.receiptNumber,
        businessDate: sale.businessDate,
        totalMinor: sale.totalMinor.toString(),
        status: sale.status,
        paymentMethods: sale.tenders.map((t) => `${t.method} (${t.status})`),
      })),
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
