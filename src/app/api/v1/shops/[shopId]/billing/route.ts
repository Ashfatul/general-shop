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

  const authorization = await authorizeShop(shopId, "settings.manage", requestId);
  if (authorization.response) return authorization.response;

  const database = getPrismaClient();
  const [subscription, invoices, plans] = await Promise.all([
    database.subscription.findFirst({
      where: { shopId, isCurrent: true },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        startsAt: true,
        paidThrough: true,
        endedAt: true,
        canceledAt: true,
        planVersion: {
          select: {
            id: true,
            name: true,
            priceMinor: true,
            currency: true,
            interval: true,
          },
        },
      },
    }),
    database.invoice.findMany({
      where: { shopId },
      orderBy: { issuedAt: "desc" },
      take: 50,
      select: {
        id: true,
        invoiceNumber: true,
        status: true,
        currency: true,
        totalMinor: true,
        issuedAt: true,
        dueAt: true,
        paidAt: true,
      },
    }),
    database.planVersion.findMany({
      where: { publishedAt: { not: null }, retiredAt: null },
      orderBy: { priceMinor: "asc" },
      select: {
        id: true,
        name: true,
        priceMinor: true,
        currency: true,
        interval: true,
      },
    }),
  ]);

  return Response.json(
    {
      subscription: subscription
        ? {
            id: subscription.id,
            status: subscription.status,
            currentPeriodStart: subscription.startsAt?.toISOString() ?? "",
            currentPeriodEnd: subscription.endedAt?.toISOString() ?? "",
            paidThroughAt: subscription.paidThrough?.toISOString() ?? null,
            cancelAtPeriodEnd: Boolean(subscription.canceledAt),
            plan: {
              id: subscription.planVersion.id,
              planCode: subscription.planVersion.name,
              version: 1,
              name: subscription.planVersion.name,
              priceMinor: subscription.planVersion.priceMinor.toString(),
              currency: subscription.planVersion.currency,
              interval: subscription.planVersion.interval,
            },
          }
        : null,
      invoices: invoices.map((invoice) => ({
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        currency: invoice.currency,
        totalMinor: invoice.totalMinor.toString(),
        issuedAt: invoice.issuedAt.toISOString(),
        dueAt: invoice.dueAt.toISOString(),
        paidAt: invoice.paidAt?.toISOString() ?? null,
      })),
      plans: plans.map((plan) => ({
        id: plan.id,
        planCode: plan.name,
        version: 1,
        name: plan.name,
        priceMinor: plan.priceMinor.toString(),
        currency: plan.currency,
        interval: plan.interval,
      })),
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
