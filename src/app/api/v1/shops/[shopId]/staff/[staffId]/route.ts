import { randomUUID } from "node:crypto";
import { MembershipStatus } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeBangladeshMobile } from "@/server/auth/bangladesh-phone";
import {
  authorizeShop,
  errorResponse,
  parseJsonObject,
  UUID_PATTERN,
} from "@/server/catalog/api";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ shopId: string; staffId: string }>;
};

export async function PATCH(request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const { shopId, staffId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(staffId)) {
    return errorResponse(404, "NOT_FOUND", "The requested staff member is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "staff.manage", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;
  const body = parsed.body;
  const database = getPrismaClient();
  const membership = await database.membership.findFirst({
    where: { id: staffId, shopId },
    select: {
      id: true,
      userId: true,
      status: true,
      role: { select: { id: true, name: true } },
    },
  });
  if (!membership) {
    return errorResponse(404, "NOT_FOUND", "The requested staff member is unavailable.", requestId);
  }
  if (membership.role.name === "Owner") {
    return errorResponse(403, "FORBIDDEN", "The store owner account cannot be modified here.", requestId);
  }

  const fieldErrors: { field: string; message: string }[] = [];
  const userData: { name?: string; phone?: string | null } = {};
  let nextRoleId: string | undefined;

  if ("name" in body) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 100) {
      fieldErrors.push({ field: "name", message: "Enter a staff name between 2 and 100 characters." });
    } else {
      userData.name = name;
    }
  }
  if ("phone" in body) {
    const raw = typeof body.phone === "string" ? body.phone.trim() : "";
    const phone = raw ? normalizeBangladeshMobile(raw) : null;
    if (raw && !phone) {
      fieldErrors.push({ field: "phone", message: "Enter a valid Bangladesh mobile number." });
    } else {
      userData.phone = phone;
    }
  }
  if ("roleId" in body) {
    const roleId = typeof body.roleId === "string" ? body.roleId : "";
    if (!UUID_PATTERN.test(roleId)) {
      fieldErrors.push({ field: "roleId", message: "Choose a valid staff role." });
    } else {
      nextRoleId = roleId;
    }
  }
  if (Object.keys(body).length === 0) {
    fieldErrors.push({ field: "body", message: "Provide at least one field to update." });
  }

  let nextRole: { id: string; name: string } | null = null;
  if (nextRoleId) {
    nextRole = await database.role.findFirst({
      where: { id: nextRoleId, shopId, name: { not: "Owner" } },
      select: { id: true, name: true },
    });
    if (!nextRole) {
      fieldErrors.push({ field: "roleId", message: "Choose a role in this shop other than Owner." });
    }
  }
  if (fieldErrors.length > 0) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the staff details.", requestId, fieldErrors);
  }

  const updated = await database.$transaction(async (transaction) => {
    if (Object.keys(userData).length > 0) {
      await transaction.user.update({
        where: { id: membership.userId },
        data: userData,
      });
    }
    const updatedMembership = await transaction.membership.update({
      where: { id: membership.id },
      data: { ...(nextRole ? { roleId: nextRole.id } : {}) },
      select: {
        id: true,
        status: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true, phone: true, status: true } },
        role: { select: { id: true, name: true } },
      },
    });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "staff.updated",
        resourceType: "membership",
        resourceId: membership.id,
        reason: "Shop admin updated a staff member.",
        requestId,
        metadata: {
          updatedFields: Object.keys(body).sort(),
          roleId: updatedMembership.role.id,
        },
      },
    });
    return updatedMembership;
  });

  return Response.json(
    {
      staff: {
        id: updated.id,
        userId: updated.user.id,
        name: updated.user.name ?? updated.user.email?.split("@")[0] ?? "Staff",
        email: updated.user.email ?? "",
        phone: updated.user.phone ?? "",
        userStatus: updated.user.status,
        status: updated.status,
        roleId: updated.role.id,
        roleName: updated.role.name,
        isOwner: false,
        createdAt: updated.createdAt.toISOString(),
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
  const { shopId, staffId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(staffId)) {
    return errorResponse(404, "NOT_FOUND", "The requested staff member is unavailable.", requestId);
  }
  const authorization = await authorizeShop(shopId, "staff.manage", requestId);
  if (authorization.response) return authorization.response;

  const database = getPrismaClient();
  const membership = await database.membership.findFirst({
    where: { id: staffId, shopId },
    select: { id: true, userId: true, role: { select: { name: true } } },
  });
  if (!membership) {
    return errorResponse(404, "NOT_FOUND", "The requested staff member is unavailable.", requestId);
  }
  if (membership.role.name === "Owner") {
    return errorResponse(403, "FORBIDDEN", "The store owner account cannot be removed.", requestId);
  }

  await database.$transaction(async (transaction) => {
    await transaction.membership.update({
      where: { id: membership.id },
      data: { status: MembershipStatus.REMOVED },
    });
    await transaction.session.updateMany({
      where: { userId: membership.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: authorization.access.userId,
        action: "staff.removed",
        resourceType: "membership",
        resourceId: membership.id,
        reason: "Shop admin removed a staff member.",
        requestId,
        metadata: { userId: membership.userId },
      },
    });
  });

  return Response.json(
    { removed: true, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
