CREATE TABLE "PhoneVerificationChallenge" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "codeHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "PhoneVerificationChallenge_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PhoneVerificationChallenge_userId_expiresAt_consumedAt_idx"
ON "PhoneVerificationChallenge"("userId", "expiresAt", "consumedAt");

CREATE INDEX "PhoneVerificationChallenge_userId_createdAt_idx"
ON "PhoneVerificationChallenge"("userId", "createdAt");

ALTER TABLE "PhoneVerificationChallenge"
ADD CONSTRAINT "PhoneVerificationChallenge_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
