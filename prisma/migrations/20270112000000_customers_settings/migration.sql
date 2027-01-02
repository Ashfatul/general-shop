ALTER TABLE "User" ADD COLUMN "name" TEXT;
ALTER TABLE "Shop"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "defaultTaxRateBps" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "paymentSettings" JSONB;

CREATE TABLE "Customer" (
  "id" UUID NOT NULL,
  "shopId" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT,
  "email" TEXT,
  "address" TEXT,
  "notes" TEXT,
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Customer_shopId_archivedAt_name_idx" ON "Customer"("shopId", "archivedAt", "name");
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_shopId_fkey" FOREIGN KEY ("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SystemSetting" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "systemName" TEXT NOT NULL DEFAULT 'General Shop',
  "description" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'BDT',
  "defaultTaxRateBps" INTEGER NOT NULL DEFAULT 0,
  "timezone" TEXT NOT NULL DEFAULT 'Asia/Dhaka',
  "defaultLocale" TEXT NOT NULL DEFAULT 'en',
  "supportEmail" TEXT,
  "supportPhone" TEXT,
  "paymentSettings" JSONB,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("id")
);
