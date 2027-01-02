import { randomUUID } from "node:crypto";
import { MembershipStatus, Prisma } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import { getShopOwnerAuthority } from "@/server/tenancy/shop-access";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RouteContext = {
  params: Promise<{ shopId: string; roleId: string }>;
};

function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
  fieldErrors: { field: string; message: string }[] = [],
) {
  return Response.json(
    { error: { code, message, fieldErrors, requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const { shopId, roleId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(roleId)) {
    return errorResponse(404, "NOT_FOUND", "The requested role is unavailable.", requestId);
  }
  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to manage shop roles.", requestId);
  }
  if (session.user.hasTotp && !session.mfaVerifiedAt) {
    return errorResponse(403, "MFA_REQUIRED", "Verify two-factor authentication before managing shop roles.", requestId);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(400, "VALIDATION_ERROR", "Request body must be valid JSON.", requestId);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return errorResponse(400, "VALIDATION_ERROR", "Request body must be a JSON object.", requestId);
  }
  const body = payload as Record<string, unknown>;
  const fieldErrors: { field: string; message: string }[] = [];
  for (const field of Object.keys(body)) {
    if (field !== "name" && field !== "permissionKeys") {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }
  const name = typeof body.name === "string" ? body.name.trim() : undefined;
  const permissionKeys = body.permissionKeys;
  if (name !== undefined && (name.length < 2 || name.length > 40)) {
    fieldErrors.push({ field: "name", message: "Choose a 2–40 character role name." });
  }
  if (
    permissionKeys !== undefined &&
    (!Array.isArray(permissionKeys) ||
      permissionKeys.length > 100 ||
      permissionKeys.some((key) => typeof key !== "string") ||
      new Set(permissionKeys).size !== permissionKeys.length)
  ) {
    fieldErrors.push({ field: "permissionKeys", message: "Choose a valid, non-duplicated permission list." });
  }
  if (Object.keys(body).length === 0) {
    fieldErrors.push({ field: "body", message: "Provide at least one field to update." });
  }
  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the role fields.", requestId, fieldErrors);
  }

  try {
    const result = await getPrismaClient().$transaction(async (transaction) => {
      const authority = await getShopOwnerAuthority(transaction, shopId, session.user.id);
      if (!authority) return { kind: "forbidden" as const };
      const role = await transaction.role.findFirst({
        where: { id: roleId, shopId },
        select: { id: true, name: true, isSystem: true },
      });
      if (!role) return { kind: "not-found" as const };
      if (role.id === authority.ownerRoleId || role.name === "Owner") {
        return { kind: "owner" as const };
      }
      if (name !== undefined) {
        if (name.toLowerCase() === "owner") return { kind: "duplicate-name" as const };
        const duplicate = await transaction.role.findFirst({
          where: {
            shopId,
            id: { not: roleId },
            name: { equals: name, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (duplicate) return { kind: "duplicate-name" as const };
      }
      if (permissionKeys !== undefined) {
        const keys = permissionKeys as string[];
        const catalogMatches = await transaction.permission.count({ where: { key: { in: keys } } });
        if (catalogMatches !== keys.length) return { kind: "invalid-permissions" as const };
        await transaction.rolePermission.deleteMany({ where: { roleId } });
        if (keys.length > 0) {
          await transaction.rolePermission.createMany({
            data: keys.map((permissionKey) => ({ roleId, permissionKey })),
          });
        }
      }
      const updated = await transaction.role.update({
        where: { id: roleId },
        data: { ...(name !== undefined ? { name } : {}) },
        select: {
          id: true,
          name: true,
          isSystem: true,
          permissions: { select: { permissionKey: true } },
        },
      });
      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: session.user.id,
          action: "role.updated",
          resourceType: "role",
          resourceId: roleId,
          reason: "Shop owner updated a shop-scoped role.",
          requestId,
          metadata: { name: updated.name, permissionKeys: updated.permissions.map((p) => p.permissionKey) },
        },
      });
      return {
        kind: "updated" as const,
        role: {
          id: updated.id,
          name: updated.name,
          isSystem: updated.isSystem,
          isOwner: false,
          permissionKeys: updated.permissions.map((p) => p.permissionKey),
        },
      };
    });

    if (result.kind === "forbidden") {
      return errorResponse(403, "FORBIDDEN", "Only this shop's active owner can manage its roles.", requestId);
    }
    if (result.kind === "not-found") {
      return errorResponse(404, "NOT_FOUND", "The requested role is unavailable.", requestId);
    }
    if (result.kind === "owner") {
      return errorResponse(403, "FORBIDDEN", "The Owner role cannot be modified.", requestId);
    }
    if (result.kind === "duplicate-name") {
      return errorResponse(409, "CONFLICT", "A role with that name already exists in this shop.", requestId);
    }
    if (result.kind === "invalid-permissions") {
      return errorResponse(400, "VALIDATION_ERROR", "One or more selected permissions are unavailable.", requestId);
    }
    return Response.json({ role: result.role, requestId }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return errorResponse(409, "CONFLICT", "A role with that name already exists in this shop.", requestId);
    }
    throw error;
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const { shopId, roleId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(roleId)) {
    return errorResponse(404, "NOT_FOUND", "The requested role is unavailable.", requestId);
  }
  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(401, "UNAUTHENTICATED", "Sign in to manage shop roles.", requestId);
  }
  if (session.user.hasTotp && !session.mfaVerifiedAt) {
    return errorResponse(403, "MFA_REQUIRED", "Verify two-factor authentication before managing shop roles.", requestId);
  }

  const result = await getPrismaClient().$transaction(async (transaction) => {
    const authority = await getShopOwnerAuthority(transaction, shopId, session.user.id);
    if (!authority) return { kind: "forbidden" as const };
    const role = await transaction.role.findFirst({
      where: { id: roleId, shopId },
      select: { id: true, name: true },
    });
    if (!role) return { kind: "not-found" as const };
    if (role.id === authority.ownerRoleId || role.name === "Owner") {
      return { kind: "owner" as const };
    }

    const fallback = await transaction.role.findFirst({
      where: { shopId, id: { not: roleId }, name: { not: "Owner" } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    if (!fallback) return { kind: "no-fallback" as const };

    const moved = await transaction.membership.updateMany({
      where: { shopId, roleId },
      data: { roleId: fallback.id, status: MembershipStatus.ACTIVE },
    });
    await transaction.rolePermission.deleteMany({ where: { roleId } });
    await transaction.role.delete({ where: { id: roleId } });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: session.user.id,
        action: "role.deleted",
        resourceType: "role",
        resourceId: roleId,
        reason: "Shop owner deleted a shop-scoped role.",
        requestId,
        metadata: { name: role.name, reassignedTo: fallback.name, reassignedMembers: moved.count },
      },
    });
    return { kind: "deleted" as const, fallbackRole: fallback, reassigned: moved.count };
  });

  if (result.kind === "forbidden") {
    return errorResponse(403, "FORBIDDEN", "Only this shop's active owner can manage its roles.", requestId);
  }
  if (result.kind === "not-found") {
    return errorResponse(404, "NOT_FOUND", "The requested role is unavailable.", requestId);
  }
  if (result.kind === "owner") {
    return errorResponse(403, "FORBIDDEN", "The Owner role cannot be deleted.", requestId);
  }
  if (result.kind === "no-fallback") {
    return errorResponse(409, "CONFLICT", "Create another role before deleting the last assignable role.", requestId);
  }
  return Response.json(
    { deleted: true, fallbackRole: result.fallbackRole, reassigned: result.reassigned, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
