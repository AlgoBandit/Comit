-- CreateEnum
CREATE TYPE "ExportStatus" AS ENUM ('queued', 'building', 'ready', 'failed', 'expired');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "deletion_scheduled_at" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "data_exports" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "ExportStatus" NOT NULL DEFAULT 'queued',
    "object_key" TEXT,
    "size_bytes" BIGINT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ,
    "expires_at" TIMESTAMPTZ,

    CONSTRAINT "data_exports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "data_exports_object_key_key" ON "data_exports"("object_key");

-- CreateIndex
CREATE INDEX "data_exports_user_id_created_at_idx" ON "data_exports"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "data_exports_status_expires_at_idx" ON "data_exports"("status", "expires_at");

-- AddForeignKey
ALTER TABLE "data_exports" ADD CONSTRAINT "data_exports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A deletion date exists exactly while the account is waiting to be deleted.
ALTER TABLE "users" ADD CONSTRAINT "users_deletion_scheduled_check"
  CHECK (("status" = 'pending_deletion') = ("deletion_scheduled_at" IS NOT NULL));

-- A ready export always has its file and an expiry.
ALTER TABLE "data_exports" ADD CONSTRAINT "data_exports_ready_check"
  CHECK ("status" <> 'ready' OR ("object_key" IS NOT NULL AND "expires_at" IS NOT NULL));
