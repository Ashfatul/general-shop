import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import {
  PlatformAccessDeniedError,
  PlatformAuthenticationRequiredError,
  PlatformMfaRequiredError,
  requireSuperAdmin,
} from "@/server/platform/platform-access";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

const PERMISSION_KEY_PATTERN =
  /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*){1,5}$/;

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

async function authorize(requestId: string) {
  try {
    return { actor: await requireSuperAdmin() } as const;
  } catch (error) {
    if (error instanceof PlatformAuthenticationRequiredError) {
      return {
        response: errorResponse(
          401,
          "UNAUTHENTICATED",
          "Sign in to manage global permissions.",
          requestId,
        ),
      } as const;
    }

    if (error instanceof PlatformMfaRequiredError) {
      return {
        response: errorResponse(
          403,
          "MFA_REQUIRED",
          "Verify two-factor authentication before managing global permissions.",
          requestId,
        ),
      } as const;
    }

    if (error instanceof PlatformAccessDeniedError) {
      return {
        response: errorResponse(
          403,
          "FORBIDDEN",
          "Only a platform super admin can manage global permissions.",
          requestId,
        ),
      } as const;
    }

    throw error;
  }
}

async function parsePermissionInput(
  request: Request,
  operation: "create" | "update",
  requestId: string,
) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return {
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Request body must be valid JSON.",
        requestId,
      ),
    } as const;
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return {
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Request body must be a JSON object.",
        requestId,
      ),
    } as const;
  }

  const body = payload as Record<string, unknown>;
  const fields = ["key", "description"];
  const fieldErrors: { field: string; message: string }[] = [];

  for (const field of Object.keys(body)) {
    if (!fields.includes(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  const key = typeof body.key === "string" ? body.key.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";

  if (operation === "create" && !PERMISSION_KEY_PATTERN.test(key)) {
    fieldErrors.push({
      field: "key",
      message: "Use a lowercase dotted permission key such as catalog.write.",
    });
  }

  if (key.length > 100 || (operation === "update" && !key)) {
    fieldErrors.push({
      field: "key",
      message: "Enter a valid permission key.",
    });
  }

  if (!description || description.length > 200) {
    fieldErrors.push({
      field: "description",
      message: "Description must be between 1 and 200 characters.",
    });
  }

  if (fieldErrors.length > 0) {
    return {
      response: errorResponse(
        400,
        "VALIDATION_ERROR",
        "Check the global permission details.",
        requestId,
        fieldErrors,
      ),
    } as const;
  }

  return {
    input: { key, description },
    requestId,
  } as const;
}

export async function GET() {
  const requestId = randomUUID();
  const authorization = await authorize(requestId);
  if ("response" in authorization) {
    return authorization.response;
  }

  const permissions = await getPrismaClient().permission.findMany({
    orderBy: { key: "asc" },
    select: { key: true, description: true },
  });

  return Response.json(
    { permissions, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(
      403,
      "FORBIDDEN",
      "This request must come from the same origin.",
      requestId,
    );
  }

  const authorization = await authorize(requestId);
  if ("response" in authorization) {
    return authorization.response;
  }

  const parsed = await parsePermissionInput(request, "create", requestId);
  if ("response" in parsed) {
    return parsed.response;
  }
  const { key, description } = parsed.input;

  try {
    const permission = await getPrismaClient().$transaction(async (transaction) => {
      const created = await transaction.permission.create({
        data: { key, description },
        select: { key: true, description: true },
      });
      const ownerRoles = await transaction.role.findMany({
        where: { name: "Owner", isSystem: true },
        select: { id: true },
      });

      if (ownerRoles.length > 0) {
        await transaction.rolePermission.createMany({
          data: ownerRoles.map(({ id }) => ({
            roleId: id,
            permissionKey: key,
          })),
          skipDuplicates: true,
        });
      }

      await transaction.platformAuditEvent.create({
        data: {
          actorId: authorization.actor.userId,
          action: "permission.created",
          resourceType: "permission",
          resourceId: key,
          reason: "Super admin created a global permission definition.",
          requestId: parsed.requestId,
          metadata: { description, ownerRoleCount: ownerRoles.length },
        },
      });

      return created;
    });

    return Response.json(
      { permission, requestId: parsed.requestId },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return errorResponse(
        409,
        "CONFLICT",
        "That global permission key already exists.",
        parsed.requestId,
      );
    }

    throw error;
  }
}

export async function PATCH(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(
      403,
      "FORBIDDEN",
      "This request must come from the same origin.",
      requestId,
    );
  }

  const authorization = await authorize(requestId);
  if ("response" in authorization) {
    return authorization.response;
  }

  const parsed = await parsePermissionInput(request, "update", requestId);
  if ("response" in parsed) {
    return parsed.response;
  }
  const { key, description } = parsed.input;

  const permission = await getPrismaClient().$transaction(async (transaction) => {
    const updated = await transaction.permission.updateMany({
      where: { key },
      data: { description },
    });
    if (updated.count !== 1) {
      return null;
    }

    await transaction.platformAuditEvent.create({
      data: {
        actorId: authorization.actor.userId,
        action: "permission.description.updated",
        resourceType: "permission",
        resourceId: key,
        reason: "Super admin updated a global permission definition.",
        requestId: parsed.requestId,
        metadata: { description },
      },
    });

    return transaction.permission.findUnique({
      where: { key },
      select: { key: true, description: true },
    });
  });

  if (!permission) {
    return errorResponse(
      404,
      "NOT_FOUND",
      "The global permission is unavailable.",
      parsed.requestId,
    );
  }

  return Response.json(
    { permission, requestId: parsed.requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
