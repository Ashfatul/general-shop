import { randomUUID } from "node:crypto";
import { MembershipStatus } from "@/generated/prisma/client";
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
    return errorResponse(
      403,
      "FORBIDDEN",
      "This request must come from the same origin.",
      requestId,
    );
  }

  const { shopId, roleId } = await params;
  if (!UUID_PATTERN.test(shopId) || !UUID_PATTERN.test(roleId)) {
    return errorResponse(404, "NOT_FOUND", "The requested role is unavailable.", requestId);
  }

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(
      401,
      "UNAUTHENTICATED",
      "Sign in to manage shop roles.",
      requestId,
    );
  }

  if (!session.user.hasTotp || !session.mfaVerifiedAt) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Verify two-factor authentication before managing shop roles.",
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
  const permissionKeys = body.permissionKeys;
  const fieldErrors: { field: string; message: string }[] = [];

  for (const field of Object.keys(body)) {
    if (field !== "permissionKeys") {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  if (
    !Array.isArray(permissionKeys) ||
    permissionKeys.length > 100 ||
    permissionKeys.some(
      (permissionKey) => typeof permissionKey !== "string",
    ) ||
    (Array.isArray(permissionKeys) &&
      new Set(permissionKeys).size !== permissionKeys.length)
  ) {
    fieldErrors.push({
      field: "permissionKeys",
      message: "Choose a valid, non-duplicated permission list.",
    });
  }

  if (fieldErrors.length > 0 || !Array.isArray(permissionKeys)) {
    return Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Check the selected permissions.",
          fieldErrors,
          requestId,
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const keys = permissionKeys as string[];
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

    const lockedRole = await transaction.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Role"
      WHERE "id" = ${roleId} AND "shopId" = ${shopId}
      FOR UPDATE
    `;
    if (lockedRole.length === 0) {
      return { kind: "not-found" as const };
    }

    const role = await transaction.role.findFirst({
      where: { id: roleId, shopId },
      select: {
        id: true,
        name: true,
        isSystem: true,
        permissions: { select: { permissionKey: true } },
      },
    });

    if (!role || role.id === authority.ownerRoleId || role.name === "Owner") {
      return { kind: "not-found" as const };
    }

    const ownerAssignedToRole = await transaction.membership.findFirst({
      where: {
        shopId,
        roleId,
        userId: authority.userId,
        status: { not: MembershipStatus.REMOVED },
      },
      select: { id: true },
    });
    if (ownerAssignedToRole) {
      return { kind: "forbidden" as const };
    }

    const allowedPermissionKeys = new Set(authority.permissionKeys);
    if (
      keys.length >= allowedPermissionKeys.size ||
      keys.some((key) => !allowedPermissionKeys.has(key))
    ) {
      return { kind: "permission-denied" as const };
    }

    const catalogMatches = await transaction.permission.count({
      where: { key: { in: keys } },
    });
    if (catalogMatches !== keys.length) {
      return { kind: "invalid-permissions" as const };
    }

    const previousPermissionKeys = role.permissions
      .map(({ permissionKey }) => permissionKey)
      .sort();

    await transaction.rolePermission.deleteMany({ where: { roleId } });
    if (keys.length > 0) {
      await transaction.rolePermission.createMany({
        data: keys.map((permissionKey) => ({ roleId, permissionKey })),
      });
    }

    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: session.user.id,
        action: "role.permissions.updated",
        resourceType: "role",
        resourceId: roleId,
        reason: "Shop owner updated shop-scoped role permissions.",
        requestId,
        metadata: {
          previousPermissionKeys,
          permissionKeys: [...keys].sort(),
        },
      },
    });

    return {
      kind: "updated" as const,
      role: {
        id: role.id,
        name: role.name,
        isSystem: role.isSystem,
        permissionKeys: keys,
      },
    };
  });

  if (result.kind === "forbidden") {
    return errorResponse(
      403,
      "FORBIDDEN",
      "Only this shop's active owner can manage its roles.",
      requestId,
    );
  }

  if (result.kind === "permission-denied") {
    return errorResponse(
      403,
      "FORBIDDEN",
      "A subordinate role must have strictly less authority than the owner.",
      requestId,
    );
  }

  if (result.kind === "invalid-permissions") {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "One or more selected permissions are unavailable.",
      requestId,
    );
  }

  if (result.kind === "not-found") {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The requested role is unavailable.",
      requestId,
    );
  }

  return Response.json(
    { role: result.role, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
