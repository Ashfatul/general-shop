-- Published storefront content is snapshotted so draft edits do not change the live page.
ALTER TABLE "StorefrontProfile"
ADD COLUMN "publishedVersion" INTEGER,
ADD COLUMN "publishedSnapshot" JSONB;
