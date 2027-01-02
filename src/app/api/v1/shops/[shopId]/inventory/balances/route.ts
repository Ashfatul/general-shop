import { createHash, randomUUID } from "node:crypto";
import { Prisma, StockMovementType } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { authorizeShop, errorResponse, UUID_PATTERN } from "@/server/catalog/api";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

const MAX_QUANTITY = new Prisma.Decimal("99999999999.999");

async function recordAdjustment(
  transaction: Prisma.TransactionClient,
  input: {
    shopId: string;
    actorId: string;
    locationId: string;
    variantId: string;
    quantity: Prisma.Decimal;
    reason: string;
    requestId: string;
  },
) {
  const idempotencyKey = `balance-${randomUUID()}`;
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
  await transaction.stockMovement.create({
    data: {
      shopId: input.shopId,
      locationId: input.locationId,
      variantId: input.variantId,
      actorId: input.actorId,
      type: StockMovementType.ADJUSTMENT,
      quantity: input.quantity,
      reason: input.reason,
      idempotencyKey,
      requestFingerprint: fingerprint,
      requestId: input.requestId,
    },
  });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "inventory.adjust", requestId);
  if (authorization.response) return authorization.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(400, "VALIDATION_ERROR", "Request body must be valid JSON.", requestId);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return errorResponse(400, "VALIDATION_ERROR", "Request body must be a JSON object.", requestId);
  }
  const body = payload as Record<string, unknown>;
  const locationId = typeof body.locationId === "string" ? body.locationId : "";
  const variantId = typeof body.variantId === "string" ? body.variantId : "";
  const onHandValue = body.onHand;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "Stock balance updated";
  const fieldErrors: { field: string; message: string }[] = [];
  if (!UUID_PATTERN.test(locationId)) {
    fieldErrors.push({ field: "locationId", message: "Choose a valid location." });
  }
  if (!UUID_PATTERN.test(variantId)) {
    fieldErrors.push({ field: "variantId", message: "Choose a valid stock item." });
  }
  const onHand =
    typeof onHandValue === "string" && /^\d{1,9}(?:\.\d{1,3})?$/.test(onHandValue)
      ? new Prisma.Decimal(onHandValue)
      : null;
  if (!onHand || onHand.greaterThan(MAX_QUANTITY)) {
    fieldErrors.push({ field: "onHand", message: "Enter a non-negative stock quantity with up to three decimals." });
  }
  if (reason.length < 2 || reason.length > 500) {
    fieldErrors.push({ field: "reason", message: "Enter a reason up to 500 characters." });
  }
  if (fieldErrors.length > 0 || !onHand) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the stock fields.", requestId, fieldErrors);
  }

  const database = getPrismaClient();
  const [location, variant] = await Promise.all([
    database.location.findFirst({ where: { id: locationId, shopId, isActive: true }, select: { id: true } }),
    database.productVariant.findFirst({
      where: { id: variantId, shopId, isActive: true },
      select: { id: true },
    }),
  ]);
  if (!location || !variant) {
    return errorResponse(400, "VALIDATION_ERROR", "Choose an active location and product variant.", requestId);
  }

  const result = await database.$transaction(async (transaction) => {
    const current = await transaction.stockBalance.findUnique({
      where: { shopId_locationId_variantId: { shopId, locationId, variantId } },
      select: { onHand: true },
    });
    const currentOnHand = current?.onHand ?? new Prisma.Decimal(0);
    const delta = onHand.sub(currentOnHand);
    if (delta.isZero()) {
      return { balance: current ? { ...current, reserved: new Prisma.Decimal(0) } : { onHand, reserved: new Prisma.Decimal(0) } };
    }
    await transaction.stockBalance.upsert({
      where: { shopId_locationId_variantId: { shopId, locationId, variantId } },
      create: {
        shopId,
        locationId,
        variantId,
        onHand,
        reserved: new Prisma.Decimal(0),
      },
      update: { onHand },
    });
    await recordAdjustment(transaction, {
      shopId,
      actorId: authorization.access.userId,
      locationId,
      variantId,
      quantity: delta,
      reason,
      requestId,
    });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "inventory.stock.updated",
        resourceType: "stock_balance",
        resourceId: variantId,
        reason,
        requestId,
        metadata: { locationId, variantId, previousOnHand: currentOnHand.toString(), onHand: onHand.toString() },
      },
    });
    return { balance: { onHand, reserved: new Prisma.Decimal(0) } };
  });

  return Response.json(
    {
      balance: {
        locationId,
        variantId,
        onHand: result.balance.onHand.toString(),
        reserved: result.balance.reserved.toString(),
      },
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "inventory.adjust", requestId);
  if (authorization.response) return authorization.response;

  const url = new URL(request.url);
  const locationId = url.searchParams.get("locationId") ?? "";
  const variantId = url.searchParams.get("variantId") ?? "";
  if (!UUID_PATTERN.test(locationId) || !UUID_PATTERN.test(variantId)) {
    return errorResponse(400, "VALIDATION_ERROR", "Choose a valid stock entry.", requestId);
  }

  const database = getPrismaClient();
  await database.$transaction(async (transaction) => {
    const balance = await transaction.stockBalance.findUnique({
      where: { shopId_locationId_variantId: { shopId, locationId, variantId } },
      select: { onHand: true },
    });
    if (!balance) return;
    if (!balance.onHand.isZero()) {
      await recordAdjustment(transaction, {
        shopId,
        actorId: authorization.access.userId,
        locationId,
        variantId,
        quantity: balance.onHand.negated(),
        reason: "Stock entry deleted",
        requestId,
      });
    }
    await transaction.stockBalance.delete({
      where: { shopId_locationId_variantId: { shopId, locationId, variantId } },
    });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "inventory.stock.deleted",
        resourceType: "stock_balance",
        resourceId: variantId,
        reason: "Shop member deleted a stock entry.",
        requestId,
        metadata: { locationId, variantId, previousOnHand: balance.onHand.toString() },
      },
    });
  });

  return Response.json({ deleted: true, requestId }, { headers: { "Cache-Control": "no-store" } });
}
