import { randomUUID } from "node:crypto";
import { MembershipStatus, Prisma, UserStatus } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import { getShopOwnerAuthority } from "@/server/tenancy/shop-access";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RouteContext = {
  params: Promise<{ shopId: string }>;
};

function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
) {
  return Response.json(
    { error: { code, message, fieldErrors: [], requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(_request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;

  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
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

  const result = await getPrismaClient().$transaction(async (transaction) => {
    const authority = await getShopOwnerAuthority(
      transaction,
      shopId,
      session.user.id,
    );

    if (!authority) {
      return null;
    }

    const roles = await transaction.role.findMany({
      where: {
        shopId,
        id: { not: authority.ownerRoleId },
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        isSystem: true,
        permissions: { select: { permissionKey: true } },
      },
    });
    const permissions = await transaction.permission.findMany({
      where: { key: { in: authority.permissionKeys } },
      orderBy: { key: "asc" },
      select: { key: true, description: true },
    });
    const members = await transaction.membership.findMany({
      where: {
        shopId,
        status: MembershipStatus.ACTIVE,
        userId: { not: authority.userId },
        roleId: { not: authority.ownerRoleId },
        user: { status: UserStatus.ACTIVE },
      },
      orderBy: { acceptedAt: "asc" },
      select: {
        id: true,
        user: { select: { email: true } },
        role: { select: { id: true, name: true } },
      },
    });

    return {
      roles: roles.map(({ permissions: rolePermissions, ...role }) => ({
        ...role,
        permissionKeys: rolePermissions.map(({ permissionKey }) => permissionKey),
      })),
      permissions,
      members: members.map(({ id, user, role }) => ({
        id,
        email: user.email,
        roleId: role.id,
        roleName: role.name,
      })),
    };
  });

  if (!result) {
    return errorResponse(
      403,
      "FORBIDDEN",
      "Only this shop's active owner can manage its roles.",
      requestId,
    );
  }

  return Response.json(
    { ...result, requestId },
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
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const permissionKeys = body.permissionKeys;
  const fieldErrors: { field: string; message: string }[] = [];

  for (const field of Object.keys(body)) {
    if (field !== "name" && field !== "permissionKeys") {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  if (name.length < 2 || name.length > 40 || name.toLowerCase() === "owner") {
    fieldErrors.push({
      field: "name",
      message: "Choose a 2–40 character role name other than Owner.",
    });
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
          message: "Check the role name and selected permissions.",
          fieldErrors,
          requestId,
        },
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const keys = permissionKeys as string[];
  let created:
    | Awaited<ReturnType<typeof createRole>>
    | undefined;
  try {
    created = await createRole({
      shopId,
      userId: session.user.id,
      name,
      keys,
      requestId,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return errorResponse(
        409,
        "CONFLICT",
        "A role with that name already exists in this shop.",
        requestId,
      );
    }

    throw error;
  }

  if (!created) {
    throw new Error("Role creation returned no result.");
  }

  if (created.kind === "forbidden") {
    return errorResponse(
      403,
      "FORBIDDEN",
      "Only this shop's active owner can manage its roles.",
      requestId,
    );
  }

  if (created.kind === "permission-denied") {
    return errorResponse(
      403,
      "FORBIDDEN",
      "A subordinate role must have strictly less authority than the owner.",
      requestId,
    );
  }

  if (created.kind === "invalid-permissions") {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "One or more selected permissions are unavailable.",
      requestId,
    );
  }

  if (created.kind === "duplicate-name") {
    return errorResponse(
      409,
      "CONFLICT",
      "A role with that name already exists in this shop.",
      requestId,
    );
  }

  return Response.json(
    { role: { ...created.role, permissionKeys: keys }, requestId },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}

async function createRole({
  shopId,
  userId,
  name,
  keys,
  requestId,
}: {
  shopId: string;
  userId: string;
  name: string;
  keys: string[];
  requestId: string;
}) {
  return getPrismaClient().$transaction(async (transaction) => {
    const authority = await getShopOwnerAuthority(
      transaction,
      shopId,
      userId,
    );
    if (!authority) {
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

    const duplicateName = await transaction.role.findFirst({
      where: {
        shopId,
        name: { equals: name, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplicateName) {
      return { kind: "duplicate-name" as const };
    }

    const role = await transaction.role.create({
      data: {
        shopId,
        name,
        isSystem: false,
        permissions: {
          createMany: { data: keys.map((permissionKey) => ({ permissionKey })) },
        },
      },
      select: { id: true, name: true, isSystem: true },
    });

    await transaction.auditEvent.create({
      data: {
        shopId,
        actorId: userId,
        action: "role.created",
        resourceType: "role",
        resourceId: role.id,
        reason: "Shop owner created a shop-scoped role.",
        requestId,
        metadata: { permissionKeys: keys },
      },
    });

    return { kind: "created" as const, role };
  });
}
