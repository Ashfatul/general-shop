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
  params: Promise<{ shopId: string; productId: string }>;
};

function parseMoney(
  value: unknown,
  field: string,
  fieldErrors: { field: string; message: string }[],
  nullable = false,
) {
  if (value === null && nullable) return null;
  if (typeof value !== "string" || !/^\d{1,16}$/.test(value)) {
    fieldErrors.push({
      field,
      message: "Enter a non-negative whole number of minor currency units.",
    });
    return undefined;
  }
  const amount = BigInt(value);
  if (amount > BigInt("9000000000000000")) {
    fieldErrors.push({ field, message: "This amount is too large." });
    return undefined;
  }
  return amount;
}

function parseThreshold(
  value: unknown,
  fieldErrors: { field: string; message: string }[],
) {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== "string" ||
    !/^\d{1,9}(?:\.\d{1,3})?$/.test(value) ||
    Number(value) > 999_999_999.999
  ) {
    fieldErrors.push({
      field: "lowStockThreshold",
      message: "Enter a non-negative quantity with up to three decimal places.",
    });
    return null;
  }
  return new Prisma.Decimal(value);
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

export async function POST(request: Request, { params }: RouteContext) {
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

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;
  const body = parsed.body;
  const fieldErrors = unsupportedFields(body, [
    "label",
    "sku",
    "barcode",
    "unit",
    "costMinor",
    "sellingPriceMinor",
    "compareAtPriceMinor",
    "lowStockThreshold",
  ]);

  const label = typeof body.label === "string" ? body.label.trim() : "";
  if (label.length < 1 || label.length > 80) {
    fieldErrors.push({ field: "label", message: "Enter a variant label up to 80 characters." });
  }

  const textFields: Record<"sku" | "barcode", string | null> = {
    sku: null,
    barcode: null,
  };
  for (const field of ["sku", "barcode"] as const) {
    if (body[field] !== undefined && body[field] !== null && typeof body[field] !== "string") {
      fieldErrors.push({ field, message: "Use at most 64 characters." });
      continue;
    }
    const value = typeof body[field] === "string" ? body[field].trim() : "";
    if (value.length > 64) {
      fieldErrors.push({ field, message: "Use at most 64 characters." });
    } else {
      textFields[field] = value ? value.toUpperCase() : null;
    }
  }

  const unit =
    body.unit === undefined
      ? "piece"
      : typeof body.unit === "string"
        ? body.unit
        : "";
  if (typeof unit !== "string" || !/^[a-zA-Z0-9_.-]{1,20}$/.test(unit.trim())) {
    fieldErrors.push({ field: "unit", message: "Use 1–20 letters, numbers, dots, underscores, or hyphens." });
  }
  const costMinor = body.costMinor === undefined
    ? BigInt(0)
    : parseMoney(body.costMinor, "costMinor", fieldErrors);
  const sellingPriceMinor = parseMoney(body.sellingPriceMinor, "sellingPriceMinor", fieldErrors);
  const compareAtPriceMinor = body.compareAtPriceMinor === undefined
    ? null
    : parseMoney(body.compareAtPriceMinor, "compareAtPriceMinor", fieldErrors, true);
  const lowStockThreshold = parseThreshold(body.lowStockThreshold, fieldErrors);

  if (
    typeof sellingPriceMinor === "bigint" &&
    typeof compareAtPriceMinor === "bigint" &&
    compareAtPriceMinor <= sellingPriceMinor
  ) {
    fieldErrors.push({
      field: "compareAtPriceMinor",
      message: "Compare-at price must be greater than the selling price.",
    });
  }
  if (fieldErrors.length > 0 || typeof costMinor !== "bigint" || typeof sellingPriceMinor !== "bigint") {
    return errorResponse(400, "VALIDATION_ERROR", "Check the variant fields.", requestId, fieldErrors);
  }

  try {
    const result = await getPrismaClient().$transaction(async (transaction) => {
      const lockedProduct = await transaction.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Product"
        WHERE "id" = ${productId} AND "shopId" = ${shopId} AND "archivedAt" IS NULL
        FOR UPDATE
      `;
      if (lockedProduct.length === 0) return { kind: "not-found" as const };

      const product = await transaction.product.findFirst({
        where: { id: productId, shopId, archivedAt: null },
        select: {
          id: true,
          _count: { select: { variants: true } },
        },
      });
      if (!product) return { kind: "not-found" as const };
      if (product._count.variants >= 100) return { kind: "variant-limit" as const };

      const variant = await transaction.productVariant.create({
        data: {
          shopId,
          productId: product.id,
          label,
          sku: textFields.sku,
          barcode: textFields.barcode,
          unit: unit.trim().toLowerCase(),
          costMinor,
          sellingPriceMinor,
          compareAtPriceMinor,
          lowStockThreshold,
          isDefault: false,
        },
      });

      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: "catalog.variant.created",
          resourceType: "product_variant",
          resourceId: variant.id,
          reason: "Shop member created a product variant.",
          requestId,
          metadata: { productId, isDefault: false },
        },
      });

      return { kind: "created" as const, variant };
    });

    if (result.kind === "not-found") {
      return errorResponse(404, "NOT_FOUND", "The requested product is unavailable.", requestId);
    }
    if (result.kind === "variant-limit") {
      return errorResponse(409, "CONFLICT", "A product can have at most 100 variants.", requestId);
    }
    return Response.json(
      { variant: serializeVariant(result.variant), requestId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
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
