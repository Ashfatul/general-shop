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
  params: Promise<{ shopId: string; customerId: string }>;
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const { shopId, customerId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(customerId)) {
    return errorResponse(404, "NOT_FOUND", "The requested customer is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "customers.write", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;
  const body = parsed.body;
  const database = getPrismaClient();
  const existing = await database.customer.findFirst({
    where: { id: customerId, shopId },
    select: { id: true },
  });
  if (!existing) {
    return errorResponse(404, "NOT_FOUND", "The requested customer is unavailable.", requestId);
  }

  const data: {
    name?: string;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    notes?: string | null;
  } = {};
  const fieldErrors: { field: string; message: string }[] = [];
  if ("name" in body) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 1 || name.length > 120) {
      fieldErrors.push({ field: "name", message: "Enter a customer name up to 120 characters." });
    } else {
      data.name = name;
    }
  }
  if ("phone" in body) {
    const value = typeof body.phone === "string" ? body.phone.trim() : "";
    if (value.length > 40) fieldErrors.push({ field: "phone", message: "Phone is too long." });
    else data.phone = value || null;
  }
  if ("email" in body) {
    const value = typeof body.email === "string" ? body.email.trim() : "";
    if (value && (!value.includes("@") || value.length > 160)) {
      fieldErrors.push({ field: "email", message: "Enter a valid email address." });
    } else {
      data.email = value || null;
    }
  }
  if ("address" in body) {
    const value = typeof body.address === "string" ? body.address.trim() : "";
    if (value.length > 300) fieldErrors.push({ field: "address", message: "Address is too long." });
    else data.address = value || null;
  }
  if ("notes" in body) {
    const value = typeof body.notes === "string" ? body.notes.trim() : "";
    if (value.length > 1000) fieldErrors.push({ field: "notes", message: "Notes are too long." });
    else data.notes = value || null;
  }
  if (Object.keys(data).length === 0 && fieldErrors.length === 0) {
    fieldErrors.push({ field: "body", message: "Provide at least one customer field." });
  }
  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the customer fields.", requestId, fieldErrors);
  }

  const updated = await database.$transaction(async (transaction) => {
    const customer = await transaction.customer.update({
      where: { id: customerId },
      data,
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
        action: "customer.updated",
        resourceType: "customer",
        resourceId: customerId,
        reason: "Shop member updated a customer record.",
        requestId,
        metadata: { updatedFields: Object.keys(data).sort() },
      },
    });
    return customer;
  });

  return Response.json(
    {
      customer: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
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
  const { shopId, customerId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(customerId)) {
    return errorResponse(404, "NOT_FOUND", "The requested customer is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "customers.write", requestId);
  if (authorization.response) return authorization.response;

  const database = getPrismaClient();
  const existing = await database.customer.findFirst({
    where: { id: customerId, shopId },
    select: { id: true, name: true },
  });
  if (!existing) {
    return errorResponse(404, "NOT_FOUND", "The requested customer is unavailable.", requestId);
  }

  await database.$transaction(async (transaction) => {
    await transaction.customer.delete({ where: { id: customerId } });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "customer.deleted",
        resourceType: "customer",
        resourceId: customerId,
        reason: "Shop member deleted a customer record.",
        requestId,
        metadata: { name: existing.name },
      },
    });
  });

  return Response.json(
    { deleted: true, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
