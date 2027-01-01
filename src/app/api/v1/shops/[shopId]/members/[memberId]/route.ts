import { randomUUID } from "node:crypto";
import { MembershipStatus, UserStatus } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import { getShopOwnerAuthority } from "@/server/tenancy/shop-access";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RouteContext = {
  params: Promise<{ shopId: string; memberId: string }>;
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
    return errorResponse(
      403,
      "FORBIDDEN",
      "This request must come from the same origin.",
      requestId,
    );
  }

  const { shopId, memberId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(memberId)) {
    return errorResponse(404, "NOT_FOUND", "The requested member is unavailable.", requestId);
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(
      401,
      "UNAUTHENTICATED",
      "Sign in to manage shop members.",
      requestId,
    );
  }

  if (!session.user.hasTotp || !session.mfaVerifiedAt) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Verify two-factor authentication before managing shop members.",
      requestId,
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Request body must be valid JSON.",
      requestId,
    );
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Request body must be a JSON object.",
      requestId,
    );
  }

  const body = payload as Record<string, unknown>;
  const roleId = typeof body.roleId === "string" ? body.roleId : "";
  const fieldErrors: { field: string; message: string }[] = [];
  for (const field of Object.keys(body)) {
    if (field !== "roleId") {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }
  if (!UUID_PATTERN.test(roleId)) {
    fieldErrors.push({
      field: "roleId",
      message: "Choose a valid shop role.",
    });
  }
  if (fieldErrors.length > 0) {
    return Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Check the selected role.",
          fieldErrors,
          requestId,
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await getPrismaClient().$transaction(async (transaction) => {
    await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Shop" WHERE "id" = ${shopId} FOR UPDATE
    `;

    const authority = await getShopOwnerAuthority(
      transaction,
      shopId,
      session.user.id,
    );
    if (!authority) {
      return { kind: "forbidden" as const };
    }

    const lockedMember = await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Membership"
      WHERE "id" = ${memberId} AND "shopId" = ${shopId}
      FOR UPDATE
    `;
    if (lockedMember.length === 0) {
      return { kind: "not-found" as const };
    }

    const member = await transaction.membership.findFirst({
      where: {
        id: memberId,
        shopId,
        status: MembershipStatus.ACTIVE,
        userId: { not: authority.userId },
        user: { status: UserStatus.ACTIVE },
      },
      select: {
        id: true,
        userId: true,
        roleId: true,
        role: { select: { name: true } },
      },
    });
    if (!member || member.role.name === "Owner") {
      return { kind: "not-found" as const };
    }

    const role = await transaction.role.findFirst({
      where: {
        id: roleId,
        shopId,
        name: { not: "Owner" },
      },
      select: {
        id: true,
        name: true,
        permissions: { select: { permissionKey: true } },
      },
    });
    if (!role || role.id === authority.ownerRoleId) {
      return { kind: "invalid-role" as const };
    }

    const allowedPermissions = new Set(authority.permissionKeys);
    if (
      role.permissions.length >= allowedPermissions.size ||
      role.permissions.some(({ permissionKey }) => !allowedPermissions.has(permissionKey))
    ) {
      return { kind: "permission-denied" as const };
    }

    const updated = await transaction.membership.update({
      where: { id: member.id },
      data: { roleId: role.id },
      select: { id: true, userId: true },
    });

    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: session.user.id,
        action: "membership.role.updated",
        resourceType: "membership",
        resourceId: member.id,
        reason: "Shop owner assigned a shop-scoped role to a subordinate member.",
        requestId,
        metadata: {
          memberUserId: updated.userId,
          previousRoleId: member.roleId,
          roleId: role.id,
        },
      },
    });

    return {
      kind: "updated" as const,
      member: {
        id: updated.id,
        roleId: role.id,
        roleName: role.name,
      },
    };
  });

  if (result.kind === "forbidden") {
    return errorResponse(
      403,
      "FORBIDDEN",
      "Only this shop's active owner can manage its members.",
      requestId,
    );
  }

  if (result.kind === "not-found") {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested member is unavailable.",
      requestId,
    );
  }

  if (result.kind === "invalid-role") {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Choose a role in this shop other than Owner.",
      requestId,
    );
  }

  if (result.kind === "permission-denied") {
    return errorResponse(
      403,
      "FORBIDDEN",
      "The assigned role must remain strictly below the owner's authority.",
      requestId,
    );
  }

  return Response.json(
    { member: result.member, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
