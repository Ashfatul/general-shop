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

export async function GET(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "sales.create", requestId);
  if (authorization.response) return authorization.response;

  const { searchParams } = new URL(request.url);
  const locationId = searchParams.get("locationId");
  const search = searchParams.get("search")?.trim() ?? "";
  if (
    (locationId !== null && !UUID_PATTERN.test(locationId)) ||
    search.length > 100
  ) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the location and search values.", requestId);
  }

  const prisma = getPrismaClient();
  const locations = await prisma.location.findMany({
    where: { shopId, isActive: true },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
    select: { id: true, name: true, isDefault: true },
  });
  const selectedLocation = locationId
    ? locations.find((location) => location.id === locationId)
    : locations.find((location) => location.isDefault) ?? locations[0];
  if (locationId && !selectedLocation) {
    return errorResponse(404, "NOT_FOUND", "The requested location is unavailable.", requestId);
  }

  const [shop, variants, balances] = await Promise.all([
    prisma.shop.findUnique({
      where: { id: shopId },
      select: { currency: true, timezone: true, name: true },
    }),
    prisma.productVariant.findMany({
      where: {
        shopId,
        isActive: true,
        product: {
          isActive: true,
          archivedAt: null,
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
        },
      },
      orderBy: [{ product: { name: "asc" } }, { isDefault: "desc" }, { label: "asc" }],
      take: 100,
      select: {
        id: true,
        label: true,
        sku: true,
        unit: true,
        sellingPriceMinor: true,
        product: {
          select: {
            name: true,
            nameBn: true,
            imageRef: true,
            taxRateBps: true,
            taxInclusive: true,
            category: { select: { id: true, name: true } },
          },
        },
      },
    }),
    selectedLocation
      ? prisma.stockBalance.findMany({
          where: { shopId, locationId: selectedLocation.id },
          select: { variantId: true, onHand: true, reserved: true },
        })
      : Promise.resolve([]),
  ]);
  if (!shop) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }
  const availableByVariant = new Map(
    balances.map((balance) => [
      balance.variantId,
      balance.onHand.sub(balance.reserved).toString(),
    ]),
  );

  return Response.json(
    {
      shop,
      locations,
      selectedLocationId: selectedLocation?.id ?? null,
      products: variants.map((variant) => ({
        ...variant,
        sellingPriceMinor: variant.sellingPriceMinor.toString(),
        available: availableByVariant.get(variant.id) ?? "0",
      })),
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
