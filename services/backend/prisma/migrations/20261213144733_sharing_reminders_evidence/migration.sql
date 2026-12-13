-- CreateEnum
CREATE TYPE "AccessLevel" AS ENUM ('view', 'comment', 'edit');

-- CreateEnum
CREATE TYPE "ReminderKind" AS ENUM ('heads_up', 'overdue');

-- CreateEnum
CREATE TYPE "DevicePlatform" AS ENUM ('ios', 'android');

-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('awaiting_upload', 'scanning', 'clean', 'rejected');

-- AlterTable
ALTER TABLE "user_preferences" ADD COLUMN     "notify_changes" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_email" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "notify_push" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_reminders" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "commitment_members" (
    "commitment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "access" "AccessLevel" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commitment_members_pkey" PRIMARY KEY ("commitment_id","user_id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "commitment_id" UUID NOT NULL,
    "inviter_user_id" UUID NOT NULL,
    "contact_id" UUID,
    "email" VARCHAR(254),
    "token_hash" CHAR(64) NOT NULL,
    "access" "AccessLevel" NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_by_user_id" UUID,
    "accepted_at" TIMESTAMPTZ(3),
    "rejected_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reminders" (
    "id" UUID NOT NULL,
    "commitment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "ReminderKind" NOT NULL,
    "fire_at" TIMESTAMPTZ(3) NOT NULL,
    "sent_at" TIMESTAMPTZ(3),

    CONSTRAINT "reminders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "platform" "DevicePlatform" NOT NULL,
    "push_token" TEXT NOT NULL,
    "app_version" VARCHAR(40),
    "disabled_at" TIMESTAMPTZ(3),
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "commitment_id" UUID,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitment_evidence" (
    "id" UUID NOT NULL,
    "commitment_id" UUID NOT NULL,
    "uploaded_by" UUID NOT NULL,
    "object_key" TEXT NOT NULL,
    "file_name" VARCHAR(200) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "status" "EvidenceStatus" NOT NULL DEFAULT 'awaiting_upload',
    "reject_reason" VARCHAR(100),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commitment_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "commitment_members_user_id_idx" ON "commitment_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_token_hash_key" ON "invitations"("token_hash");

-- CreateIndex
CREATE INDEX "invitations_commitment_id_idx" ON "invitations"("commitment_id");

-- CreateIndex
CREATE INDEX "reminders_fire_at_idx" ON "reminders"("fire_at");

-- CreateIndex
CREATE UNIQUE INDEX "reminders_commitment_id_user_id_kind_key" ON "reminders"("commitment_id", "user_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "notification_devices_push_token_key" ON "notification_devices"("push_token");

-- CreateIndex
CREATE INDEX "notification_devices_user_id_idx" ON "notification_devices"("user_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "commitment_evidence_object_key_key" ON "commitment_evidence"("object_key");

-- CreateIndex
CREATE INDEX "commitment_evidence_commitment_id_idx" ON "commitment_evidence"("commitment_id");

-- AddForeignKey
ALTER TABLE "commitment_members" ADD CONSTRAINT "commitment_members_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_members" ADD CONSTRAINT "commitment_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_inviter_user_id_fkey" FOREIGN KEY ("inviter_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_accepted_by_user_id_fkey" FOREIGN KEY ("accepted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_devices" ADD CONSTRAINT "notification_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_evidence" ADD CONSTRAINT "commitment_evidence_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_evidence" ADD CONSTRAINT "commitment_evidence_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written rules (Phase 5)
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_token_hash_hex" CHECK ("token_hash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_email_lowercase" CHECK ("email" IS NULL OR "email" = lower("email"));
-- At most one outcome, and accepted means someone accepted it.
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_one_outcome" CHECK (
  num_nonnulls("accepted_at", "rejected_at", "revoked_at") <= 1
  AND ("accepted_at" IS NULL) = ("accepted_by_user_id" IS NULL)
);
ALTER TABLE "commitment_evidence" ADD CONSTRAINT "commitment_evidence_size" CHECK ("size_bytes" > 0 AND "size_bytes" <= 10485760);
ALTER TABLE "commitment_evidence" ADD CONSTRAINT "commitment_evidence_reason" CHECK (("status" = 'rejected') = ("reject_reason" IS NOT NULL));
-- The worker claims unsent reminders by time.
CREATE INDEX "reminders_due" ON "reminders" ("fire_at") WHERE "sent_at" IS NULL;
