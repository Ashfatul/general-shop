CREATE TYPE "ProductTrackingMode" AS ENUM ('SIMPLE', 'LOT_EXPIRY');

CREATE TABLE "Category" (
  "id" UUID NOT NULL,
  "shopId" UUID NOT NULL,
  "parentId" UUID,
  "name" TEXT NOT NULL,
  "nameBn" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Product" (
  "id" UUID NOT NULL,
  "shopId" UUID NOT NULL,
  "categoryId" UUID,
  "name" TEXT NOT NULL,
  "nameBn" TEXT,
  "description" TEXT,
  "trackingMode" "ProductTrackingMode" NOT NULL DEFAULT 'SIMPLE',
  "taxRateBps" INTEGER NOT NULL DEFAULT 0,
  "taxInclusive" BOOLEAN NOT NULL DEFAULT false,
  "imageRef" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Product_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Product_taxRateBps_check" CHECK ("taxRateBps" BETWEEN 0 AND 10000)
);

CREATE TABLE "ProductVariant" (
  "id" UUID NOT NULL,
  "shopId" UUID NOT NULL,
  "productId" UUID NOT NULL,
  "label" TEXT NOT NULL DEFAULT 'Default',
  "sku" TEXT,
  "barcode" TEXT,
  "unit" TEXT NOT NULL DEFAULT 'piece',
  "costMinor" BIGINT NOT NULL DEFAULT 0,
  "sellingPriceMinor" BIGINT NOT NULL,
  "compareAtPriceMinor" BIGINT,
  "lowStockThreshold" DECIMAL(12,3),
  "isDefault" BOOLEAN NOT NULL DEFAULT true,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductVariant_costMinor_check" CHECK ("costMinor" >= 0),
  CONSTRAINT "ProductVariant_sellingPriceMinor_check" CHECK ("sellingPriceMinor" >= 0),
  CONSTRAINT "ProductVariant_compareAtPriceMinor_check" CHECK ("compareAtPriceMinor" IS NULL OR "compareAtPriceMinor" > "sellingPriceMinor"),
  CONSTRAINT "ProductVariant_lowStockThreshold_check" CHECK ("lowStockThreshold" IS NULL OR "lowStockThreshold" >= 0)
);

CREATE UNIQUE INDEX "Category_id_shopId_key" ON "Category"("id", "shopId");
CREATE UNIQUE INDEX "Product_id_shopId_key" ON "Product"("id", "shopId");
CREATE UNIQUE INDEX "ProductVariant_id_shopId_key" ON "ProductVariant"("id", "shopId");
CREATE UNIQUE INDEX "ProductVariant_shopId_sku_key" ON "ProductVariant"("shopId", "sku");
CREATE UNIQUE INDEX "ProductVariant_shopId_barcode_key" ON "ProductVariant"("shopId", "barcode");
CREATE UNIQUE INDEX "ProductVariant_shopId_productId_label_key" ON "ProductVariant"("shopId", "productId", "label");

CREATE INDEX "Category_shopId_archivedAt_sortOrder_idx" ON "Category"("shopId", "archivedAt", "sortOrder");
CREATE INDEX "Product_shopId_archivedAt_createdAt_idx" ON "Product"("shopId", "archivedAt", "createdAt");
CREATE INDEX "Product_shopId_categoryId_idx" ON "Product"("shopId", "categoryId");
CREATE INDEX "ProductVariant_shopId_productId_isActive_idx" ON "ProductVariant"("shopId", "productId", "isActive");

ALTER TABLE "Category"
  ADD CONSTRAINT "Category_shopId_fkey"
  FOREIGN KEY ("shopId") REFERENCES "Shop"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Category"
  ADD CONSTRAINT "Category_parentId_shopId_fkey"
  FOREIGN KEY ("parentId", "shopId") REFERENCES "Category"("id", "shopId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Product"
  ADD CONSTRAINT "Product_shopId_fkey"
  FOREIGN KEY ("shopId") REFERENCES "Shop"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Product"
  ADD CONSTRAINT "Product_categoryId_shopId_fkey"
  FOREIGN KEY ("categoryId", "shopId") REFERENCES "Category"("id", "shopId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProductVariant"
  ADD CONSTRAINT "ProductVariant_shopId_fkey"
  FOREIGN KEY ("shopId") REFERENCES "Shop"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductVariant"
  ADD CONSTRAINT "ProductVariant_productId_shopId_fkey"
  FOREIGN KEY ("productId", "shopId") REFERENCES "Product"("id", "shopId")
  ON DELETE CASCADE ON UPDATE CASCADE;
