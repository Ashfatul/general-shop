import { randomUUID } from "node:crypto";
import {
  MembershipStatus,
  Prisma,
  ShopReviewStatus,
  ShopServiceStatus,
  StoreStatusMachine,
} from "@/generated/prisma/client";
import { normalizeBangladeshMobile } from "@/server/auth/bangladesh-phone";
import { isAvailableStoreSlugFormat } from "@/server/storefront/slug";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession, sessionRequiresMfa } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import { createDefaultShopRoles } from "@/server/tenancy/default-shop-roles";

export const dynamic = "force-dynamic";

type StoreInput = {
  name: string;
  slug: string;
  businessType: string;
  contactPhone: string | null;
  address: string;
  timezone: string;
  defaultLocale: "bn" | "en";
};

function isAllowedLocale(value: unknown): value is StoreInput["defaultLocale"] {
  return value === "bn" || value === "en";
}

function isValidTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch (error) {
    if (error instanceof RangeError) {
      return false;
    }
    throw error;
  }
}

function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
  fieldErrors: { field: string; message: string }[] = [],
) {
  return Response.json(
    {
      error: { code, message, fieldErrors, requestId },
    },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function parseStoreInput(value: unknown):
  | { input: StoreInput }
  | { fieldErrors: { field: string; message: string }[] } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { fieldErrors: [{ field: "body", message: "Expected a JSON object." }] };
  }

  const body = value as Record<string, unknown>;
  const allowedFields = new Set([
    "name",
    "slug",
    "businessType",
    "contactPhone",
    "address",
    "timezone",
    "defaultLocale",
  ]);
  const fieldErrors: { field: string; message: string }[] = [];

  for (const field of Object.keys(body)) {
    if (!allowedFields.has(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const businessType =
    typeof body.businessType === "string" ? body.businessType.trim() : "";
  const rawContactPhone =
    typeof body.contactPhone === "string" ? body.contactPhone.trim() : "";
  const contactPhone = rawContactPhone
    ? normalizeBangladeshMobile(rawContactPhone)
    : null;
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const timezone = typeof body.timezone === "string" ? body.timezone.trim() : "";
  const defaultLocale =
    body.defaultLocale === undefined ? "bn" : body.defaultLocale;
  const validDefaultLocale = isAllowedLocale(defaultLocale)
    ? defaultLocale
    : undefined;

  if (name.length < 2 || name.length > 100) {
    fieldErrors.push({
      field: "name",
      message: "Store name must be between 2 and 100 characters.",
    });
  }

  if (businessType.length < 2 || businessType.length > 80) {
    fieldErrors.push({
      field: "businessType",
      message: "Business type must be between 2 and 80 characters.",
    });
  }

  if (body.contactPhone !== undefined && typeof body.contactPhone !== "string") {
    fieldErrors.push({
      field: "contactPhone",
      message: "Enter a valid Bangladesh mobile number.",
    });
  } else if (rawContactPhone && !contactPhone) {
    fieldErrors.push({
      field: "contactPhone",
      message: "Enter a valid Bangladesh mobile number.",
    });
  }

  if (address.length < 5 || address.length > 300) {
    fieldErrors.push({
      field: "address",
      message: "Address must be between 5 and 300 characters.",
    });
  }

  if (timezone.length > 64 || !isValidTimezone(timezone)) {
    fieldErrors.push({
      field: "timezone",
      message: "Enter a valid time zone, such as Asia/Dhaka.",
    });
  }

  if (
    !isAvailableStoreSlugFormat(slug) ||
    slug !== slug.toLowerCase()
  ) {
    fieldErrors.push({
      field: "slug",
      message:
        "Choose a unique, non-reserved subdomain using 3–40 lowercase letters or numbers and single hyphens.",
    });
  }

  if (validDefaultLocale === undefined) {
    fieldErrors.push({
      field: "defaultLocale",
      message: "Choose Bangla or English.",
    });
  }

  if (fieldErrors.length > 0 || validDefaultLocale === undefined) {
    return { fieldErrors };
  }

  return {
    input: {
      name,
      slug,
      businessType,
      contactPhone,
      address,
      timezone,
      defaultLocale: validDefaultLocale,
    },
  };
}

export async function GET() {
  const requestId = randomUUID();
  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(
      401,
      "UNAUTHENTICATED",
      "Sign in to view your stores.",
      requestId,
    );
  }
  if (sessionRequiresMfa(session)) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Verify two-factor authentication to view your stores.",
      requestId,
    );
  }

  const stores = await getPrismaClient().shop.findMany({
    where: {
      memberships: {
        some: {
          userId: session.user.id,
          status: MembershipStatus.ACTIVE,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
      contactPhone: true,
      timezone: true,
      defaultLocale: true,
      reviewStatus: true,
      serviceStatus: true,
      locations: {
        where: { isDefault: true },
        take: 1,
        select: { address: true },
      },
    },
  });

  return Response.json(
    {
      user: {
        email: session.user.email,
        hasTotp: session.user.hasTotp,
        platformRoles: session.user.platformRoles,
      },
      session: {
        mfaVerifiedAt: session.mfaVerifiedAt?.toISOString() ?? null,
      },
      stores: stores.map(({ locations, ...store }) => ({
        ...store,
        address: locations[0]?.address ?? "",
      })),
      requestId,
    },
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

  const session = await getCurrentSession();
  if (!session) {
    return errorResponse(
      401,
      "UNAUTHENTICATED",
      "Sign in with a verified account to create a store.",
      requestId,
    );
  }
  if (sessionRequiresMfa(session)) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Verify two-factor authentication before creating a store.",
      requestId,
    );
  }

  if (!session.user.platformRoles.includes("SUPER_ADMIN")) {
    return errorResponse(
      403,
      "FORBIDDEN",
      "Only a platform super admin can create a store. Ask a super admin to set up your store.",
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

  const parsed = parseStoreInput(payload);
  if ("fieldErrors" in parsed) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Check the highlighted store details.",
      requestId,
      parsed.fieldErrors,
    );
  }

  const {
    name,
    slug,
    businessType,
    contactPhone,
    address,
    timezone,
    defaultLocale,
  } = parsed.input;

  try {
    const store = await getPrismaClient().$transaction(async (transaction) => {
      const shop = await transaction.shop.create({
        data: {
          createdById: session.user.id,
          name,
          slug,
          businessType,
          contactPhone,
          timezone,
          defaultLocale,
          reviewStatus: ShopReviewStatus.DRAFT,
          serviceStatus: ShopServiceStatus.SETUP_ONLY,
        },
        select: {
          id: true,
          name: true,
          slug: true,
          businessType: true,
          contactPhone: true,
          timezone: true,
          defaultLocale: true,
        },
      });

      const ownerRoleId = await createDefaultShopRoles(transaction, shop.id);

      await transaction.membership.create({
        data: {
          shopId: shop.id,
          userId: session.user.id,
          roleId: ownerRoleId,
          status: MembershipStatus.ACTIVE,
          acceptedAt: new Date(),
        },
      });

      await transaction.location.create({
        data: {
          shopId: shop.id,
          name: "Main location",
          address,
          isDefault: true,
        },
      });

      await transaction.storefrontProfile.create({
        data: {
          shopId: shop.id,
          displayName: shop.name,
          contact: {},
          hours: {},
          policies: {},
          socialLinks: {},
          catalogVisible: false,
        },
      });

      await transaction.storeStatusHistory.createMany({
        data: [
          {
            shopId: shop.id,
            actorId: session.user.id,
            machine: StoreStatusMachine.REVIEW,
            toState: ShopReviewStatus.DRAFT,
            reason: "Owner created a private draft store.",
            requestId,
          },
          {
            shopId: shop.id,
            actorId: session.user.id,
            machine: StoreStatusMachine.SERVICE,
            toState: ShopServiceStatus.SETUP_ONLY,
            reason: "Store setup is not yet complete.",
            requestId,
          },
        ],
      });

      await transaction.auditEvent.create({
        data: {
          shopId: shop.id,
          actorId: session.user.id,
          action: "store.created",
          resourceType: "shop",
          resourceId: shop.id,
          reason: "Owner created a private draft store.",
          requestId,
          metadata: { slug, businessType, timezone, defaultLocale },
        },
      });

      return shop;
    });

    return Response.json(
      {
        store: {
          ...store,
          address,
          reviewStatus: ShopReviewStatus.DRAFT,
          serviceStatus: ShopServiceStatus.SETUP_ONLY,
        },
        requestId,
      },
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
        "That store link is already in use.",
        requestId,
        [{ field: "slug", message: "Choose another store link." }],
      );
    }

    throw error;
  }
}
