CREATE TYPE "SaleStatus" AS ENUM ('COMPLETED', 'VOIDED');
CREATE TYPE "TenderMethod" AS ENUM ('CASH', 'MFS_MANUAL', 'BANK_TRANSFER_MANUAL', 'CARD_EXTERNAL', 'OTHER');
CREATE TYPE "TenderStatus" AS ENUM ('CONFIRMED', 'PENDING_VERIFICATION');

ALTER TYPE "StockMovementType" ADD VALUE 'SALE';
ALTER TABLE "Shop" ADD COLUMN "nextReceiptNumber" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_type_quantity_check";
ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_type_quantity_check" CHECK (
    ("type" = 'RECEIPT' AND "quantity" > 0)
    OR ("type" = 'ADJUSTMENT' AND "quantity" <> 0)
    OR ("type" = 'SALE' AND "quantity" < 0)
  );

CREATE TABLE "Sale" (
  "id" UUID NOT NULL,
  "shopId" UUID NOT NULL,
  "locationId" UUID NOT NULL,
  "cashierId" UUID NOT NULL,
  "receiptNumber" TEXT NOT NULL,
  "status" "SaleStatus" NOT NULL DEFAULT 'COMPLETED',
  "currency" TEXT NOT NULL,
  "subtotalMinor" BIGINT NOT NULL,
  "discountMinor" BIGINT NOT NULL DEFAULT 0,
  "taxMinor" BIGINT NOT NULL,
  "totalMinor" BIGINT NOT NULL,
  "businessDate" VARCHAR(10) NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "requestFingerprint" CHAR(64) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Sale_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Sale_amounts_check" CHECK (
    "subtotalMinor" >= 0 AND "discountMinor" >= 0 AND "taxMinor" >= 0
    AND "totalMinor" = "subtotalMinor" - "discountMinor" + "taxMinor"
  )
);

CREATE TABLE "SaleLine" (
  "id" UUID NOT NULL,
  "saleId" UUID NOT NULL,
  "productName" TEXT NOT NULL,
  "variantLabel" TEXT NOT NULL,
  "sku" TEXT,
  "unit" TEXT NOT NULL,
  "quantity" DECIMAL(12,3) NOT NULL,
  "unitPriceMinor" BIGINT NOT NULL,
  "costMinor" BIGINT NOT NULL,
  "taxRateBps" INTEGER NOT NULL,
  "taxMinor" BIGINT NOT NULL,
  "lineTotalMinor" BIGINT NOT NULL,
  CONSTRAINT "SaleLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SaleLine_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "SaleLine_amounts_check" CHECK (
    "unitPriceMinor" >= 0 AND "costMinor" >= 0 AND "taxMinor" >= 0 AND "lineTotalMinor" >= 0
  ),
  CONSTRAINT "SaleLine_taxRateBps_check" CHECK ("taxRateBps" BETWEEN 0 AND 10000)
);

CREATE TABLE "Tender" (
  "id" UUID NOT NULL,
  "saleId" UUID NOT NULL,
  "method" "TenderMethod" NOT NULL,
  "status" "TenderStatus" NOT NULL,
  "amountMinor" BIGINT NOT NULL,
  "reference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Tender_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Tender_amountMinor_check" CHECK ("amountMinor" > 0)
);

CREATE UNIQUE INDEX "Sale_shopId_receiptNumber_key" ON "Sale"("shopId", "receiptNumber");
CREATE UNIQUE INDEX "Sale_shopId_idempotencyKey_key" ON "Sale"("shopId", "idempotencyKey");
CREATE INDEX "Sale_shopId_businessDate_createdAt_idx" ON "Sale"("shopId", "businessDate", "createdAt");
CREATE INDEX "Sale_shopId_locationId_createdAt_idx" ON "Sale"("shopId", "locationId", "createdAt");
CREATE INDEX "SaleLine_saleId_idx" ON "SaleLine"("saleId");
CREATE INDEX "Tender_saleId_status_idx" ON "Tender"("saleId", "status");

ALTER TABLE "Sale"
  ADD CONSTRAINT "Sale_shopId_fkey"
  FOREIGN KEY ("shopId") REFERENCES "Shop"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Sale"
  ADD CONSTRAINT "Sale_locationId_shopId_fkey"
  FOREIGN KEY ("locationId", "shopId") REFERENCES "Location"("id", "shopId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Sale"
  ADD CONSTRAINT "Sale_cashierId_fkey"
  FOREIGN KEY ("cashierId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SaleLine"
  ADD CONSTRAINT "SaleLine_saleId_fkey"
  FOREIGN KEY ("saleId") REFERENCES "Sale"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Tender"
  ADD CONSTRAINT "Tender_saleId_fkey"
  FOREIGN KEY ("saleId") REFERENCES "Sale"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
