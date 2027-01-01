DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Role"
    GROUP BY "shopId", LOWER(BTRIM("name"))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Resolve duplicate role names ignoring case within each shop before applying role-name uniqueness migration.';
  END IF;
END $$;

CREATE UNIQUE INDEX "Role_shopId_name_lower_key"
  ON "Role"("shopId", LOWER(BTRIM("name")));
