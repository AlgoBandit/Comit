-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('low', 'normal', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "AgreementState" AS ENUM ('draft', 'awaiting_confirmation', 'confirmed', 'disputed', 'cancelled');

-- CreateEnum
CREATE TYPE "FulfillmentState" AS ENUM ('not_started', 'in_progress', 'waiting_on_dependency', 'completed');

-- CreateEnum
CREATE TYPE "DeadlineKind" AS ENUM ('none', 'date', 'datetime');

-- CreateEnum
CREATE TYPE "ParticipantRole" AS ENUM ('responsible', 'beneficiary');

-- CreateEnum
CREATE TYPE "CommitmentSource" AS ENUM ('manual', 'ai_text', 'ai_image', 'share', 'invite');

-- CreateTable
CREATE TABLE "contacts" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254),
    "phone" VARCHAR(16),
    "notes" VARCHAR(2000),
    "relationship" VARCHAR(20),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitment_categories" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID,
    "key" VARCHAR(40) NOT NULL,
    "name" VARCHAR(60) NOT NULL,

    CONSTRAINT "commitment_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitments" (
    "id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(10000),
    "category_id" UUID NOT NULL,
    "priority" "Priority" NOT NULL DEFAULT 'normal',
    "agreement_state" "AgreementState" NOT NULL,
    "fulfillment_state" "FulfillmentState" NOT NULL DEFAULT 'not_started',
    "deadline_kind" "DeadlineKind" NOT NULL DEFAULT 'none',
    "deadline_date" DATE,
    "deadline_at" TIMESTAMPTZ,
    "deadline_tz" VARCHAR(64),
    "due_at" TIMESTAMPTZ,
    "amount_minor" BIGINT,
    "currency" CHAR(3),
    "conditions" VARCHAR(2000),
    "source" "CommitmentSource" NOT NULL DEFAULT 'manual',
    "version" INTEGER NOT NULL DEFAULT 1,
    "archived_at" TIMESTAMPTZ,
    "completed_at" TIMESTAMPTZ,
    "cancelled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "commitments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitment_participants" (
    "id" UUID NOT NULL,
    "commitment_id" UUID NOT NULL,
    "role" "ParticipantRole" NOT NULL,
    "is_self" BOOLEAN NOT NULL DEFAULT false,
    "contact_id" UUID,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "commitment_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitment_events" (
    "id" UUID NOT NULL,
    "commitment_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "type" VARCHAR(40) NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "note" VARCHAR(500),
    "occurred_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commitment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitment_dependencies" (
    "commitment_id" UUID NOT NULL,
    "depends_on_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commitment_dependencies_pkey" PRIMARY KEY ("commitment_id","depends_on_id")
);

-- CreateTable
CREATE TABLE "commitment_comments" (
    "id" UUID NOT NULL,
    "commitment_id" UUID NOT NULL,
    "author_user_id" UUID,
    "body" VARCHAR(5000) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commitment_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contacts_owner_user_id_display_name_idx" ON "contacts"("owner_user_id", "display_name");

-- CreateIndex
CREATE UNIQUE INDEX "commitment_categories_owner_user_id_key_key" ON "commitment_categories"("owner_user_id", "key");

-- CreateIndex
CREATE INDEX "commitments_owner_user_id_agreement_state_fulfillment_state_idx" ON "commitments"("owner_user_id", "agreement_state", "fulfillment_state");

-- CreateIndex
CREATE INDEX "commitments_owner_user_id_due_at_idx" ON "commitments"("owner_user_id", "due_at");

-- CreateIndex
CREATE INDEX "commitments_owner_user_id_updated_at_idx" ON "commitments"("owner_user_id", "updated_at");

-- CreateIndex
CREATE INDEX "commitment_participants_commitment_id_idx" ON "commitment_participants"("commitment_id");

-- CreateIndex
CREATE INDEX "commitment_participants_contact_id_idx" ON "commitment_participants"("contact_id");

-- CreateIndex
CREATE INDEX "commitment_events_commitment_id_occurred_at_idx" ON "commitment_events"("commitment_id", "occurred_at");

-- CreateIndex
CREATE INDEX "commitment_dependencies_depends_on_id_idx" ON "commitment_dependencies"("depends_on_id");

-- CreateIndex
CREATE INDEX "commitment_comments_commitment_id_created_at_idx" ON "commitment_comments"("commitment_id", "created_at");

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_categories" ADD CONSTRAINT "commitment_categories_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "commitment_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_participants" ADD CONSTRAINT "commitment_participants_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_participants" ADD CONSTRAINT "commitment_participants_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_events" ADD CONSTRAINT "commitment_events_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_dependencies" ADD CONSTRAINT "commitment_dependencies_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_dependencies" ADD CONSTRAINT "commitment_dependencies_depends_on_id_fkey" FOREIGN KEY ("depends_on_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitment_comments" ADD CONSTRAINT "commitment_comments_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------- Hand-written: rules Prisma cannot express ----------

-- System categories have no owner; NULLs are distinct in the unique index above, so add one for them.
CREATE UNIQUE INDEX "commitment_categories_system_key" ON "commitment_categories" ("key") WHERE "owner_user_id" IS NULL;

INSERT INTO "commitment_categories" ("id", "key", "name") VALUES
  (gen_random_uuid(), 'personal', 'Personal'),
  (gen_random_uuid(), 'family', 'Family'),
  (gen_random_uuid(), 'relationship', 'Relationship'),
  (gen_random_uuid(), 'financial', 'Financial'),
  (gen_random_uuid(), 'work', 'Work'),
  (gen_random_uuid(), 'business', 'Business'),
  (gen_random_uuid(), 'customer', 'Customer'),
  (gen_random_uuid(), 'delivery', 'Delivery'),
  (gen_random_uuid(), 'service', 'Service'),
  (gen_random_uuid(), 'purchase', 'Purchase'),
  (gen_random_uuid(), 'other', 'Other');

ALTER TABLE "contacts"
  ADD CONSTRAINT "contacts_display_name_not_blank" CHECK (length(btrim("display_name")) > 0),
  ADD CONSTRAINT "contacts_phone_e164" CHECK ("phone" IS NULL OR "phone" ~ '^\+[1-9][0-9]{6,14}$'),
  ADD CONSTRAINT "contacts_relationship_valid" CHECK ("relationship" IS NULL OR "relationship" IN
    ('family', 'partner', 'friend', 'colleague', 'customer', 'supplier', 'other'));

ALTER TABLE "commitments"
  ADD CONSTRAINT "commitments_title_not_blank" CHECK (length(btrim("title")) > 0),
  ADD CONSTRAINT "commitments_deadline_shape" CHECK (
    ("deadline_kind" = 'none' AND "deadline_date" IS NULL AND "deadline_at" IS NULL AND "deadline_tz" IS NULL AND "due_at" IS NULL)
    OR ("deadline_kind" = 'date' AND "deadline_date" IS NOT NULL AND "deadline_at" IS NULL AND "deadline_tz" IS NOT NULL AND "due_at" IS NOT NULL)
    OR ("deadline_kind" = 'datetime' AND "deadline_date" IS NULL AND "deadline_at" IS NOT NULL AND "deadline_tz" IS NOT NULL AND "due_at" = "deadline_at")),
  ADD CONSTRAINT "commitments_amount_pair" CHECK (("amount_minor" IS NULL) = ("currency" IS NULL)),
  ADD CONSTRAINT "commitments_amount_non_negative" CHECK ("amount_minor" IS NULL OR "amount_minor" >= 0),
  ADD CONSTRAINT "commitments_currency_format" CHECK ("currency" IS NULL OR "currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "commitments_version_positive" CHECK ("version" >= 1),
  ADD CONSTRAINT "commitments_completed_at_matches" CHECK (("fulfillment_state" = 'completed') = ("completed_at" IS NOT NULL)),
  ADD CONSTRAINT "commitments_cancelled_at_matches" CHECK (("agreement_state" = 'cancelled') = ("cancelled_at" IS NOT NULL)),
  -- Only finished commitments can be archived.
  ADD CONSTRAINT "commitments_archive_only_finished" CHECK ("archived_at" IS NULL OR "fulfillment_state" = 'completed' OR "agreement_state" = 'cancelled');

ALTER TABLE "commitment_participants"
  ADD CONSTRAINT "commitment_participants_one_party" CHECK ("is_self" = ("contact_id" IS NULL));
-- The owner appears at most once per commitment, and each contact at most once.
CREATE UNIQUE INDEX "commitment_participants_self_once" ON "commitment_participants" ("commitment_id") WHERE "is_self";
CREATE UNIQUE INDEX "commitment_participants_contact_once" ON "commitment_participants" ("commitment_id", "contact_id") WHERE "contact_id" IS NOT NULL;

ALTER TABLE "commitment_dependencies"
  ADD CONSTRAINT "commitment_dependencies_not_self" CHECK ("commitment_id" <> "depends_on_id");

ALTER TABLE "commitment_comments"
  ADD CONSTRAINT "commitment_comments_body_not_blank" CHECK (length(btrim("body")) > 0);

-- History is append-only. Rows go away only with their commitment (cascade runs at trigger depth > 1).
CREATE FUNCTION "commitment_events_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'commitment_events is append-only' USING ERRCODE = 'restrict_violation';
END;
$$;
CREATE TRIGGER "commitment_events_append_only"
  BEFORE UPDATE OR DELETE ON "commitment_events"
  FOR EACH ROW EXECUTE FUNCTION "commitment_events_append_only"();
