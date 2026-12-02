-- AlterTable
ALTER TABLE "Building" ADD COLUMN IF NOT EXISTS "location" TEXT;
ALTER TABLE "Building" ADD COLUMN IF NOT EXISTS "ownerId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Building_ownerId_idx" ON "Building"("ownerId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Building_ownerId_fkey'
  ) THEN
    ALTER TABLE "Building" ADD CONSTRAINT "Building_ownerId_fkey"
      FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Backfill existing buildings ownership to existing primary administrator (non-destructive)
UPDATE "Building"
SET "ownerId" = (
  SELECT "id" FROM "User"
  WHERE "role" = 'ADMIN'
  ORDER BY CASE WHEN "email" = 'admin@apartai.com' THEN 0 ELSE 1 END, "createdAt" ASC
  LIMIT 1
)
WHERE "ownerId" IS NULL;

-- Backfill location on existing buildings when empty
UPDATE "Building"
SET "location" = CONCAT_WS(', ', NULLIF("city", ''), NULLIF("state", ''))
WHERE "location" IS NULL;
