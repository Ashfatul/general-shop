ALTER TYPE "TenderStatus" ADD VALUE 'REJECTED';

ALTER TABLE "Tender"
  ADD COLUMN "verifiedAt" TIMESTAMP(3),
  ADD COLUMN "verifiedById" UUID,
  ADD COLUMN "resolutionReason" TEXT;

ALTER TABLE "Tender"
  ADD CONSTRAINT "Tender_verifiedById_fkey"
  FOREIGN KEY ("verifiedById") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "Tender_verifiedById_verifiedAt_idx" ON "Tender"("verifiedById", "verifiedAt");
