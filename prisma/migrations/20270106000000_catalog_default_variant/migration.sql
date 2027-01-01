CREATE UNIQUE INDEX "ProductVariant_one_default_per_product_key"
ON "ProductVariant"("shopId", "productId")
WHERE "isDefault" = true;
