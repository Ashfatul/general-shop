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

const LOW_STOCK_DEFAULT_THRESHOLD = 5;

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

  const authorization = await authorizeShop(shopId, "reports.read", requestId);
  if (authorization.response) return authorization.response;

  const database = getPrismaClient();

  const [shop, salesSummary, tenders, topLines, activeProductCount, stockLevels] =
    await Promise.all([
      database.shop.findUnique({
        where: { id: shopId },
        select: { currency: true },
      }),
      database.sale.aggregate({
        where: { shopId },
        _count: { _all: true },
        _sum: {
          subtotalMinor: true,
          taxMinor: true,
          totalMinor: true,
        },
      }),
      database.tender.groupBy({
        by: ["method", "status"],
        where: { sale: { shopId } },
        _sum: { amountMinor: true },
        _count: { _all: true },
      }),
      database.saleLine.groupBy({
        by: ["productName", "variantLabel"],
        where: { sale: { shopId } },
        _sum: { lineTotalMinor: true, quantity: true },
        orderBy: { _sum: { lineTotalMinor: "desc" } },
        take: 10,
      }),
      database.product.count({
        where: { shopId, isActive: true, archivedAt: null },
      }),
      database.stockBalance.findMany({
        where: { shopId },
        select: {
          onHand: true,
          reserved: true,
        },
      }),
    ]);

  const lowStockCount = stockLevels.filter((level) => {
    const available = level.onHand.sub(level.reserved);
    return available.lte(LOW_STOCK_DEFAULT_THRESHOLD);
  }).length;

  return Response.json(
    {
      currency: shop?.currency ?? "BDT",
      summary: {
        salesCount: salesSummary._count._all,
        subtotalMinor: (salesSummary._sum.subtotalMinor ?? BigInt(0)).toString(),
        taxMinor: (salesSummary._sum.taxMinor ?? BigInt(0)).toString(),
        totalMinor: (salesSummary._sum.totalMinor ?? BigInt(0)).toString(),
        activeProductCount,
        lowStockCount,
      },
      paymentMix: tenders.map((row) => ({
        method: row.method,
        status: row.status,
        count:
          typeof row._count === "object" && row._count !== null
            ? (row._count._all ?? 0)
            : 0,
        amountMinor: (row._sum?.amountMinor ?? BigInt(0)).toString(),
      })),
      topProducts: topLines.map((row) => ({
        productName: row.productName,
        variantLabel: row.variantLabel,
        quantity: (row._sum.quantity ?? 0).toString(),
        lineTotalMinor: (row._sum.lineTotalMinor ?? BigInt(0)).toString(),
      })),
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
