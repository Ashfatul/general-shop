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

const LOW_STOCK_DEFAULT_THRESHOLD = 5;

function monthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function lastMonths(count: number) {
  const now = new Date();
  const keys: string[] = [];
  for (let index = count - 1; index >= 0; index -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - index, 1));
    keys.push(monthKey(date));
  }
  return keys;
}

export async function GET(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "reports.read", requestId);
  if (authorization.response) return authorization.response;

  const monthsParam = Number(new URL(request.url).searchParams.get("months") ?? "12");
  const months = [3, 6, 12].includes(monthsParam) ? monthsParam : 12;
  const since = new Date();
  since.setUTCDate(1);
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCMonth(since.getUTCMonth() - (months - 1));

  const database = getPrismaClient();

  const [
    shop,
    salesSummary,
    tenders,
    topLines,
    activeProductCount,
    stockLevels,
    monthlySales,
    recentPurchases,
    adjustmentCount,
    customerCount,
  ] = await Promise.all([
    database.shop.findUnique({ where: { id: shopId }, select: { currency: true } }),
    database.sale.aggregate({
      where: { shopId, status: "COMPLETED" },
      _count: { _all: true },
      _sum: { subtotalMinor: true, taxMinor: true, totalMinor: true },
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
    database.product.count({ where: { shopId, isActive: true, archivedAt: null } }),
    database.stockBalance.findMany({
      where: { shopId },
      select: { onHand: true, reserved: true },
    }),
    database.sale.findMany({
      where: { shopId, createdAt: { gte: since } },
      select: { createdAt: true, totalMinor: true, taxMinor: true, status: true },
    }),
    database.stockMovement.findMany({
      where: { shopId, type: StockMovementType.RECEIPT, createdAt: { gte: since } },
      select: { createdAt: true, quantity: true, unitCostMinor: true },
    }),
    database.stockMovement.count({
      where: { shopId, type: StockMovementType.ADJUSTMENT },
    }),
    database.customer.count({ where: { shopId, archivedAt: null } }),
  ]);

  const [purchaseSummary] = await Promise.all([
    database.stockMovement.findMany({
      where: { shopId, type: StockMovementType.RECEIPT },
      select: { id: true, quantity: true, unitCostMinor: true, createdAt: true },
    }),
  ]);

  const lowStockCount = stockLevels.filter((level) => {
    const available = level.onHand.sub(level.reserved);
    return available.lte(LOW_STOCK_DEFAULT_THRESHOLD);
  }).length;

  const monthKeys = lastMonths(months);
  const monthlyMap = new Map(
    monthKeys.map((month) => [
      month,
      {
        month,
        salesCount: 0,
        salesTotalMinor: BigInt(0),
        salesTaxMinor: BigInt(0),
        purchaseCount: 0,
        purchaseTotalMinor: BigInt(0),
      },
    ]),
  );
  for (const sale of monthlySales) {
    if (sale.status !== "COMPLETED") continue;
    const bucket = monthlyMap.get(monthKey(sale.createdAt));
    if (!bucket) continue;
    bucket.salesCount += 1;
    bucket.salesTotalMinor += sale.totalMinor;
    bucket.salesTaxMinor += sale.taxMinor;
  }
  for (const purchase of recentPurchases) {
    const bucket = monthlyMap.get(monthKey(purchase.createdAt));
    if (!bucket) continue;
    bucket.purchaseCount += 1;
    bucket.purchaseTotalMinor += purchase.unitCostMinor
      ? BigInt(Math.round(Number(purchase.quantity) * Number(purchase.unitCostMinor)))
      : BigInt(0);
  }

  const purchaseTotalMinor = purchaseSummary.reduce(
    (total, purchase) =>
      total +
      (purchase.unitCostMinor
        ? BigInt(Math.round(Number(purchase.quantity) * Number(purchase.unitCostMinor)))
        : BigInt(0)),
    BigInt(0),
  );
  const purchaseQuantity = purchaseSummary.reduce(
    (total, purchase) => total + Number(purchase.quantity),
    0,
  );

  const salesTotal = salesSummary._sum.totalMinor ?? BigInt(0);

  return Response.json(
    {
      currency: shop?.currency ?? "BDT",
      summary: {
        salesCount: salesSummary._count._all,
        subtotalMinor: (salesSummary._sum.subtotalMinor ?? BigInt(0)).toString(),
        taxMinor: (salesSummary._sum.taxMinor ?? BigInt(0)).toString(),
        totalMinor: salesTotal.toString(),
        activeProductCount,
        lowStockCount,
        customerCount,
        purchaseCount: purchaseSummary.length,
        purchaseQuantity,
        purchaseTotalMinor: purchaseTotalMinor.toString(),
        adjustmentCount,
      },
      monthly: monthKeys.map((month) => {
        const bucket = monthlyMap.get(month)!;
        return {
          month,
          salesCount: bucket.salesCount,
          salesTotalMinor: bucket.salesTotalMinor.toString(),
          salesTaxMinor: bucket.salesTaxMinor.toString(),
          purchaseCount: bucket.purchaseCount,
          purchaseTotalMinor: bucket.purchaseTotalMinor.toString(),
        };
      }),
      typeBreakdown: [
        { type: "SALE", count: salesSummary._count._all, amountMinor: salesTotal.toString() },
        { type: "PURCHASE", count: purchaseSummary.length, amountMinor: purchaseTotalMinor.toString() },
        { type: "ADJUSTMENT", count: adjustmentCount, amountMinor: "0" },
      ],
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
