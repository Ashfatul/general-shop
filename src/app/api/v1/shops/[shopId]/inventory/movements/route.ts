import { createHash, randomUUID } from "node:crypto";
import { Prisma, StockMovementType } from "@/generated/prisma/client";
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
  params: Promise<{ shopId: string }>;
};

const MAX_QUANTITY = new Prisma.Decimal("99999999999.999");

function validQuantity(value: unknown, type: StockMovementType) {
  if (
    typeof value !== "string" ||
    !/^-?\d{1,9}(?:\.\d{1,3})?$/.test(value) ||
    (type === StockMovementType.RECEIPT && value.startsWith("-"))
  ) {
    return null;
  }

  const quantity = new Prisma.Decimal(value);
  if (quantity.isZero() || quantity.abs().greaterThan(MAX_QUANTITY)) {
    return null;
  }
  return quantity;
}

function serializeMovement<T extends {
  id: string;
  type: StockMovementType;
  quantity: Prisma.Decimal;
  unitCostMinor: bigint | null;
  reason: string;
  createdAt: Date;
}>(movement: T) {
  return {
    ...movement,
    quantity: movement.quantity.toString(),
    unitCostMinor: movement.unitCostMinor?.toString() ?? null,
  };
}

export async function POST(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }

  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;
  const body = parsed.body;
  const fieldErrors = unsupportedFields(body, [
    "type",
    "locationId",
    "variantId",
    "quantity",
    "reason",
  ]);
  const type =
    body.type === StockMovementType.RECEIPT || body.type === StockMovementType.ADJUSTMENT
      ? body.type
      : null;
  if (!type) {
    fieldErrors.push({ field: "type", message: "Choose a receipt or stock adjustment." });
  }

  const locationId = typeof body.locationId === "string" ? body.locationId : "";
  if (!UUID_PATTERN.test(locationId)) {
    fieldErrors.push({ field: "locationId", message: "Choose a valid location." });
  }
  const variantId = typeof body.variantId === "string" ? body.variantId : "";
  if (!UUID_PATTERN.test(variantId)) {
    fieldErrors.push({ field: "variantId", message: "Choose a valid product variant." });
  }
  const quantity =
    type === null ? null : validQuantity(body.quantity, type);
  if (!quantity) {
    fieldErrors.push({
      field: "quantity",
      message: "Enter a non-zero quantity with up to three decimal places.",
    });
  }
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 3 || reason.length > 500) {
    fieldErrors.push({ field: "reason", message: "Enter a reason from 3 to 500 characters." });
  }
  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
    fieldErrors.push({ field: "Idempotency-Key", message: "A valid idempotency key is required." });
  }
  if (fieldErrors.length > 0 || !type || !quantity) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the stock movement fields.", requestId, fieldErrors);
  }

  const permission =
    type === StockMovementType.RECEIPT ? "inventory.receive" : "inventory.adjust";
  const authorization = await authorizeShop(shopId, permission, requestId);
  if (authorization.response) return authorization.response;

  const requestFingerprint = createHash("sha256")
    .update(JSON.stringify({
      actorId: authorization.access.userId,
      type,
      locationId,
      variantId,
      quantity: quantity.toString(),
      reason,
    }))
    .digest("hex");

  try {
    const result = await getPrismaClient().$transaction(async (transaction) => {
      const prior = await transaction.stockMovement.findUnique({
        where: { shopId_idempotencyKey: { shopId, idempotencyKey } },
      });
      if (prior) {
        return {
          kind: prior.requestFingerprint === requestFingerprint ? "replayed" as const : "idempotency-conflict" as const,
          movement: prior,
        };
      }

      const [location, variant] = await Promise.all([
        transaction.location.findFirst({
          where: { id: locationId, shopId, isActive: true },
          select: { id: true },
        }),
        transaction.productVariant.findFirst({
          where: {
            id: variantId,
            shopId,
            isActive: true,
            product: { isActive: true, archivedAt: null },
          },
          select: { id: true, costMinor: true },
        }),
      ]);
      if (!location || !variant) return { kind: "invalid-reference" as const };

      if (quantity.greaterThan(0)) {
        await transaction.stockBalance.createMany({
          data: [{
            shopId,
            locationId,
            variantId,
            onHand: new Prisma.Decimal(0),
            reserved: new Prisma.Decimal(0),
            updatedAt: new Date(),
          }],
          skipDuplicates: true,
        });
      }

      const lockedBalances = await transaction.$queryRaw<{ onHand: Prisma.Decimal }[]>`
        SELECT "onHand" FROM "StockBalance"
        WHERE "shopId" = ${shopId} AND "locationId" = ${locationId} AND "variantId" = ${variantId}
        FOR UPDATE
      `;
      if (lockedBalances.length === 0) {
        return { kind: "insufficient-stock" as const };
      }

      const nextOnHand = lockedBalances[0].onHand.add(quantity);
      if (nextOnHand.lessThan(0)) return { kind: "insufficient-stock" as const };
      if (nextOnHand.greaterThan(MAX_QUANTITY)) return { kind: "quantity-too-large" as const };

      await transaction.stockBalance.update({
        where: { shopId_locationId_variantId: { shopId, locationId, variantId } },
        data: { onHand: nextOnHand },
      });

      const movement = await transaction.stockMovement.create({
        data: {
          shopId,
          locationId,
          variantId,
          actorId: authorization.access.userId,
          type,
          quantity,
          unitCostMinor: type === StockMovementType.RECEIPT ? variant.costMinor : null,
          reason,
          idempotencyKey,
          requestFingerprint,
          requestId,
        },
      });
      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: type === StockMovementType.RECEIPT ? "inventory.stock.received" : "inventory.stock.adjusted",
          resourceType: "stock_movement",
          resourceId: movement.id,
          reason,
          requestId,
          metadata: {
            locationId,
            variantId,
            type,
            quantity: quantity.toString(),
          },
        },
      });

      return { kind: "created" as const, movement };
    });

    if (result.kind === "invalid-reference") {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "The location or product variant is not active in this shop.",
        requestId,
        [{ field: "locationId", message: "Choose an active location and product variant in this shop." }],
      );
    }
    if (result.kind === "insufficient-stock") {
      return errorResponse(
        409,
        "INSUFFICIENT_STOCK",
        "This adjustment would make on-hand stock negative.",
        requestId,
        [{ field: "quantity", message: "Stock cannot be reduced below zero." }],
      );
    }
    if (result.kind === "quantity-too-large") {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "The resulting stock quantity is too large.",
        requestId,
        [{ field: "quantity", message: "Use a quantity that keeps on-hand stock within the supported range." }],
      );
    }
    if (result.kind === "idempotency-conflict") {
      return errorResponse(
        409,
        "IDEMPOTENCY_CONFLICT",
        "This idempotency key was already used for a different stock movement.",
        requestId,
      );
    }
    return Response.json(
      { movement: serializeMovement(result.movement), replayed: result.kind === "replayed", requestId },
      {
        status: result.kind === "created" ? 201 : 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await getPrismaClient().stockMovement.findUnique({
        where: { shopId_idempotencyKey: { shopId, idempotencyKey } },
      });
      if (existing) {
        if (existing.requestFingerprint !== requestFingerprint) {
          return errorResponse(
            409,
            "IDEMPOTENCY_CONFLICT",
            "This idempotency key was already used for a different stock movement.",
            requestId,
          );
        }
        return Response.json(
          { movement: serializeMovement(existing), replayed: true, requestId },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
    }
    throw error;
  }
}
