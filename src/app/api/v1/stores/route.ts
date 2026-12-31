import { randomUUID } from "node:crypto";
import {
  MembershipStatus,
  Prisma,
  ShopReviewStatus,
  ShopServiceStatus,
  StoreStatusMachine,
} from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { getCurrentSession } from "@/server/auth/session";
import { getPrismaClient } from "@/server/db/client";
import { createDefaultShopRoles } from "@/server/tenancy/default-shop-roles";

export const dynamic = "force-dynamic";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type StoreInput = {
  name: string;
  slug: string;
  defaultLocale: "bn" | "en";
};

function isAllowedLocale(value: unknown): value is StoreInput["defaultLocale"] {
  return value === "bn" || value === "en";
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
  const allowedFields = new Set(["name", "slug", "defaultLocale"]);
  const fieldErrors: { field: string; message: string }[] = [];

  for (const field of Object.keys(body)) {
    if (!allowedFields.has(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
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

  if (
    slug.length < 3 ||
    slug.length > 40 ||
    !SLUG_PATTERN.test(slug) ||
    slug !== slug.toLowerCase()
  ) {
    fieldErrors.push({
      field: "slug",
      message:
        "Store link must be 3–40 lowercase letters or numbers, separated by single hyphens.",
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
      defaultLocale: validDefaultLocale,
    },
  };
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

  if (!session.user.hasTotp || !session.mfaVerifiedAt) {
    return errorResponse(
      403,
      "MFA_REQUIRED",
      "Enable and verify two-factor authentication before creating a store.",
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

  const { name, slug, defaultLocale } = parsed.input;

  try {
    const store = await getPrismaClient().$transaction(async (transaction) => {
      const shop = await transaction.shop.create({
        data: {
          createdById: session.user.id,
          name,
          slug,
          defaultLocale,
          reviewStatus: ShopReviewStatus.DRAFT,
          serviceStatus: ShopServiceStatus.SETUP_ONLY,
        },
        select: { id: true, name: true, slug: true, defaultLocale: true },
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
          metadata: { slug, defaultLocale },
        },
      });

      return shop;
    });

    return Response.json(
      {
        store: {
          ...store,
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
