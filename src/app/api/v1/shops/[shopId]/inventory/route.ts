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

  const authorization = await authorizeShop(shopId, "inventory.read", requestId);
  if (authorization.response) return authorization.response;

  const locationId = new URL(request.url).searchParams.get("locationId");
  if (locationId !== null && !UUID_PATTERN.test(locationId)) {
    return errorResponse(400, "VALIDATION_ERROR", "Choose a valid location.", requestId);
  }

  const prisma = getPrismaClient();
  const [locations, variants, balances, movements, membership] = await Promise.all([
    prisma.location.findMany({
      where: { shopId, isActive: true },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      select: { id: true, name: true, isDefault: true },
    }),
    prisma.productVariant.findMany({
      where: {
        shopId,
        isActive: true,
        product: { isActive: true, archivedAt: null },
      },
      orderBy: [{ product: { name: "asc" } }, { isDefault: "desc" }, { label: "asc" }],
      select: {
        id: true,
        label: true,
        sku: true,
        unit: true,
        product: { select: { name: true, imageRef: true } },
      },
    }),
    prisma.stockBalance.findMany({
      where: { shopId, ...(locationId ? { locationId } : {}) },
      orderBy: [{ location: { name: "asc" } }, { variant: { product: { name: "asc" } } }],
      select: {
        locationId: true,
        variantId: true,
        onHand: true,
        reserved: true,
        updatedAt: true,
        location: { select: { name: true } },
        variant: {
          select: {
            label: true,
            unit: true,
            sku: true,
            product: { select: { name: true, imageRef: true } },
          },
        },
      },
    }),
    prisma.stockMovement.findMany({
      where: { shopId, ...(locationId ? { locationId } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: {
        id: true,
        type: true,
        quantity: true,
        reason: true,
        createdAt: true,
        location: { select: { name: true } },
        variant: {
          select: {
            label: true,
            unit: true,
            product: { select: { name: true, imageRef: true } },
          },
        },
      },
    }),
    prisma.membership.findUnique({
      where: {
        shopId_userId: { shopId, userId: authorization.access.userId },
      },
      select: {
        role: {
          select: {
            permissions: {
              where: {
                permissionKey: { in: ["inventory.receive", "inventory.adjust"] },
              },
              select: { permissionKey: true },
            },
          },
        },
      },
    }),
  ]);
  const permissions = new Set(membership?.role.permissions.map(({ permissionKey }) => permissionKey));

  return Response.json(
    {
      locations,
      variants,
      balances: balances.map((balance) => ({
        ...balance,
        onHand: balance.onHand.toString(),
        reserved: balance.reserved.toString(),
      })),
      movements: movements.map((movement) => ({
        ...movement,
        quantity: movement.quantity.toString(),
      })),
      canReceive: permissions.has("inventory.receive"),
      canAdjust: permissions.has("inventory.adjust"),
      requestId,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
