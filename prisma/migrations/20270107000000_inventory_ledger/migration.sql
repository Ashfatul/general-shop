CREATE TYPE "StockMovementType" AS ENUM ('RECEIPT', 'ADJUSTMENT');

CREATE TABLE "StockBalance" (
  "shopId" UUID NOT NULL,
  "locationId" UUID NOT NULL,
  "variantId" UUID NOT NULL,
  "onHand" DECIMAL(14,3) NOT NULL DEFAULT 0,
  "reserved" DECIMAL(14,3) NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StockBalance_pkey" PRIMARY KEY ("shopId", "locationId", "variantId"),
  CONSTRAINT "StockBalance_onHand_check" CHECK ("onHand" >= 0),
  CONSTRAINT "StockBalance_reserved_check" CHECK ("reserved" >= 0 AND "reserved" <= "onHand")
);

CREATE TABLE "StockMovement" (
  "id" UUID NOT NULL,
  "shopId" UUID NOT NULL,
  "locationId" UUID NOT NULL,
  "variantId" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "type" "StockMovementType" NOT NULL,
  "quantity" DECIMAL(14,3) NOT NULL,
  "unitCostMinor" BIGINT,
  "reason" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "requestFingerprint" CHAR(64) NOT NULL,
  "requestId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StockMovement_quantity_check" CHECK ("quantity" <> 0),
  CONSTRAINT "StockMovement_type_quantity_check" CHECK (
    ("type" = 'RECEIPT' AND "quantity" > 0)
    OR "type" = 'ADJUSTMENT'
  ),
  CONSTRAINT "StockMovement_unitCostMinor_check" CHECK ("unitCostMinor" IS NULL OR "unitCostMinor" >= 0)
);

CREATE UNIQUE INDEX "Location_id_shopId_key" ON "Location"("id", "shopId");
CREATE INDEX "StockBalance_shopId_variantId_idx" ON "StockBalance"("shopId", "variantId");
CREATE UNIQUE INDEX "StockMovement_shopId_idempotencyKey_key" ON "StockMovement"("shopId", "idempotencyKey");
CREATE INDEX "StockMovement_shopId_locationId_createdAt_idx" ON "StockMovement"("shopId", "locationId", "createdAt");
CREATE INDEX "StockMovement_shopId_variantId_createdAt_idx" ON "StockMovement"("shopId", "variantId", "createdAt");

ALTER TABLE "StockBalance"
  ADD CONSTRAINT "StockBalance_shopId_fkey"
  FOREIGN KEY ("shopId") REFERENCES "Shop"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockBalance"
  ADD CONSTRAINT "StockBalance_locationId_shopId_fkey"
  FOREIGN KEY ("locationId", "shopId") REFERENCES "Location"("id", "shopId")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockBalance"
  ADD CONSTRAINT "StockBalance_variantId_shopId_fkey"
  FOREIGN KEY ("variantId", "shopId") REFERENCES "ProductVariant"("id", "shopId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_shopId_fkey"
  FOREIGN KEY ("shopId") REFERENCES "Shop"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_locationId_shopId_fkey"
  FOREIGN KEY ("locationId", "shopId") REFERENCES "Location"("id", "shopId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_variantId_shopId_fkey"
  FOREIGN KEY ("variantId", "shopId") REFERENCES "ProductVariant"("id", "shopId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
