-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "delivered_at" TIMESTAMPTZ(3);
CREATE INDEX "notifications_undelivered" ON "notifications" ("created_at") WHERE "delivered_at" IS NULL;
