ALTER TABLE "TotpFactor"
  ADD COLUMN "failedAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lockedUntil" TIMESTAMP(3),
  ADD COLUMN "lastUsedStep" BIGINT;

CREATE TABLE "UserSecurityEvent" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "action" TEXT NOT NULL,
  "resourceId" TEXT,
  "requestId" TEXT NOT NULL,
  "metadata" JSONB NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UserSecurityEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "UserSecurityEvent_userId_occurredAt_idx"
  ON "UserSecurityEvent"("userId", "occurredAt");
CREATE INDEX "UserSecurityEvent_action_occurredAt_idx"
  ON "UserSecurityEvent"("action", "occurredAt");

ALTER TABLE "UserSecurityEvent"
  ADD CONSTRAINT "UserSecurityEvent_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
