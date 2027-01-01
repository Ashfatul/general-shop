DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "User"
    WHERE "email" IS NOT NULL
    GROUP BY LOWER(BTRIM("email"))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Resolve duplicate email addresses ignoring case before applying email-primary account migration.';
  END IF;
END $$;

UPDATE "User"
SET "email" = LOWER(BTRIM("email"))
WHERE "email" IS NOT NULL;

ALTER TABLE "User"
  ALTER COLUMN "phone" DROP NOT NULL,
  ALTER COLUMN "status" SET DEFAULT 'PENDING_EMAIL_VERIFICATION';

ALTER TABLE "User"
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

UPDATE "User"
SET "status" = 'PENDING_EMAIL_VERIFICATION'
WHERE "status" <> 'DISABLED';

CREATE UNIQUE INDEX "User_email_lower_idx"
  ON "User" (LOWER("email"))
  WHERE "email" IS NOT NULL;

CREATE TABLE "EmailVerificationChallenge" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "codeHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "consumedAt" TIMESTAMP(3),

  CONSTRAINT "EmailVerificationChallenge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EmailVerificationChallenge_userId_expiresAt_consumedAt_idx"
  ON "EmailVerificationChallenge"("userId", "expiresAt", "consumedAt");

CREATE INDEX "EmailVerificationChallenge_userId_createdAt_idx"
  ON "EmailVerificationChallenge"("userId", "createdAt");

ALTER TABLE "EmailVerificationChallenge"
  ADD CONSTRAINT "EmailVerificationChallenge_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
