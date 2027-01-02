import { randomUUID } from "node:crypto";
import { hasSameOrigin } from "@/server/auth/csrf";
import {
  authorizeShop,
  errorResponse,
  parseJsonObject,
  UUID_PATTERN,
} from "@/server/catalog/api";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "customers.read", requestId);
  if (authorization.response) return authorization.response;

  const database = getPrismaClient();
  const [shop, customers, recentSales, membership] = await Promise.all([
    database.shop.findUnique({ where: { id: shopId }, select: { currency: true } }),
    database.customer.findMany({
      where: { shopId, archivedAt: null },
      orderBy: [{ name: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        address: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    database.sale.findMany({
      where: { shopId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        receiptNumber: true,
        businessDate: true,
        totalMinor: true,
        status: true,
        tenders: { select: { method: true, status: true } },
      },
    }),
    database.membership.findUnique({
      where: { shopId_userId: { shopId, userId: authorization.access.userId } },
      select: {
        role: {
          select: {
            permissions: {
              where: { permissionKey: "customers.write" },
              select: { permissionKey: true },
            },
          },
        },
      },
    }),
  ]);

  return Response.json(
    {
      currency: shop?.currency ?? "BDT",
      canWrite: (membership?.role.permissions.length ?? 0) > 0,
      customers: customers.map((customer) => ({
        ...customer,
        createdAt: customer.createdAt.toISOString(),
        updatedAt: customer.updatedAt.toISOString(),
      })),
      activity: recentSales.map((sale) => ({
        id: sale.id,
        receiptNumber: sale.receiptNumber,
        businessDate: sale.businessDate,
        totalMinor: sale.totalMinor.toString(),
        status: sale.status,
        paymentMethods: sale.tenders.map((t) => `${t.method} (${t.status})`),
      })),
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
  const authorization = await authorizeShop(shopId, "customers.write", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;
  const body = parsed.body;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";
  const fieldErrors: { field: string; message: string }[] = [];
  if (name.length < 1 || name.length > 120) {
    fieldErrors.push({ field: "name", message: "Enter a customer name up to 120 characters." });
  }
  if (phone.length > 40) fieldErrors.push({ field: "phone", message: "Phone is too long." });
  if (email && (!email.includes("@") || email.length > 160)) {
    fieldErrors.push({ field: "email", message: "Enter a valid email address." });
  }
  if (address.length > 300) fieldErrors.push({ field: "address", message: "Address is too long." });
  if (notes.length > 1000) fieldErrors.push({ field: "notes", message: "Notes are too long." });
  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the customer fields.", requestId, fieldErrors);
  }

  const customer = await getPrismaClient().$transaction(async (transaction) => {
    const created = await transaction.customer.create({
      data: {
        shopId,
        name,
        phone: phone || null,
        email: email || null,
        address: address || null,
        notes: notes || null,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        address: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "customer.created",
        resourceType: "customer",
        resourceId: created.id,
        reason: "Shop member created a customer record.",
        requestId,
        metadata: { name },
      },
    });
    return created;
  });

  return Response.json(
    {
      customer: {
        ...customer,
        createdAt: customer.createdAt.toISOString(),
        updatedAt: customer.updatedAt.toISOString(),
      },
      requestId,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
