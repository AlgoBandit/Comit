-- CreateTable
CREATE TABLE "subscriptions" (
    "user_id" UUID NOT NULL,
    "plan" VARCHAR(20) NOT NULL,
    "product_id" VARCHAR(200) NOT NULL,
    "store" VARCHAR(40) NOT NULL,
    "expires_at" TIMESTAMPTZ,
    "grace_period_expires_at" TIMESTAMPTZ,
    "will_renew" BOOLEAN NOT NULL,
    "billing_issue" BOOLEAN NOT NULL,
    "is_sandbox" BOOLEAN NOT NULL,
    "management_url" VARCHAR(500),
    "synced_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "billing_events" (
    "id" VARCHAR(100) NOT NULL,
    "type" VARCHAR(60) NOT NULL,
    "app_user_id" VARCHAR(200) NOT NULL,
    "user_id" UUID,
    "known" BOOLEAN NOT NULL,
    "received_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ,

    CONSTRAINT "billing_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "billing_events_user_id_idx" ON "billing_events"("user_id");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only sellable plans are ever stored; Free is the absence of an active row.
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_check" CHECK (plan IN ('plus', 'premium', 'family', 'business'));
