import { randomUUID } from "node:crypto";
import {
  Prisma,
  ProductTrackingMode,
} from "@/generated/prisma/client";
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
  params: Promise<{ shopId: string; productId: string }>;
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }

  const { shopId, productId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(productId)) {
    return errorResponse(404, "NOT_FOUND", "The requested product is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "catalog.write", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId, 6_000_000);
  if (parsed.response) return parsed.response;

  const body = parsed.body;
  const allowedFields = [
    "name",
    "nameBn",
    "description",
    "imageRef",
    "categoryId",
    "trackingMode",
    "taxRateBps",
    "taxInclusive",
    "sku",
    "barcode",
    "unit",
    "costMinor",
    "sellingPriceMinor",
    "compareAtPriceMinor",
    "lowStockThreshold",
    "isActive",
    "archived",
  ];
  const fieldErrors = unsupportedFields(body, allowedFields);
  if (Object.keys(body).length === 0) {
    fieldErrors.push({ field: "body", message: "Provide at least one product field to update." });
  }

  const productData: Prisma.ProductUncheckedUpdateInput = {};
  const variantData: Prisma.ProductVariantUpdateInput = {};
  let nextSellingPrice: bigint | undefined;
  let nextCompareAtPrice: bigint | null | undefined;

  if ("name" in body) {
    if (typeof body.name !== "string" || body.name.trim().length < 1 || body.name.trim().length > 160) {
      fieldErrors.push({ field: "name", message: "Enter a product name up to 160 characters." });
    } else {
      productData.name = body.name.trim();
    }
  }
  if ("nameBn" in body) {
    if (body.nameBn !== null && (typeof body.nameBn !== "string" || body.nameBn.trim().length > 160)) {
      fieldErrors.push({ field: "nameBn", message: "Use at most 160 characters." });
    } else {
      productData.nameBn = typeof body.nameBn === "string" && body.nameBn.trim() ? body.nameBn.trim() : null;
    }
  }
  if ("description" in body) {
    if (body.description !== null && (typeof body.description !== "string" || body.description.trim().length > 2_000)) {
      fieldErrors.push({ field: "description", message: "Use at most 2000 characters." });
    } else {
      productData.description = typeof body.description === "string" && body.description.trim() ? body.description.trim() : null;
    }
  }
  if ("imageRef" in body) {
    const value = body.imageRef;
    if (value === null || value === "") {
      productData.imageRef = null;
    } else if (
      typeof value !== "string" ||
      value.length > 4_000_000 ||
      !(value.startsWith("data:image/") || /^https?:\/\//.test(value))
    ) {
      fieldErrors.push({ field: "imageRef", message: "Upload an image or provide a valid image URL." });
    } else {
      productData.imageRef = value;
    }
  }
  if ("categoryId" in body) {
    if (body.categoryId !== null && (typeof body.categoryId !== "string" || !UUID_PATTERN.test(body.categoryId))) {
      fieldErrors.push({ field: "categoryId", message: "Choose a valid category." });
    } else {
      productData.categoryId = typeof body.categoryId === "string" ? body.categoryId : null;
    }
  }
  if ("trackingMode" in body) {
    if (body.trackingMode !== ProductTrackingMode.SIMPLE && body.trackingMode !== ProductTrackingMode.LOT_EXPIRY) {
      fieldErrors.push({ field: "trackingMode", message: "Choose a supported stock tracking mode." });
    } else {
      productData.trackingMode = body.trackingMode;
    }
  }
  if ("taxRateBps" in body) {
    if (
      typeof body.taxRateBps !== "number" ||
      !Number.isInteger(body.taxRateBps) ||
      body.taxRateBps < 0 ||
      body.taxRateBps > 10_000
    ) {
      fieldErrors.push({ field: "taxRateBps", message: "Use a whole number from 0 to 10000 basis points." });
    } else {
      productData.taxRateBps = body.taxRateBps;
    }
  }
  if ("taxInclusive" in body) {
    if (typeof body.taxInclusive !== "boolean") {
      fieldErrors.push({ field: "taxInclusive", message: "Choose whether the price includes tax." });
    } else {
      productData.taxInclusive = body.taxInclusive;
    }
  }
  if ("isActive" in body) {
    if (typeof body.isActive !== "boolean") {
      fieldErrors.push({ field: "isActive", message: "Choose whether the product is active." });
    } else {
      productData.isActive = body.isActive;
    }
  }
  if ("archived" in body) {
    if (typeof body.archived !== "boolean") {
      fieldErrors.push({ field: "archived", message: "Choose whether to archive this product." });
    } else {
      productData.archivedAt = body.archived ? new Date() : null;
    }
  }

  for (const field of ["sku", "barcode"] as const) {
    if (field in body) {
      const value = body[field];
      if (value !== null && (typeof value !== "string" || value.trim().length > 64)) {
        fieldErrors.push({ field, message: "Use at most 64 characters." });
      } else {
        const normalized = typeof value === "string" ? value.trim().toUpperCase() : null;
        variantData[field] = normalized || null;
      }
    }
  }
  if ("unit" in body) {
    if (typeof body.unit !== "string" || !/^[a-zA-Z0-9_.-]{1,20}$/.test(body.unit.trim())) {
      fieldErrors.push({ field: "unit", message: "Use 1–20 letters, numbers, dots, underscores, or hyphens." });
    } else {
      variantData.unit = body.unit.trim().toLowerCase();
    }
  }

  for (const field of ["costMinor", "sellingPriceMinor", "compareAtPriceMinor"] as const) {
    if (!(field in body)) continue;
    const value = body[field];
    if (value === null && field === "compareAtPriceMinor") {
      variantData.compareAtPriceMinor = null;
      nextCompareAtPrice = null;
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
    if (field === "costMinor") variantData.costMinor = amount;
    if (field === "sellingPriceMinor") {
      variantData.sellingPriceMinor = amount;
      nextSellingPrice = amount;
    }
    if (field === "compareAtPriceMinor") {
      variantData.compareAtPriceMinor = amount;
      nextCompareAtPrice = amount;
    }
  }

  if ("lowStockThreshold" in body) {
    const value = body.lowStockThreshold;
    if (value === null) {
      variantData.lowStockThreshold = null;
    } else if (
      typeof value !== "string" ||
      !/^\d{1,9}(?:\.\d{1,3})?$/.test(value) ||
      Number(value) > 999_999_999.999
    ) {
      fieldErrors.push({
        field: "lowStockThreshold",
        message: "Enter a non-negative quantity with up to three decimal places.",
      });
    } else {
      variantData.lowStockThreshold = new Prisma.Decimal(value);
    }
  }

  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the product fields.", requestId, fieldErrors);
  }

  try {
    const result = await getPrismaClient().$transaction(async (transaction) => {
      const product = await transaction.product.findFirst({
        where: { id: productId, shopId },
        select: {
          id: true,
          variants: {
            where: { isDefault: true },
            select: {
              id: true,
              sellingPriceMinor: true,
              compareAtPriceMinor: true,
            },
          },
        },
      });
      if (!product) return { kind: "not-found" as const };
      const variant = product.variants[0];
      if (!variant) throw new Error("Catalog product has no default variant.");

      if (typeof productData.categoryId === "string") {
        const category = await transaction.category.findFirst({
          where: { id: productData.categoryId, shopId, archivedAt: null },
          select: { id: true },
        });
        if (!category) return { kind: "invalid-category" as const };
      }

      const sellingPrice = nextSellingPrice ?? variant.sellingPriceMinor;
      const compareAtPrice =
        nextCompareAtPrice === undefined
          ? variant.compareAtPriceMinor
          : nextCompareAtPrice;
      if (compareAtPrice !== null && compareAtPrice <= sellingPrice) {
        return { kind: "invalid-price" as const };
      }

      await transaction.product.update({
        where: { id: product.id },
        data: productData,
      });
      if (Object.keys(variantData).length > 0) {
        await transaction.productVariant.update({
          where: { id: variant.id },
          data: variantData,
        });
      }

      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: "catalog.product.updated",
          resourceType: "product",
          resourceId: product.id,
          reason: "Shop member updated a catalog product.",
          requestId,
          metadata: { updatedFields: Object.keys(body).sort() },
        },
      });

      return { kind: "updated" as const, id: product.id };
    });

    if (result.kind === "not-found") {
      return errorResponse(404, "NOT_FOUND", "The requested product is unavailable.", requestId);
    }
    if (result.kind === "invalid-category") {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "The category is unavailable in this shop.",
        requestId,
        [{ field: "categoryId", message: "Choose an active category in this shop." }],
      );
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
    return Response.json({ productId: result.id, requestId }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = Array.isArray(error.meta?.target) ? error.meta.target.join(" ") : "";
      const field = target.includes("barcode") ? "barcode" : "sku";
      return errorResponse(
        409,
        "CONFLICT",
        "The SKU or barcode is already in use in this shop.",
        requestId,
        [{ field, message: "Choose a value not used by another product in this shop." }],
      );
    }
    throw error;
  }
}
