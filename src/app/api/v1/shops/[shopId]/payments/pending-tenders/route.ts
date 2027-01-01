import { randomUUID } from "node:crypto";
import { TenderStatus } from "@/generated/prisma/client";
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

export async function GET(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "payments.verify", requestId);
  if (authorization.response) return authorization.response;

  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") ?? "50");
  const cursor = searchParams.get("cursor");
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (cursor !== null && !UUID_PATTERN.test(cursor))
  ) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Use a limit from 1 to 100 and a valid tender cursor.",
      requestId,
    );
  }

  const prisma = getPrismaClient();
  if (cursor) {
    const cursorTender = await prisma.tender.findFirst({
      where: { id: cursor, sale: { shopId } },
      select: { id: true },
    });
    if (!cursorTender) {
      return errorResponse(400, "VALIDATION_ERROR", "The tender cursor is unavailable.", requestId);
    }
  }

  const tenders = await prisma.tender.findMany({
    where: {
      status: TenderStatus.PENDING_VERIFICATION,
      sale: { shopId, cashierId: { not: authorization.access.userId } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: {
      id: true,
      saleId: true,
      method: true,
      amountMinor: true,
      reference: true,
      createdAt: true,
      sale: { select: { receiptNumber: true, currency: true } },
    },
  });
  const hasMore = tenders.length > limit;
  const page = hasMore ? tenders.slice(0, limit) : tenders;
  return Response.json(
    {
      tenders: page.map((tender) => ({
        ...tender,
        amountMinor: tender.amountMinor.toString(),
        createdAt: tender.createdAt.toISOString(),
      })),
      nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
