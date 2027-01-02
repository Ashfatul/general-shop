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
  params: Promise<{ shopId: string }>;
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

export async function GET(_request: Request, { params }: RouteContext) {
  const requestId = randomUUID();
  const { shopId } = await params;
  if (!UUID_PATTERN.test(shopId)) {
    return errorResponse(404, "NOT_FOUND", "The requested shop is unavailable.", requestId);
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
    if (!authority) return null;

    const [roles, permissions, members] = await Promise.all([
      transaction.role.findMany({
        where: { shopId },
        orderBy: [{ name: "asc" }],
        select: {
          id: true,
          name: true,
          isSystem: true,
          permissions: { select: { permissionKey: true } },
          _count: { select: { memberships: true } },
        },
      }),
      transaction.permission.findMany({
        orderBy: { key: "asc" },
        select: { key: true, description: true },
      }),
      transaction.membership.findMany({
        where: { shopId, status: MembershipStatus.ACTIVE },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          user: { select: { name: true, email: true, phone: true } },
          role: { select: { id: true, name: true } },
        },
      }),
    ]);

    return {
      ownerRoleId: authority.ownerRoleId,
      roles: roles.map(({ permissions: rolePermissions, ...role }) => ({
        ...role,
        isOwner: role.id === authority.ownerRoleId,
        permissionKeys: rolePermissions.map(({ permissionKey }) => permissionKey),
      })),
      permissions,
      members: members.map(({ id, user, role }) => ({
        id,
        name: user.name ?? user.email?.split("@")[0] ?? "Member",
        email: user.email ?? "",
        phone: user.phone ?? "",
        roleId: role.id,
        roleName: role.name,
      })),
    };
  });

  if (!result) {
    return errorResponse(403, "FORBIDDEN", "Only this shop's active owner can manage its roles.", requestId);
  }
  return Response.json({ ...result, requestId }, { headers: { "Cache-Control": "no-store" } });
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
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const permissionKeys = Array.isArray(body.permissionKeys) ? body.permissionKeys : null;
  const fieldErrors: { field: string; message: string }[] = [];

  for (const field of Object.keys(body)) {
    if (field !== "name" && field !== "permissionKeys") {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }
  if (name.length < 2 || name.length > 40 || name.toLowerCase() === "owner") {
    fieldErrors.push({ field: "name", message: "Choose a 2–40 character role name other than Owner." });
  }
  if (
    !permissionKeys ||
    permissionKeys.length > 100 ||
    permissionKeys.some((key) => typeof key !== "string") ||
    new Set(permissionKeys).size !== permissionKeys.length
  ) {
    fieldErrors.push({ field: "permissionKeys", message: "Choose a valid, non-duplicated permission list." });
  }
  if (fieldErrors.length > 0 || !permissionKeys) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Check the role name and selected permissions.",
      requestId,
      fieldErrors,
    );
  }
  const keys = permissionKeys as string[];

  try {
    const result = await getPrismaClient().$transaction(async (transaction) => {
      const authority = await getShopOwnerAuthority(transaction, shopId, session.user.id);
      if (!authority) return { kind: "forbidden" as const };

      const catalogMatches = await transaction.permission.count({ where: { key: { in: keys } } });
      if (catalogMatches !== keys.length) return { kind: "invalid-permissions" as const };

      const duplicateName = await transaction.role.findFirst({
        where: { shopId, name: { equals: name, mode: "insensitive" } },
        select: { id: true },
      });
      if (duplicateName) return { kind: "duplicate-name" as const };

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
          actorId: session.user.id,
          action: "role.created",
          resourceType: "role",
          resourceId: role.id,
          reason: "Shop owner created a shop-scoped role.",
          requestId,
          metadata: { permissionKeys: keys },
        },
      });
      return { kind: "created" as const, role: { ...role, isOwner: false, permissionKeys: keys } };
    });

    if (result.kind === "forbidden") {
      return errorResponse(403, "FORBIDDEN", "Only this shop's active owner can manage its roles.", requestId);
    }
    if (result.kind === "invalid-permissions") {
      return errorResponse(400, "VALIDATION_ERROR", "One or more selected permissions are unavailable.", requestId);
    }
    if (result.kind === "duplicate-name") {
      return errorResponse(409, "CONFLICT", "A role with that name already exists in this shop.", requestId);
    }
    return Response.json(
      { role: result.role, requestId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return errorResponse(409, "CONFLICT", "A role with that name already exists in this shop.", requestId);
    }
    throw error;
  }
}
