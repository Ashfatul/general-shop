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
  params: Promise<{ shopId: string }>;
};

const productSelect = {
  id: true,
  name: true,
  nameBn: true,
  description: true,
  imageRef: true,
  category: { select: { id: true, name: true } },
  trackingMode: true,
  taxRateBps: true,
  taxInclusive: true,
  isActive: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
  variants: {
    orderBy: [{ isDefault: "desc" }, { label: "asc" }, { id: "asc" }],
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
  },
} as const satisfies Prisma.ProductSelect;

function serializeProduct<
  T extends {
    variants: {
      costMinor: bigint;
      sellingPriceMinor: bigint;
      compareAtPriceMinor: bigint | null;
      lowStockThreshold: Prisma.Decimal | null;
    }[];
  },
>(product: T) {
  return {
    ...product,
    variants: product.variants.map((variant) => ({
      ...variant,
      costMinor: variant.costMinor.toString(),
      sellingPriceMinor: variant.sellingPriceMinor.toString(),
      compareAtPriceMinor: variant.compareAtPriceMinor?.toString() ?? null,
      lowStockThreshold: variant.lowStockThreshold?.toString() ?? null,
    })),
  };
}

function isTrackingMode(value: unknown): value is ProductTrackingMode {
  return value === ProductTrackingMode.SIMPLE || value === ProductTrackingMode.LOT_EXPIRY;
}

function parseMoney(
  value: unknown,
  field: string,
  fieldErrors: { field: string; message: string }[],
  allowNull = false,
) {
  if (value === null && allowNull) return null;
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
  field: string,
  fieldErrors: { field: string; message: string }[],
  optional = false,
) {
  if (value === undefined && optional) return undefined;
  if (value === null && optional) return null;
  if (
    typeof value !== "string" ||
    !/^\d{1,9}(?:\.\d{1,3})?$/.test(value) ||
    Number(value) > 999_999_999.999
  ) {
    fieldErrors.push({
      field,
      message: "Enter a non-negative quantity with up to three decimal places.",
    });
    return undefined;
  }
  return new Prisma.Decimal(value);
}

function parseProductBody(body: Record<string, unknown>, partial: boolean) {
  const fields = [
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
    ...(partial ? ["archived"] : []),
  ];
  const fieldErrors = unsupportedFields(body, fields);
  const productData: {
    name?: string;
    nameBn?: string | null;
    description?: string | null;
    imageRef?: string | null;
    categoryId?: string | null;
    trackingMode?: ProductTrackingMode;
    taxRateBps?: number;
    taxInclusive?: boolean;
    isActive?: boolean;
    archivedAt?: Date | null;
  } = {};
  const variantData: {
    sku?: string | null;
    barcode?: string | null;
    unit?: string;
    costMinor?: bigint;
    sellingPriceMinor?: bigint;
    compareAtPriceMinor?: bigint | null;
    lowStockThreshold?: Prisma.Decimal | null;
  } = {};

  if (!partial || "name" in body) {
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
    } else if (typeof body.categoryId === "string") {
      productData.categoryId = body.categoryId;
    } else {
      productData.categoryId = null;
    }
  }
  if ("trackingMode" in body) {
    if (!isTrackingMode(body.trackingMode)) {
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

  const costMinor = "costMinor" in body
    ? parseMoney(body.costMinor, "costMinor", fieldErrors)
    : undefined;
  if (typeof costMinor === "bigint") variantData.costMinor = costMinor;

  const sellingPriceMinor = "sellingPriceMinor" in body || !partial
    ? parseMoney(body.sellingPriceMinor, "sellingPriceMinor", fieldErrors)
    : undefined;
  if (typeof sellingPriceMinor === "bigint") {
    variantData.sellingPriceMinor = sellingPriceMinor;
  }

  const compareAtPriceMinor = "compareAtPriceMinor" in body
    ? parseMoney(body.compareAtPriceMinor, "compareAtPriceMinor", fieldErrors, true)
    : undefined;
  if (compareAtPriceMinor !== undefined) {
    variantData.compareAtPriceMinor = compareAtPriceMinor;
  }

  const lowStockThreshold = "lowStockThreshold" in body
    ? parseThreshold(body.lowStockThreshold, "lowStockThreshold", fieldErrors, true)
    : undefined;
  if (lowStockThreshold !== undefined) {
    variantData.lowStockThreshold = lowStockThreshold;
  }

  const newSellingPrice =
    typeof sellingPriceMinor === "bigint"
      ? sellingPriceMinor
      : typeof body.sellingPriceMinor === "string" && /^\d{1,16}$/.test(body.sellingPriceMinor)
        ? BigInt(body.sellingPriceMinor)
        : undefined;
  const newCompareAtPrice =
    typeof compareAtPriceMinor === "bigint"
      ? compareAtPriceMinor
      : typeof body.compareAtPriceMinor === "string" && /^\d{1,16}$/.test(body.compareAtPriceMinor)
        ? BigInt(body.compareAtPriceMinor)
        : null;

  if (
    newSellingPrice !== undefined &&
    newCompareAtPrice !== null &&
    newCompareAtPrice <= newSellingPrice
  ) {
    fieldErrors.push({
      field: "compareAtPriceMinor",
      message: "Compare-at price must be greater than the selling price.",
    });
  }

  return { productData, variantData, fieldErrors };
}

export async function GET(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "catalog.read", requestId);
  if (authorization.response) return authorization.response;

  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") ?? "50");
  const cursor = searchParams.get("cursor");
  const search = searchParams.get("search")?.trim() ?? "";
  const categoryId = searchParams.get("categoryId");
  const includeArchivedValue = searchParams.get("includeArchived");

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    search.length > 100 ||
    (cursor !== null && !UUID_PATTERN.test(cursor)) ||
    (categoryId !== null && !UUID_PATTERN.test(categoryId)) ||
    (includeArchivedValue !== null && !["true", "false"].includes(includeArchivedValue))
  ) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Check the search, category, archive, limit, and cursor values.",
      requestId,
    );
  }

  const prisma = getPrismaClient();
  if (cursor) {
    const cursorProduct = await prisma.product.findFirst({
      where: { id: cursor, shopId },
      select: { id: true },
    });
    if (!cursorProduct) {
      return errorResponse(400, "VALIDATION_ERROR", "The product cursor is unavailable.", requestId);
    }
  }

  const where: Prisma.ProductWhereInput = {
    shopId,
    archivedAt: includeArchivedValue === "true" ? undefined : null,
    ...(categoryId ? { categoryId } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { nameBn: { contains: search, mode: "insensitive" } },
            {
              variants: {
                some: {
                  OR: [
                    { sku: { contains: search, mode: "insensitive" } },
                    { barcode: { contains: search, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  const products = await prisma.product.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id_shopId: { id: cursor, shopId } }, skip: 1 } : {}),
    select: productSelect,
  });
  const hasMore = products.length > limit;
  const page = hasMore ? products.slice(0, limit) : products;
  const member = await prisma.membership.findUnique({
    where: {
      shopId_userId: {
        shopId,
        userId: authorization.access.userId,
      },
    },
    select: {
      role: {
        select: {
          permissions: {
            where: { permissionKey: "catalog.write" },
            select: { permissionKey: true },
          },
        },
      },
    },
  });

  return Response.json(
    {
      products: page.map(serializeProduct),
      nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
      canWrite: member?.role.permissions.length === 1,
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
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

  const authorization = await authorizeShop(shopId, "catalog.write", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId, 6_000_000);
  if (parsed.response) return parsed.response;

  const { productData, variantData, fieldErrors } = parseProductBody(parsed.body, false);
  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the product fields.", requestId, fieldErrors);
  }

  const categoryId = typeof parsed.body.categoryId === "string" ? parsed.body.categoryId : null;
  try {
    const result = await getPrismaClient().$transaction(async (transaction) => {
      if (categoryId) {
        const category = await transaction.category.findFirst({
          where: { id: categoryId, shopId, archivedAt: null },
          select: { id: true },
        });
        if (!category) return { kind: "invalid-category" as const };
      }

      const sellingPriceMinor = variantData.sellingPriceMinor;
      if (sellingPriceMinor === undefined) {
        throw new Error("Validated product creation requires a selling price.");
      }
      const name = productData.name;
      if (!name) {
        throw new Error("Validated product creation requires a name.");
      }

      const created = await transaction.product.create({
        data: {
          ...productData,
          name,
          shopId,
          variants: {
            create: {
              ...variantData,
              label: "Default",
              isDefault: true,
              sellingPriceMinor,
            },
          },
        },
        select: productSelect,
      });

      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: "catalog.product.created",
          resourceType: "product",
          resourceId: created.id,
          reason: "Shop member created a catalog product.",
          requestId,
          metadata: {
            categoryId,
            trackingMode: created.trackingMode,
            variantCount: 1,
          },
        },
      });

      return { kind: "created" as const, product: created };
    });

    if (result.kind === "invalid-category") {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "The category is unavailable in this shop.",
        requestId,
        [{ field: "categoryId", message: "Choose an active category in this shop." }],
      );
    }
    return Response.json(
      { product: serializeProduct(result.product), requestId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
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
