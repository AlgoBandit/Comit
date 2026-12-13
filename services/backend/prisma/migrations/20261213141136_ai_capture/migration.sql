-- CreateEnum
CREATE TYPE "CaptureStatus" AS ENUM ('queued', 'running', 'succeeded', 'failed');

-- CreateEnum
CREATE TYPE "CaptureSource" AS ENUM ('ai_text', 'ai_image', 'share');

-- CreateTable
CREATE TABLE "capture_jobs" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "status" "CaptureStatus" NOT NULL DEFAULT 'queued',
    "source" "CaptureSource" NOT NULL,
    "input_text" TEXT,
    "suggestions" JSONB NOT NULL DEFAULT '[]',
    "rejected" INTEGER NOT NULL DEFAULT 0,
    "error_code" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "capture_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_usage" (
    "user_id" UUID NOT NULL,
    "period" CHAR(7) NOT NULL,
    "ops" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ai_usage_pkey" PRIMARY KEY ("user_id","period")
);

-- CreateIndex
CREATE INDEX "capture_jobs_owner_user_id_created_at_idx" ON "capture_jobs"("owner_user_id", "created_at");

-- AddForeignKey
ALTER TABLE "capture_jobs" ADD CONSTRAINT "capture_jobs_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written rules (Phase 4)
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_period_format" CHECK ("period" ~ '^\d{4}-(0[1-9]|1[0-2])$');
ALTER TABLE "ai_usage" ADD CONSTRAINT "ai_usage_ops_non_negative" CHECK ("ops" >= 0);
ALTER TABLE "capture_jobs" ADD CONSTRAINT "capture_jobs_rejected_non_negative" CHECK ("rejected" >= 0);
-- Finished jobs keep no input text (privacy) and record when they finished.
ALTER TABLE "capture_jobs" ADD CONSTRAINT "capture_jobs_finished_shape" CHECK (
  ("status" IN ('succeeded', 'failed')) = ("finished_at" IS NOT NULL)
  AND ("status" NOT IN ('succeeded', 'failed') OR "input_text" IS NULL)
);
