import argon2 from "argon2";
import { randomInt, randomUUID } from "node:crypto";
import {
  Prisma,
  UserStatus,
} from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeBangladeshMobile } from "@/server/auth/bangladesh-phone";
import {
  hashPassword,
  isValidPassword,
} from "@/server/auth/password";
import {
  isLocalOtpDeliveryEnabled,
  PHONE_CODE_TTL_MS,
  PHONE_CODE_MAX_ISSUES_PER_HOUR,
  PHONE_CODE_RESEND_COOLDOWN_MS,
} from "@/server/auth/otp-policy";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type SignupInput = {
  phone: string;
  password: string;
  locale: "bn" | "en";
};

function errorResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
  fieldErrors: { field: string; message: string }[] = [],
  retryAfter?: number,
) {
  return Response.json(
    { error: { code, message, fieldErrors, requestId } },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}),
      },
    },
  );
}

function parseSignupInput(value: unknown):
  | { input: SignupInput }
  | { fieldErrors: { field: string; message: string }[] } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { fieldErrors: [{ field: "body", message: "Expected a JSON object." }] };
  }

  const body = value as Record<string, unknown>;
  const fieldErrors: { field: string; message: string }[] = [];

  for (const field of Object.keys(body)) {
    if (!["phone", "password", "locale"].includes(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  const phone = normalizeBangladeshMobile(body.phone);
  if (!phone) {
    fieldErrors.push({
      field: "phone",
      message: "Enter a valid Bangladesh mobile number.",
    });
  }

  if (!isValidPassword(body.password)) {
    fieldErrors.push({
      field: "password",
      message: `Password must be ${12}–${128} characters.`,
    });
  }

  const locale = body.locale === undefined ? "en" : body.locale;
  if (locale !== "bn" && locale !== "en") {
    fieldErrors.push({
      field: "locale",
      message: "Choose Bangla or English.",
    });
  }

  if (
    fieldErrors.length > 0 ||
    !phone ||
    !isValidPassword(body.password) ||
    (locale !== "bn" && locale !== "en")
  ) {
    return { fieldErrors };
  }

  return { input: { phone, password: body.password, locale } };
}

async function retryAfterForPhone(
  transaction: Prisma.TransactionClient,
  userId: string,
  now: Date,
) {
  const challenges = await transaction.phoneVerificationChallenge.findMany({
    where: {
      userId,
      createdAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) },
    },
    orderBy: { createdAt: "asc" },
    take: PHONE_CODE_MAX_ISSUES_PER_HOUR,
    select: { createdAt: true },
  });

  if (challenges.length >= PHONE_CODE_MAX_ISSUES_PER_HOUR) {
    return Math.max(
      1,
      Math.ceil(
        (challenges[0].createdAt.getTime() + 60 * 60 * 1000 - now.getTime()) /
          1000,
      ),
    );
  }

  const latestChallenge = challenges.at(-1);
  if (
    latestChallenge &&
    now.getTime() - latestChallenge.createdAt.getTime() <
      PHONE_CODE_RESEND_COOLDOWN_MS
  ) {
    return Math.max(
      1,
      Math.ceil(
        (latestChallenge.createdAt.getTime() +
          PHONE_CODE_RESEND_COOLDOWN_MS -
          now.getTime()) /
          1000,
      ),
    );
  }

  return null;
}

function genericSignupResponse(requestId: string, developmentCode?: string) {
  return Response.json(
    {
      message:
        "If this number can be verified, follow the phone-verification instructions.",
      ...(developmentCode ? { developmentCode } : {}),
      requestId,
    },
    { status: 202, headers: { "Cache-Control": "no-store" } },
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

  if (!isLocalOtpDeliveryEnabled()) {
    return errorResponse(
      503,
      "INTEGRATION_UNAVAILABLE",
      "Phone verification is unavailable until an approved delivery provider is configured.",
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

  const parsed = parseSignupInput(payload);
  if ("fieldErrors" in parsed) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Check the highlighted account details.",
      requestId,
      parsed.fieldErrors,
    );
  }

  const { phone, password, locale } = parsed.input;
  const database = getPrismaClient();
  const currentUser = await database.user.findUnique({
    where: { phone },
    select: {
      id: true,
      status: true,
      credential: { select: { userId: true } },
    },
  });

  if (currentUser && currentUser.status !== UserStatus.PENDING_PHONE_VERIFICATION) {
    return genericSignupResponse(requestId);
  }

  if (currentUser) {
    const retryAfter = await database.$transaction((transaction) =>
      retryAfterForPhone(transaction, currentUser.id, new Date()),
    );
    if (retryAfter !== null) {
      return errorResponse(
        429,
        "RATE_LIMITED",
        "Wait before requesting another verification code.",
        requestId,
        [],
        retryAfter,
      );
    }
  }

  const passwordHash = await hashPassword(password);
  const developmentCode = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const codeHash = await argon2.hash(developmentCode, {
    type: argon2.argon2id,
  });
  const now = new Date();

  try {
    const result = await database.$transaction(async (transaction) => {
      let user = await transaction.user.findUnique({
        where: { phone },
        select: {
          id: true,
          status: true,
          credential: { select: { userId: true } },
        },
      });

      if (user) {
        await transaction.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE
        `;
        user = await transaction.user.findUnique({
          where: { phone },
          select: {
            id: true,
            status: true,
            credential: { select: { userId: true } },
          },
        });
      }

      if (user && user.status !== UserStatus.PENDING_PHONE_VERIFICATION) {
        return { kind: "not-eligible" as const };
      }

      if (user) {
        await transaction.phoneVerificationChallenge.deleteMany({
          where: {
            userId: user.id,
            createdAt: { lt: new Date(now.getTime() - 60 * 60 * 1000) },
          },
        });

        const retryAfter = await retryAfterForPhone(transaction, user.id, now);
        if (retryAfter !== null) {
          return { kind: "rate-limited" as const, retryAfter };
        }

        if (!user.credential && passwordHash) {
          await transaction.credential.create({
            data: { userId: user.id, passwordHash },
          });
        }

        await transaction.phoneVerificationChallenge.updateMany({
          where: { userId: user.id, consumedAt: null },
          data: { consumedAt: now },
        });
      } else {
        user = await transaction.user.create({
          data: {
            phone,
            locale,
            status: UserStatus.PENDING_PHONE_VERIFICATION,
            credential: {
              create: { passwordHash },
            },
          },
          select: {
            id: true,
            status: true,
            credential: { select: { userId: true } },
          },
        });
      }

      await transaction.phoneVerificationChallenge.create({
        data: {
          userId: user.id,
          codeHash,
          expiresAt: new Date(now.getTime() + PHONE_CODE_TTL_MS),
        },
      });

      return { kind: "created" as const };
    });

    if (result.kind === "rate-limited") {
      return errorResponse(
        429,
        "RATE_LIMITED",
        "Wait before requesting another verification code.",
        requestId,
        [],
        result.retryAfter,
      );
    }

    return genericSignupResponse(
      requestId,
      result.kind === "created" ? developmentCode : undefined,
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return genericSignupResponse(requestId);
    }

    throw error;
  }
}
