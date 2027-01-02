import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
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
  params: Promise<{ shopId: string; productId: string; variantId: string }>;
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }

  const { shopId, productId, variantId } = await params;
  if (
    !UUID_PATTERN.test(shopId) ||
    !UUID_PATTERN.test(productId) ||
    !UUID_PATTERN.test(variantId)
  ) {
    return errorResponse(404, "NOT_FOUND", "The requested variant is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "catalog.write", requestId);
  if (authorization.response) return authorization.response;
  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;

  const body = parsed.body;
  const allowedFields = [
    "label",
    "sku",
    "barcode",
    "unit",
    "costMinor",
    "sellingPriceMinor",
    "compareAtPriceMinor",
    "lowStockThreshold",
    "isActive",
  ];
  const fieldErrors = unsupportedFields(body, allowedFields);
  if (Object.keys(body).length === 0) {
    fieldErrors.push({ field: "body", message: "Provide at least one variant field to update." });
  }

  const data: Prisma.ProductVariantUpdateInput = {};
  let sellingPrice: bigint | undefined;
  let compareAtPrice: bigint | null | undefined;

  if ("label" in body) {
    if (typeof body.label !== "string" || body.label.trim().length < 1 || body.label.trim().length > 80) {
      fieldErrors.push({ field: "label", message: "Enter a variant label up to 80 characters." });
    } else {
      data.label = body.label.trim();
    }
  }
  for (const field of ["sku", "barcode"] as const) {
    if (field in body) {
      const value = body[field];
      if (value !== null && (typeof value !== "string" || value.trim().length > 64)) {
        fieldErrors.push({ field, message: "Use at most 64 characters." });
      } else {
        const normalized = typeof value === "string" ? value.trim().toUpperCase() : null;
        data[field] = normalized || null;
      }
    }
  }
  if ("unit" in body) {
    if (typeof body.unit !== "string" || !/^[a-zA-Z0-9_.-]{1,20}$/.test(body.unit.trim())) {
      fieldErrors.push({ field: "unit", message: "Use 1–20 letters, numbers, dots, underscores, or hyphens." });
    } else {
      data.unit = body.unit.trim().toLowerCase();
    }
  }
  for (const field of ["costMinor", "sellingPriceMinor", "compareAtPriceMinor"] as const) {
    if (!(field in body)) continue;
    const value = body[field];
    if (value === null && field === "compareAtPriceMinor") {
      data.compareAtPriceMinor = null;
      compareAtPrice = null;
      continue;
    }
    if (typeof value !== "string" || !/^\d{1,16}$/.test(value)) {
      fieldErrors.push({ field, message: "Enter a non-negative whole number of minor currency units." });
      continue;
    }
    const amount = BigInt(value);
    if (amount > BigInt("9000000000000000")) {
      fieldErrors.push({ field, message: "This amount is too large." });
      continue;
    }
    if (field === "costMinor") data.costMinor = amount;
    if (field === "sellingPriceMinor") {
      data.sellingPriceMinor = amount;
      sellingPrice = amount;
    }
    if (field === "compareAtPriceMinor") {
      data.compareAtPriceMinor = amount;
      compareAtPrice = amount;
    }
  }
  if ("lowStockThreshold" in body) {
    if (body.lowStockThreshold === null) {
      data.lowStockThreshold = null;
    } else if (
      typeof body.lowStockThreshold !== "string" ||
      !/^\d{1,9}(?:\.\d{1,3})?$/.test(body.lowStockThreshold) ||
      Number(body.lowStockThreshold) > 999_999_999.999
    ) {
      fieldErrors.push({
        field: "lowStockThreshold",
        message: "Enter a non-negative quantity with up to three decimal places.",
      });
    } else {
      data.lowStockThreshold = new Prisma.Decimal(body.lowStockThreshold);
    }
  }
  if ("isActive" in body) {
    if (typeof body.isActive !== "boolean") {
      fieldErrors.push({ field: "isActive", message: "Choose whether the variant is active." });
    } else {
      data.isActive = body.isActive;
    }
  }

  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the variant fields.", requestId, fieldErrors);
  }

  try {
    const result = await getPrismaClient().$transaction(async (transaction) => {
      const variant = await transaction.productVariant.findFirst({
        where: { id: variantId, productId, shopId },
        select: {
          id: true,
          label: true,
          sku: true,
          barcode: true,
          unit: true,
          costMinor: true,
          sellingPriceMinor: true,
          compareAtPriceMinor: true,
          lowStockThreshold: true,
          isActive: true,
          isDefault: true,
        },
      });
      if (!variant) return { kind: "not-found" as const };

      const nextSellingPrice = sellingPrice ?? variant.sellingPriceMinor;
      const nextCompareAtPrice =
        compareAtPrice === undefined ? variant.compareAtPriceMinor : compareAtPrice;
      if (nextCompareAtPrice !== null && nextCompareAtPrice <= nextSellingPrice) {
        return { kind: "invalid-price" as const };
      }

      const updated = await transaction.productVariant.update({
        where: { id: variant.id },
        data,
      });
      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: "catalog.variant.updated",
          resourceType: "product_variant",
          resourceId: variant.id,
          reason: "Shop member updated a product variant.",
          requestId,
          metadata: { productId, isDefault: variant.isDefault, updatedFields: Object.keys(body).sort() },
        },
      });
      return { kind: "updated" as const, variant: updated };
    });

    if (result.kind === "not-found") {
      return errorResponse(404, "NOT_FOUND", "The requested variant is unavailable.", requestId);
    }
    if (result.kind === "invalid-price") {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "Compare-at price must be greater than selling price.",
        requestId,
        [{ field: "compareAtPriceMinor", message: "Enter a value greater than the selling price." }],
      );
    }
    return Response.json(
      { variant: serializeVariant(result.variant), requestId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = Array.isArray(error.meta?.target) ? error.meta.target.join(" ") : "";
      const field = target.includes("sku") ? "sku" : target.includes("barcode") ? "barcode" : "label";
      return errorResponse(
        409,
        "CONFLICT",
        "The variant label, SKU, or barcode is already in use.",
        requestId,
        [{ field, message: "Choose a value not already used in this shop or product." }],
      );
    }
    throw error;
  }
}

function serializeVariant<T extends {
  costMinor: bigint;
  sellingPriceMinor: bigint;
  compareAtPriceMinor: bigint | null;
  lowStockThreshold: Prisma.Decimal | null;
}>(variant: T) {
  return {
    ...variant,
    costMinor: variant.costMinor.toString(),
    sellingPriceMinor: variant.sellingPriceMinor.toString(),
    compareAtPriceMinor: variant.compareAtPriceMinor?.toString() ?? null,
    lowStockThreshold: variant.lowStockThreshold?.toString() ?? null,
  };
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const { shopId, productId, variantId } = await params;
  if (
    !UUID_PATTERN.test(shopId) ||
    !UUID_PATTERN.test(productId) ||
    !UUID_PATTERN.test(variantId)
  ) {
    return errorResponse(404, "NOT_FOUND", "The requested variant is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "catalog.write", requestId);
  if (authorization.response) return authorization.response;

  const database = getPrismaClient();
  const variant = await database.productVariant.findFirst({
    where: { id: variantId, productId, shopId },
    select: { id: true, isDefault: true },
  });
  if (!variant) {
    return errorResponse(404, "NOT_FOUND", "The requested variant is unavailable.", requestId);
  }
  if (variant.isDefault) {
    return errorResponse(400, "VALIDATION_ERROR", "The default variant cannot be removed.", requestId);
  }
  const [movementCount, balanceCount] = await Promise.all([
    database.stockMovement.count({ where: { shopId, variantId } }),
    database.stockBalance.count({ where: { shopId, variantId } }),
  ]);
  await database.$transaction(async (transaction) => {
    if (movementCount === 0 && balanceCount === 0) {
      await transaction.productVariant.delete({ where: { id: variantId } });
    } else {
      await transaction.productVariant.update({
        where: { id: variantId },
        data: { isActive: false },
      });
    }
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "catalog.variant.deleted",
        resourceType: "product_variant",
        resourceId: variantId,
        reason: "Shop member removed a product variant.",
        requestId,
        metadata: { productId, deactivated: movementCount > 0 || balanceCount > 0 },
      },
    });
  });
  return Response.json({ deleted: true, requestId }, { headers: { "Cache-Control": "no-store" } });
}
