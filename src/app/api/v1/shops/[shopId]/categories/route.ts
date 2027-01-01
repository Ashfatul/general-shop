import { randomUUID } from "node:crypto";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getPrismaClient } from "@/server/db/client";
import {
  authorizeShop,
  errorResponse,
  parseJsonObject,
  unsupportedFields,
  UUID_PATTERN,
} from "@/server/catalog/api";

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

  const authorization = await authorizeShop(shopId, "catalog.read", requestId);
  if (authorization.response) return authorization.response;

  const { searchParams } = new URL(request.url);
  const limitValue = Number(searchParams.get("limit") ?? "100");
  const cursor = searchParams.get("cursor");
  const includeArchivedValue = searchParams.get("includeArchived");

  if (
    !Number.isInteger(limitValue) ||
    limitValue < 1 ||
    limitValue > 100 ||
    (cursor !== null && !UUID_PATTERN.test(cursor)) ||
    (includeArchivedValue !== null && !["true", "false"].includes(includeArchivedValue))
  ) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Use a limit from 1 to 100 and a valid category cursor.",
      requestId,
    );
  }

  const prisma = getPrismaClient();
  if (cursor) {
    const cursorCategory = await prisma.category.findFirst({
      where: { id: cursor, shopId },
      select: { id: true },
    });
    if (!cursorCategory) {
      return errorResponse(400, "VALIDATION_ERROR", "The category cursor is unavailable.", requestId);
    }
  }

  const categories = await prisma.category.findMany({
    where: {
      shopId,
      archivedAt: includeArchivedValue === "true" ? undefined : null,
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
    take: limitValue + 1,
    ...(cursor ? { cursor: { id_shopId: { id: cursor, shopId } }, skip: 1 } : {}),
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

  const hasMore = categories.length > limitValue;
  const page = hasMore ? categories.slice(0, limitValue) : categories;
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
      categories: page,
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
    return errorResponse(
      403,
      "FORBIDDEN",
      "This request must come from the same origin.",
      requestId,
    );
  }

  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
  }

  const authorization = await authorizeShop(shopId, "catalog.write", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;

  const body = parsed.body;
  const fieldErrors = unsupportedFields(body, ["name", "nameBn", "parentId", "sortOrder"]);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const nameBn = body.nameBn === undefined ? null : body.nameBn;
  const parentId = body.parentId === undefined ? null : body.parentId;
  const sortOrder =
    typeof body.sortOrder === "number" || body.sortOrder === undefined
      ? body.sortOrder ?? 0
      : Number.NaN;

  if (name.length < 1 || name.length > 100) {
    fieldErrors.push({ field: "name", message: "Enter a category name up to 100 characters." });
  }
  if (
    nameBn !== null &&
    (typeof nameBn !== "string" || nameBn.trim().length > 100)
  ) {
    fieldErrors.push({ field: "nameBn", message: "Use at most 100 characters." });
  }
  if (
    parentId !== null &&
    (typeof parentId !== "string" || !UUID_PATTERN.test(parentId))
  ) {
    fieldErrors.push({ field: "parentId", message: "Choose a valid parent category." });
  }
  if (
    typeof sortOrder !== "number" ||
    !Number.isInteger(sortOrder) ||
    sortOrder < 0 ||
    sortOrder > 100_000
  ) {
    fieldErrors.push({ field: "sortOrder", message: "Use a whole number from 0 to 100000." });
  }
  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the category fields.", requestId, fieldErrors);
  }

  const prisma = getPrismaClient();
  if (parentId) {
    const parent = await prisma.category.findFirst({
      where: { id: parentId, shopId, archivedAt: null },
      select: { id: true },
    });
    if (!parent) {
      return errorResponse(
        400,
        "VALIDATION_ERROR",
        "The parent category is unavailable in this shop.",
        requestId,
        [{ field: "parentId", message: "Choose an active category in this shop." }],
      );
    }
  }

  const category = await prisma.$transaction(async (transaction) => {
    const created = await transaction.category.create({
      data: {
        shopId,
        name,
        nameBn: typeof nameBn === "string" && nameBn.trim() ? nameBn.trim() : null,
        parentId: typeof parentId === "string" ? parentId : null,
        sortOrder,
      },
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
        action: "catalog.category.created",
        resourceType: "category",
        resourceId: created.id,
        reason: "Shop member created a catalog category.",
        requestId,
        metadata: {},
      },
    });

    return created;
  });

  return Response.json({ category, requestId }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

