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

const TABLE_NAMES = [
  "User",
  "Credential",
  "Session",
  "PhoneVerificationChallenge",
  "EmailVerificationChallenge",
  "TotpFactor",
  "RecoveryCode",
  "UserSecurityEvent",
  "PasswordResetChallenge",
  "Shop",
  "Membership",
  "Role",
  "Permission",
  "RolePermission",
  "Location",
  "Category",
  "Product",
  "ProductVariant",
  "StockBalance",
  "StockMovement",
  "Sale",
  "SaleLine",
  "Tender",
  "PlatformRoleGrant",
  "PlanVersion",
  "Subscription",
  "Invoice",
  "SubscriptionPayment",
  "StorefrontProfile",
  "StoreDomain",
  "Customer",
  "SystemSetting",
  "StoreStatusHistory",
  "AuditEvent",
  "PlatformAuditEvent",
  "SupportAccessGrant",
] as const;

const DELEGATE_BY_TABLE: Record<(typeof TABLE_NAMES)[number], string> = {
  User: "user",
  Credential: "credential",
  Session: "session",
  PhoneVerificationChallenge: "phoneVerificationChallenge",
  EmailVerificationChallenge: "emailVerificationChallenge",
  TotpFactor: "totpFactor",
  RecoveryCode: "recoveryCode",
  UserSecurityEvent: "userSecurityEvent",
  PasswordResetChallenge: "passwordResetChallenge",
  Shop: "shop",
  Membership: "membership",
  Role: "role",
  Permission: "permission",
  RolePermission: "rolePermission",
  Location: "location",
  Category: "category",
  Product: "product",
  ProductVariant: "productVariant",
  StockBalance: "stockBalance",
  StockMovement: "stockMovement",
  Sale: "sale",
  SaleLine: "saleLine",
  Tender: "tender",
  PlatformRoleGrant: "platformRoleGrant",
  PlanVersion: "planVersion",
  Subscription: "subscription",
  Invoice: "invoice",
  SubscriptionPayment: "subscriptionPayment",
  StorefrontProfile: "storefrontProfile",
  StoreDomain: "storeDomain",
  Customer: "customer",
  SystemSetting: "systemSetting",
  StoreStatusHistory: "storeStatusHistory",
  AuditEvent: "auditEvent",
  PlatformAuditEvent: "platformAuditEvent",
  SupportAccessGrant: "supportAccessGrant",
};

const IMPORT_ORDER: (typeof TABLE_NAMES)[number][] = [
  "Permission",
  "SystemSetting",
  "User",
  "Credential",
  "Session",
  "PhoneVerificationChallenge",
  "EmailVerificationChallenge",
  "TotpFactor",
  "RecoveryCode",
  "UserSecurityEvent",
  "PasswordResetChallenge",
  "PlatformRoleGrant",
  "PlatformAuditEvent",
  "Shop",
  "Role",
  "RolePermission",
  "Membership",
  "Location",
  "Category",
  "Product",
  "ProductVariant",
  "StockBalance",
  "StockMovement",
  "Sale",
  "SaleLine",
  "Tender",
  "PlanVersion",
  "Subscription",
  "Invoice",
  "SubscriptionPayment",
  "StorefrontProfile",
  "StoreDomain",
  "Customer",
  "StoreStatusHistory",
  "AuditEvent",
  "SupportAccessGrant",
];

type Delegate = {
  findMany: (args?: Record<string, unknown>) => Promise<Record<string, unknown>[]>;
  createMany: (args: { data: Record<string, unknown>[] }) => Promise<{ count: number }>;
};

function delegate(database: unknown, table: (typeof TABLE_NAMES)[number]) {
  const key = DELEGATE_BY_TABLE[table];
  const value = (database as Record<string, Delegate | undefined>)[key];
  if (!value) throw new Error(`Database delegate "${key}" is unavailable.`);
  return value;
}

function errorResponse(status: number, code: string, message: string, requestId: string) {
  return Response.json(
    { error: { code, message, fieldErrors: [], requestId } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function authorize(requestId: string) {
  try {
    return { actor: await requireSuperAdmin() } as const;
  } catch (error) {
    if (error instanceof PlatformAuthenticationRequiredError) {
      return { response: errorResponse(401, "UNAUTHENTICATED", "Sign in to manage the database.", requestId) } as const;
    }
    if (error instanceof PlatformMfaRequiredError) {
      return { response: errorResponse(403, "MFA_REQUIRED", "Verify two-factor authentication first.", requestId) } as const;
    }
    if (error instanceof PlatformAccessDeniedError) {
      return { response: errorResponse(403, "FORBIDDEN", "Only a platform super admin can manage the database.", requestId) } as const;
    }
    throw error;
  }
}

async function truncateAll() {
  const list = TABLE_NAMES.map((name) => `"${name}"`).join(", ");
  await getPrismaClient().$executeRawUnsafe(
    `TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`,
  );
}

function reviveRow(row: Record<string, unknown>) {
  const result: Record<string, unknown> = {};
  for (const [key, rawValue] of Object.entries(row)) {
    let value = rawValue;
    if (typeof value === "string") {
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
        value = new Date(value);
      } else if (
        (key.endsWith("Minor") || key === "priceMinorSnapshot" || key === "lastUsedStep") &&
        /^-?\d+$/.test(value)
      ) {
        value = BigInt(value);
      } else if (
        ["onHand", "reserved", "quantity", "lowStockThreshold"].includes(key) &&
        /^-?\d+(?:\.\d+)?$/.test(value)
      ) {
        value = new Prisma.Decimal(value);
      }
    }
    result[key] = value;
  }
  return result;
}

export async function GET() {
  const requestId = randomUUID();
  const authorization = await authorize(requestId);
  if ("response" in authorization) return authorization.response;

  const database = getPrismaClient();
  const data: Record<string, unknown[]> = {};
  for (const table of TABLE_NAMES) {
    data[table] = await delegate(database, table).findMany();
  }
  const body = JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      data,
    },
    (_key, value) => (typeof value === "bigint" ? value.toString() : value),
  );
  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="general-shop-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const authorization = await authorize(requestId);
  if ("response" in authorization) return authorization.response;

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(400, "VALIDATION_ERROR", "Backup file must be valid JSON.", requestId);
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload) ||
    typeof (payload as Record<string, unknown>).data !== "object" ||
    (payload as Record<string, unknown>).data === null
  ) {
    return errorResponse(400, "VALIDATION_ERROR", "This is not a valid database backup file.", requestId);
  }
  const data = (payload as { data: Record<string, unknown> }).data;
  if (!Array.isArray(data.User) && !Array.isArray(data.Shop)) {
    return errorResponse(400, "VALIDATION_ERROR", "The backup file is missing database tables.", requestId);
  }

  const database = getPrismaClient();
  const counts: Record<string, number> = {};
  await database.$transaction(async (transaction) => {
    const list = TABLE_NAMES.map((name) => `"${name}"`).join(", ");
    await transaction.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
    for (const table of IMPORT_ORDER) {
      const rows = data[table];
      if (!Array.isArray(rows) || rows.length === 0) continue;
      const key = DELEGATE_BY_TABLE[table];
      const target = (transaction as unknown as Record<string, Delegate>)[key];
      if (!target) continue;
      const revived = rows.map((row) => reviveRow(row as Record<string, unknown>));
      const result = await target.createMany({ data: revived });
      counts[table] = result.count;
    }
  }, { timeout: 60_000 });

  return Response.json(
    { imported: true, counts, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function DELETE(request: Request) {
  const requestId = randomUUID();
  if (!hasSameOrigin(request)) {
    return errorResponse(403, "FORBIDDEN", "This request must come from the same origin.", requestId);
  }
  const authorization = await authorize(requestId);
  if ("response" in authorization) return authorization.response;
  await truncateAll();
  return Response.json(
    { cleared: true, setupRequired: true, requestId },
    { headers: { "Cache-Control": "no-store" } },
  );
}
