import { randomUUID } from "node:crypto";
import { hasSameOrigin } from "@/server/auth/csrf";
import { authorizeShop, errorResponse, parseJsonObject, unsupportedFields, UUID_PATTERN } from "@/server/catalog/api";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string; categoryId: string }>;
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }

  const { shopId, categoryId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(categoryId)) {
    return errorResponse(404, "NOT_FOUND", "The requested category is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "catalog.write", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;

  const body = parsed.body;
  const fieldErrors = unsupportedFields(body, ["name", "nameBn", "sortOrder", "archived"]);
  const data: {
    name?: string;
    nameBn?: string | null;
    sortOrder?: number;
    archivedAt?: Date | null;
  } = {};

  if ("name" in body) {
    if (typeof body.name !== "string" || body.name.trim().length < 1 || body.name.trim().length > 100) {
      fieldErrors.push({ field: "name", message: "Enter a category name up to 100 characters." });
    } else {
      data.name = body.name.trim();
    }
  }
  if ("nameBn" in body) {
    if (body.nameBn !== null && (typeof body.nameBn !== "string" || body.nameBn.trim().length > 100)) {
      fieldErrors.push({ field: "nameBn", message: "Use at most 100 characters." });
    } else {
      data.nameBn = typeof body.nameBn === "string" && body.nameBn.trim() ? body.nameBn.trim() : null;
    }
  }
  if ("sortOrder" in body) {
    if (
      typeof body.sortOrder !== "number" ||
      !Number.isInteger(body.sortOrder) ||
      body.sortOrder < 0 ||
      body.sortOrder > 100_000
    ) {
      fieldErrors.push({ field: "sortOrder", message: "Use a whole number from 0 to 100000." });
    } else {
      data.sortOrder = body.sortOrder;
    }
  }
  if ("archived" in body) {
    if (typeof body.archived !== "boolean") {
      fieldErrors.push({ field: "archived", message: "Choose whether to archive this category." });
    } else {
      data.archivedAt = body.archived ? new Date() : null;
    }
  }
  if (Object.keys(body).length === 0) {
    fieldErrors.push({ field: "body", message: "Provide at least one category field to update." });
  }
  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the category fields.", requestId, fieldErrors);
  }

  const prisma = getPrismaClient();
  const result = await prisma.$transaction(async (transaction) => {
    const existing = await transaction.category.findFirst({
      where: { id: categoryId, shopId },
      select: { id: true },
    });
    if (!existing) return null;

    const updated = await transaction.category.update({
      where: { id: existing.id },
      data,
      select: {
        id: true,
        name: true,
        nameBn: true,
        parentId: true,
        sortOrder: true,
        archivedAt: true,
        _count: { select: { products: true, children: true } },
      },
    });

    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "catalog.category.updated",
        resourceType: "category",
        resourceId: updated.id,
        reason: "Shop member updated a catalog category.",
        requestId,
        metadata: { archived: updated.archivedAt !== null },
      },
    });

    return updated;
  });

  if (!result) {
    return errorResponse(404, "NOT_FOUND", "The requested category is unavailable.", requestId);
  }

  return Response.json({ category: result, requestId }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const { shopId, categoryId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(categoryId)) {
    return errorResponse(404, "NOT_FOUND", "The requested category is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "catalog.write", requestId);
  if (authorization.response) return authorization.response;

  const database = getPrismaClient();
  const category = await database.category.findFirst({
    where: { id: categoryId, shopId, archivedAt: null },
    select: { id: true },
  });
  if (!category) {
    return errorResponse(404, "NOT_FOUND", "The requested category is unavailable.", requestId);
  }
  await database.$transaction(async (transaction) => {
    await transaction.category.update({
      where: { id: categoryId },
      data: { archivedAt: new Date() },
    });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "catalog.category.archived",
        resourceType: "category",
        resourceId: categoryId,
        reason: "Shop member archived a catalog category.",
        requestId,
        metadata: {},
      },
    });
  });
  return Response.json({ deleted: true, requestId }, { headers: { "Cache-Control": "no-store" } });
}
