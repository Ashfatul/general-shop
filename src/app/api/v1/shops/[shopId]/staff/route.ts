import { randomUUID } from "node:crypto";
import { MembershipStatus, UserStatus } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeBangladeshMobile } from "@/server/auth/bangladesh-phone";
import { normalizeEmailAddress } from "@/server/auth/email";
import { hashPassword, isValidPassword } from "@/server/auth/password";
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
  const authorization = await authorizeShop(shopId, "staff.manage", requestId);
  if (authorization.response) return authorization.response;

  const database = getPrismaClient();
  const [memberships, roles] = await Promise.all([
    database.membership.findMany({
      where: { shopId, status: { not: MembershipStatus.REMOVED } },
      orderBy: [{ acceptedAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        status: true,
        createdAt: true,
        user: {
          select: { id: true, name: true, email: true, phone: true, status: true },
        },
        role: { select: { id: true, name: true } },
      },
    }),
    database.role.findMany({
      where: { shopId },
      orderBy: [{ name: "asc" }],
      select: { id: true, name: true, isSystem: true },
    }),
  ]);

  return Response.json(
    {
      staff: memberships.map((membership) => ({
        id: membership.id,
        userId: membership.user.id,
        name: membership.user.name ?? membership.user.email?.split("@")[0] ?? "Staff",
        email: membership.user.email ?? "",
        phone: membership.user.phone ?? "",
        userStatus: membership.user.status,
        status: membership.status,
        roleId: membership.role.id,
        roleName: membership.role.name,
        isOwner: membership.role.name === "Owner",
        createdAt: membership.createdAt.toISOString(),
      })),
      roles: roles.map((role) => ({
        id: role.id,
        name: role.name,
        isSystem: role.isSystem,
        isOwner: role.name === "Owner",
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
  const authorization = await authorizeShop(shopId, "staff.manage", requestId);
  if (authorization.response) return authorization.response;

  const parsed = await parseJsonObject(request, requestId);
  if (parsed.response) return parsed.response;
  const body = parsed.body;
  const fieldErrors: { field: string; message: string }[] = [];
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = normalizeEmailAddress(body.email);
  const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
  const phone = rawPhone ? normalizeBangladeshMobile(rawPhone) : null;
  const password = typeof body.password === "string" ? body.password : "";
  const roleId = typeof body.roleId === "string" ? body.roleId : "";

  if (name.length < 2 || name.length > 100) {
    fieldErrors.push({ field: "name", message: "Enter a staff name between 2 and 100 characters." });
  }
  if (!email) {
    fieldErrors.push({ field: "email", message: "Enter a valid email address." });
  }
  if (rawPhone && !phone) {
    fieldErrors.push({ field: "phone", message: "Enter a valid Bangladesh mobile number or leave it blank." });
  }
  if (!isValidPassword(password)) {
    fieldErrors.push({ field: "password", message: "Password must be between 12 and 128 characters." });
  }
  if (!UUID_PATTERN.test(roleId)) {
    fieldErrors.push({ field: "roleId", message: "Choose a staff role." });
  }
  if (fieldErrors.length > 0 || !email) {
    return errorResponse(400, "VALIDATION_ERROR", "Check the staff details.", requestId, fieldErrors);
  }

  const database = getPrismaClient();
  const role = await database.role.findFirst({
    where: { id: roleId, shopId, name: { not: "Owner" } },
    select: { id: true, name: true },
  });
  if (!role) {
    return errorResponse(400, "VALIDATION_ERROR", "Choose a valid staff role.", requestId, [
      { field: "roleId", message: "Choose a role in this shop other than Owner." },
    ]);
  }
  const existingUser = await database.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    return errorResponse(409, "CONFLICT", "An account already exists for that email address.", requestId, [
      { field: "email", message: "Use a different email address." },
    ]);
  }
  if (phone) {
    const existingPhone = await database.user.findUnique({
      where: { phone },
      select: { id: true },
    });
    if (existingPhone) {
      return errorResponse(409, "CONFLICT", "That phone number is already in use.", requestId, [
        { field: "phone", message: "Use a different phone number." },
      ]);
    }
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();
  try {
    const created = await database.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          name,
          email,
          phone,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: now,
          phoneVerifiedAt: phone ? now : null,
          locale: "en",
          credential: { create: { passwordHash } },
        },
        select: { id: true, name: true, email: true, phone: true, status: true },
      });
      const membership = await transaction.membership.create({
        data: {
          shopId,
          userId: user.id,
          roleId: role.id,
          status: MembershipStatus.ACTIVE,
          acceptedAt: now,
        },
        select: { id: true, status: true, createdAt: true },
      });
      await transaction.auditEvent.create({
        data: {
          shopId,
          actorId: authorization.access.userId,
          action: "staff.created",
          resourceType: "membership",
          resourceId: membership.id,
          reason: "Shop admin created a staff account.",
          requestId,
          metadata: { userId: user.id, roleId: role.id, roleName: role.name },
        },
      });
      return { user, membership };
    });

    return Response.json(
      {
        staff: {
          id: created.membership.id,
          userId: created.user.id,
          name: created.user.name ?? created.user.email?.split("@")[0] ?? "Staff",
          email: created.user.email ?? "",
          phone: created.user.phone ?? "",
          userStatus: created.user.status,
          status: created.membership.status,
          roleId: role.id,
          roleName: role.name,
          isOwner: false,
          createdAt: created.membership.createdAt.toISOString(),
        },
        requestId,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002") {
      return errorResponse(409, "CONFLICT", "An account already exists for that email or phone.", requestId);
    }
    throw error;
  }
}
