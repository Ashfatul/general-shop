import argon2 from "argon2";
import { randomInt, randomUUID } from "node:crypto";
import {
  Prisma,
  UserStatus,
} from "@/generated/prisma/client";
import { hasSameOrigin } from "@/server/auth/csrf";
import { normalizeBangladeshMobile } from "@/server/auth/bangladesh-phone";
import { normalizeEmailAddress } from "@/server/auth/email";
import {
  EMAIL_CODE_MAX_ISSUES_PER_HOUR,
  EMAIL_CODE_RESEND_COOLDOWN_MS,
  EMAIL_CODE_TTL_MS,
  isLocalEmailDeliveryEnabled,
} from "@/server/auth/email-verification-policy";
import {
  hashPassword,
  isValidPassword,
} from "@/server/auth/password";
import { getPrismaClient } from "@/server/db/client";

export const dynamic = "force-dynamic";

type SignupInput = {
  name: string | null;
  email: string;
  phone: string | null;
  password: string;
  locale: "bn" | "en";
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
    {
      status,
      headers: { "Cache-Control": "no-store" },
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
    if (!["name", "email", "phone", "password", "locale"].includes(field)) {
      fieldErrors.push({ field, message: "This field is not supported." });
    }
  }

  const rawName = typeof body.name === "string" ? body.name.trim() : "";
  if (rawName.length > 100 || (body.name !== undefined && typeof body.name !== "string")) {
    fieldErrors.push({ field: "name", message: "Name must be at most 100 characters." });
  }
  const name = rawName || null;

  const email = normalizeEmailAddress(body.email);
  if (!email) {
    fieldErrors.push({
      field: "email",
      message: "Enter a valid email address.",
    });
  }

  const rawPhone =
    body.phone === undefined || body.phone === null || body.phone === ""
      ? null
      : body.phone;
  const phone = rawPhone === null ? null : normalizeBangladeshMobile(rawPhone);
  if (rawPhone !== null && !phone) {
    fieldErrors.push({
      field: "phone",
      message: "Enter a valid Bangladesh mobile number or leave it blank.",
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
    !email ||
    (rawPhone !== null && !phone) ||
    !isValidPassword(body.password) ||
    (locale !== "bn" && locale !== "en")
  ) {
    return { fieldErrors };
  }

  return {
    input: {
      name,
      email,
      phone,
      password: body.password,
      locale,
    },
  };
}

async function retryAfterForEmail(
  transaction: Prisma.TransactionClient,
  userId: string,
  now: Date,
) {
  const challenges = await transaction.emailVerificationChallenge.findMany({
    where: {
      userId,
      createdAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) },
    },
    orderBy: { createdAt: "asc" },
    take: EMAIL_CODE_MAX_ISSUES_PER_HOUR,
    select: { createdAt: true },
  });

  if (challenges.length >= EMAIL_CODE_MAX_ISSUES_PER_HOUR) {
    return (
      challenges[0].createdAt.getTime() + 60 * 60 * 1000 - now.getTime() > 0
    );
  }

  const latestChallenge = challenges.at(-1);
  return Boolean(
    latestChallenge &&
      now.getTime() - latestChallenge.createdAt.getTime() <
        EMAIL_CODE_RESEND_COOLDOWN_MS,
  );
}

function genericSignupResponse(requestId: string, developmentCode?: string) {
  return Response.json(
    {
      message:
        "If this email can be verified, follow the email-verification instructions.",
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

  if (!isLocalEmailDeliveryEnabled()) {
    return errorResponse(
      503,
      "INTEGRATION_UNAVAILABLE",
      "Email verification is unavailable until an approved email provider is configured.",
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

  const { name, email, phone, password, locale } = parsed.input;
  const database = getPrismaClient();
  const currentUser = await database.user.findUnique({
    where: { email },
    select: { id: true, status: true, emailVerifiedAt: true },
  });

  if (
    currentUser &&
    (currentUser.status !== UserStatus.PENDING_EMAIL_VERIFICATION ||
      currentUser.emailVerifiedAt)
  ) {
    return genericSignupResponse(requestId);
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
        where: { email },
        select: {
          id: true,
          status: true,
          emailVerifiedAt: true,
          credential: { select: { userId: true } },
        },
      });

      if (user) {
        await transaction.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE
        `;
        user = await transaction.user.findUnique({
          where: { email },
          select: {
            id: true,
            status: true,
            emailVerifiedAt: true,
            credential: { select: { userId: true } },
          },
        });
      }

      if (
        user &&
        (user.status !== UserStatus.PENDING_EMAIL_VERIFICATION ||
          user.emailVerifiedAt)
      ) {
        return { kind: "not-eligible" as const };
      }

      if (user) {
        await transaction.emailVerificationChallenge.deleteMany({
          where: {
            userId: user.id,
            createdAt: { lt: new Date(now.getTime() - 60 * 60 * 1000) },
          },
        });

        if (await retryAfterForEmail(transaction, user.id, now)) {
          return { kind: "rate-limited" as const };
        }

        if (!user.credential) {
          await transaction.credential.create({
            data: { userId: user.id, passwordHash },
          });
        }
        if (name) {
          await transaction.user.update({
            where: { id: user.id },
            data: { name },
          });
        }

        await transaction.emailVerificationChallenge.updateMany({
          where: { userId: user.id, consumedAt: null },
          data: { consumedAt: now },
        });
      } else {
        user = await transaction.user.create({
          data: {
            name,
            email,
            phone,
            locale,
            status: UserStatus.PENDING_EMAIL_VERIFICATION,
            credential: {
              create: { passwordHash },
            },
          },
          select: {
            id: true,
            status: true,
            emailVerifiedAt: true,
            credential: { select: { userId: true } },
          },
        });
      }

      await transaction.emailVerificationChallenge.create({
        data: {
          userId: user.id,
          codeHash,
          expiresAt: new Date(now.getTime() + EMAIL_CODE_TTL_MS),
        },
      });

      return { kind: "created" as const };
    });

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
