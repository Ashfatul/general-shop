import { createHash, randomUUID } from "node:crypto";
import {
  Prisma,
  SaleStatus,
  StockMovementType,
  TenderMethod,
  TenderStatus,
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
import { saleSelect, serializeSale } from "@/server/sales/serialization";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

const MAX_MINOR_UNITS = BigInt("9000000000000000");
const TENDER_METHODS = Object.values(TenderMethod);

type ParsedLine = {
  variantId: string;
  quantity: Prisma.Decimal;
  quantityMilli: bigint;
};

type ParsedTender = {
  method: TenderMethod;
  amountMinor: bigint;
  reference: string | null;
};

function parseQuantity(value: unknown): ParsedLine["quantity"] | null {
  if (typeof value !== "string" || !/^\d{1,9}(?:\.\d{1,3})?$/.test(value)) {
    return null;
  }
  const [whole, fraction = ""] = value.split(".");
  const quantityMilli = BigInt(whole) * BigInt(1000) + BigInt(fraction.padEnd(3, "0"));
  if (quantityMilli <= BigInt(0) || quantityMilli > BigInt("99999999999999")) {
    return null;
  }
  return new Prisma.Decimal(quantityMilli.toString()).div(1000);
}

function quantityToMilli(quantity: Prisma.Decimal) {
  return BigInt(quantity.mul(1000).toFixed(0));
}

function roundHalfUp(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / BigInt(2)) / denominator;
}

function businessDate(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function hash(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export async function GET(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "sales.read", requestId);
  if (authorization.response) return authorization.response;

  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") ?? "25");
  const cursor = searchParams.get("cursor");
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    (cursor !== null && !UUID_PATTERN.test(cursor))
  ) {
    return errorResponse(400, "VALIDATION_ERROR", "Use a limit from 1 to 100 and a valid receipt cursor.", requestId);
  }

  const prisma = getPrismaClient();
  if (cursor) {
    const cursorSale = await prisma.sale.findFirst({
      where: { id: cursor, shopId },
      select: { id: true },
    });
    if (!cursorSale) {
      return errorResponse(400, "VALIDATION_ERROR", "The receipt cursor is unavailable.", requestId);
    }
  }

  const sales = await prisma.sale.findMany({
    where: { shopId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: saleSelect,
  });
  const hasMore = sales.length > limit;
  const page = hasMore ? sales.slice(0, limit) : sales;
  return Response.json(
    {
      sales: page.map(serializeSale),
      nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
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
  const authorization = await authorizeShop(shopId, "sales.create", requestId);
  if (authorization.response) return authorization.response;

  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "A valid Idempotency-Key header is required.",
      requestId,
      [{ field: "Idempotency-Key", message: "Use 8–128 letters, numbers, dots, underscores, colons, or hyphens." }],
    );
  }

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;
  const body = parsed.body;
  const fieldErrors = unsupportedFields(body, ["locationId", "lines", "tenders"]);
  const locationId = typeof body.locationId === "string" ? body.locationId : "";
  if (!UUID_PATTERN.test(locationId)) {
    fieldErrors.push({ field: "locationId", message: "Choose a valid location." });
  }

  const lines: ParsedLine[] = [];
  if (!Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 100) {
    fieldErrors.push({ field: "lines", message: "Add between 1 and 100 cart lines." });
  } else {
    const seenVariants = new Set<string>();
    body.lines.forEach((value, index) => {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        fieldErrors.push({ field: `lines.${index}`, message: "Each cart line must be an object." });
        return;
      }
      const line = value as Record<string, unknown>;
      for (const field of Object.keys(line)) {
        if (field !== "variantId" && field !== "quantity") {
          fieldErrors.push({ field: `lines.${index}.${field}`, message: "This field is not supported." });
        }
      }
      const variantId = typeof line.variantId === "string" ? line.variantId : "";
      const quantity = parseQuantity(line.quantity);
      if (!UUID_PATTERN.test(variantId)) {
        fieldErrors.push({ field: `lines.${index}.variantId`, message: "Choose a valid product variant." });
      } else if (seenVariants.has(variantId)) {
        fieldErrors.push({ field: `lines.${index}.variantId`, message: "Each variant may appear only once." });
      } else {
        seenVariants.add(variantId);
      }
      if (!quantity) {
        fieldErrors.push({ field: `lines.${index}.quantity`, message: "Enter a positive quantity with up to three decimal places." });
      }
      if (UUID_PATTERN.test(variantId) && quantity) {
        lines.push({ variantId, quantity, quantityMilli: quantityToMilli(quantity) });
      }
    });
  }

  const tenders: ParsedTender[] = [];
  if (!Array.isArray(body.tenders) || body.tenders.length < 1 || body.tenders.length > 10) {
    fieldErrors.push({ field: "tenders", message: "Add between 1 and 10 tender lines." });
  } else {
    body.tenders.forEach((value, index) => {
      if (typeof value !== "object" || value === null || Array.isArray(value)) {
        fieldErrors.push({ field: `tenders.${index}`, message: "Each tender must be an object." });
        return;
      }
      const tender = value as Record<string, unknown>;
      for (const field of Object.keys(tender)) {
        if (!["method", "amountMinor", "reference"].includes(field)) {
          fieldErrors.push({ field: `tenders.${index}.${field}`, message: "This field is not supported." });
        }
      }
      const method = TENDER_METHODS.find((candidate) => candidate === tender.method);
      if (!method) {
        fieldErrors.push({ field: `tenders.${index}.method`, message: "Choose a supported tender method." });
      }
      const amountValue = tender.amountMinor;
      const amount = typeof amountValue === "string" && /^\d{1,16}$/.test(amountValue)
        ? BigInt(amountValue)
        : BigInt(0);
      if (amount <= BigInt(0) || amount > MAX_MINOR_UNITS) {
        fieldErrors.push({ field: `tenders.${index}.amountMinor`, message: "Enter a positive amount in minor currency units." });
      }
      const reference = tender.reference === undefined || tender.reference === null
        ? null
        : typeof tender.reference === "string"
          ? tender.reference.trim()
          : "";
      if (reference !== null && reference.length > 120) {
        fieldErrors.push({ field: `tenders.${index}.reference`, message: "Use at most 120 characters." });
      } else if (reference === "") {
        fieldErrors.push({ field: `tenders.${index}.reference`, message: "Reference must be text or null." });
      }
      if (method && amount > BigInt(0) && amount <= MAX_MINOR_UNITS && reference !== "") {
        tenders.push({ method, amountMinor: amount, reference });
      }
    });
  }

  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the checkout fields.", requestId, fieldErrors);
  }

  const fingerprint = hash({
    actorId: authorization.access.userId,
    locationId,
    lines: lines.map((line) => ({ variantId: line.variantId, quantity: line.quantity.toString() })),
    tenders: tenders.map((tender) => ({
      method: tender.method,
      amountMinor: tender.amountMinor.toString(),
      reference: tender.reference,
    })),
  });

  try {
    const result = await getPrismaClient().$transaction(async (transaction) => {
      await transaction.$queryRaw<{ acquired: boolean }[]>`
        SELECT pg_advisory_xact_lock(hashtextextended(${`${shopId}:${idempotencyKey}`}, 0)) IS NULL AS "acquired"
      `;
      const previous = await transaction.sale.findUnique({
        where: { shopId_idempotencyKey: { shopId, idempotencyKey } },
        select: { ...saleSelect, requestFingerprint: true },
      });
      if (previous) {
        return previous.requestFingerprint === fingerprint
          ? { kind: "replayed" as const, sale: previous }
          : { kind: "idempotency-conflict" as const };
      }

      const [location, variants] = await Promise.all([
        transaction.location.findFirst({
          where: { id: locationId, shopId, isActive: true },
          select: { id: true },
        }),
        transaction.productVariant.findMany({
          where: {
            shopId,
            id: { in: lines.map((line) => line.variantId) },
            isActive: true,
            product: { isActive: true, archivedAt: null },
          },
          select: {
            id: true,
            label: true,
            sku: true,
            unit: true,
            costMinor: true,
            sellingPriceMinor: true,
            product: {
              select: {
                name: true,
                taxRateBps: true,
                taxInclusive: true,
              },
            },
          },
        }),
      ]);
      if (!location || variants.length !== lines.length) return { kind: "invalid-reference" as const };

      const variantById = new Map(variants.map((variant) => [variant.id, variant]));
      const balanceRows = await transaction.$queryRaw<{
        variantId: string;
        onHand: Prisma.Decimal;
        reserved: Prisma.Decimal;
      }[]>`
        SELECT "variantId", "onHand", "reserved"
        FROM "StockBalance"
        WHERE "shopId" = ${shopId}
          AND "locationId" = ${locationId}
          AND "variantId" IN (${Prisma.join(lines.map(({ variantId }) => Prisma.sql`${variantId}::uuid`))})
        ORDER BY "variantId"
        FOR UPDATE
      `;
      const balancesByVariant = new Map(balanceRows.map((balance) => [balance.variantId, balance]));

      for (const line of lines) {
        const balance = balancesByVariant.get(line.variantId);
        const onHandMilli = balance ? BigInt(balance.onHand.mul(1000).toFixed(0)) : BigInt(0);
        const reservedMilli = balance ? BigInt(balance.reserved.mul(1000).toFixed(0)) : BigInt(0);
        if (onHandMilli - reservedMilli < line.quantityMilli) {
          return { kind: "insufficient-stock" as const, variantId: line.variantId };
        }
      }

      const saleLines = lines.map((line) => {
        const variant = variantById.get(line.variantId);
        if (!variant) throw new Error("Validated checkout variant was not loaded.");
        const baseMinor = roundHalfUp(
          variant.sellingPriceMinor * line.quantityMilli,
          BigInt(1000),
        );
        const taxMinor = variant.product.taxInclusive
          ? roundHalfUp(
              baseMinor * BigInt(variant.product.taxRateBps),
              BigInt(10_000 + variant.product.taxRateBps),
            )
          : roundHalfUp(
              baseMinor * BigInt(variant.product.taxRateBps),
              BigInt(10_000),
            );
        const totalMinor = variant.product.taxInclusive ? baseMinor : baseMinor + taxMinor;
        const subtotalNetMinor = variant.product.taxInclusive ? baseMinor - taxMinor : baseMinor;
        return {
          variantId: line.variantId,
          quantity: line.quantity,
          productName: variant.product.name,
          variantLabel: variant.label,
          sku: variant.sku,
          unit: variant.unit,
          unitPriceMinor: variant.sellingPriceMinor,
          costMinor: variant.costMinor,
          taxRateBps: variant.product.taxRateBps,
          taxMinor,
          lineTotalMinor: totalMinor,
          subtotalMinor: subtotalNetMinor,
        };
      });

      const subtotalMinor = saleLines.reduce((sum, line) => sum + line.subtotalMinor, BigInt(0));
      const taxMinor = saleLines.reduce((sum, line) => sum + line.taxMinor, BigInt(0));
      const totalMinor = saleLines.reduce((sum, line) => sum + line.lineTotalMinor, BigInt(0));
      if (totalMinor <= BigInt(0) || totalMinor > MAX_MINOR_UNITS) {
        return { kind: "invalid-total" as const };
      }
      const tenderTotal = tenders.reduce((sum, tender) => sum + tender.amountMinor, BigInt(0));
      if (tenderTotal !== totalMinor) return { kind: "tender-mismatch" as const };

      const shop = await transaction.shop.update({
        where: { id: shopId },
        data: { nextReceiptNumber: { increment: 1 } },
        select: { nextReceiptNumber: true, currency: true, timezone: true },
      });
      const now = new Date();
      const date = businessDate(now, shop.timezone);
      const sale = await transaction.sale.create({
        data: {
          shopId,
          locationId,
          cashierId: authorization.access.userId,
          receiptNumber: `${date.replaceAll("-", "")}-${String(shop.nextReceiptNumber).padStart(6, "0")}`,
          status: SaleStatus.COMPLETED,
          currency: shop.currency,
          subtotalMinor,
          taxMinor,
          totalMinor,
          businessDate: date,
          idempotencyKey,
          requestFingerprint: fingerprint,
          lines: {
            create: saleLines.map((line) => ({
              productName: line.productName,
              variantLabel: line.variantLabel,
              sku: line.sku,
              unit: line.unit,
              quantity: line.quantity,
              unitPriceMinor: line.unitPriceMinor,
              costMinor: line.costMinor,
              taxRateBps: line.taxRateBps,
              taxMinor: line.taxMinor,
              lineTotalMinor: line.lineTotalMinor,
            })),
          },
          tenders: {
            create: tenders.map((tender) => ({
              method: tender.method,
              amountMinor: tender.amountMinor,
              reference: tender.reference,
              status: tender.method === TenderMethod.CASH
                ? TenderStatus.CONFIRMED
                : TenderStatus.PENDING_VERIFICATION,
            })),
          },
        },
        select: saleSelect,
      });

      for (const line of saleLines) {
        const balance = balancesByVariant.get(line.variantId);
        if (!balance) throw new Error("Stock balance was not locked for a validated sale line.");
        const nextOnHand = balance.onHand.sub(line.quantity);
        await transaction.stockBalance.update({
          where: {
            shopId_locationId_variantId: { shopId, locationId, variantId: line.variantId },
          },
          data: { onHand: nextOnHand },
        });
        await transaction.stockMovement.create({
          data: {
            shopId,
            locationId,
            variantId: line.variantId,
            actorId: authorization.access.userId,
            type: StockMovementType.SALE,
            quantity: line.quantity.negated(),
            unitCostMinor: line.costMinor,
            reason: `Sale ${sale.receiptNumber}`,
            idempotencyKey: `sale:${sale.id}:${line.variantId}`,
            requestFingerprint: hash({ saleId: sale.id, variantId: line.variantId }),
            requestId,
          },
        });
      }

      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: "sales.completed",
          resourceType: "sale",
          resourceId: sale.id,
          reason: "Sale completed at point of sale.",
          requestId,
          metadata: {
            receiptNumber: sale.receiptNumber,
            totalMinor: totalMinor.toString(),
            currency: shop.currency,
            lineCount: saleLines.length,
          },
        },
      });

      return { kind: "created" as const, sale };
    });

    if (result.kind === "invalid-reference") {
      return errorResponse(400, "VALIDATION_ERROR", "The location or item is unavailable.", requestId);
    }
    if (result.kind === "insufficient-stock") {
      return errorResponse(
        409,
        "INSUFFICIENT_STOCK",
        "There is not enough available stock to complete this sale.",
        requestId,
        [{ field: "lines", message: "Check the selected item quantities against available stock." }],
      );
    }
    if (result.kind === "invalid-total") {
      return errorResponse(400, "VALIDATION_ERROR", "The sale total is outside the supported range.", requestId);
    }
    if (result.kind === "tender-mismatch") {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "Tender amounts must exactly equal the server-calculated sale total.",
        requestId,
        [{ field: "tenders", message: "Recalculate tenders from the current cart total." }],
      );
    }
    if (result.kind === "idempotency-conflict") {
      return errorResponse(409, "IDEMPOTENCY_CONFLICT", "This key was already used for a different sale.", requestId);
    }
    return Response.json(
      { sale: serializeSale(result.sale), replayed: result.kind === "replayed", requestId },
      { status: result.kind === "created" ? 201 : 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await getPrismaClient().sale.findUnique({
        where: { shopId_idempotencyKey: { shopId, idempotencyKey } },
        select: { ...saleSelect, requestFingerprint: true },
      });
      if (existing) {
        if (existing.requestFingerprint !== fingerprint) {
          return errorResponse(409, "IDEMPOTENCY_CONFLICT", "This key was already used for a different sale.", requestId);
        }
        return Response.json(
          { sale: serializeSale(existing), replayed: true, requestId },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
    }
    throw error;
  }
}
