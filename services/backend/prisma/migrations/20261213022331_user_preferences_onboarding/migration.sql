-- AlterTable
ALTER TABLE "user_preferences" ADD COLUMN     "date_format" VARCHAR(3) NOT NULL DEFAULT 'DMY',
ADD COLUMN     "onboarding_completed_at" TIMESTAMPTZ,
ADD COLUMN     "use_cases" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "user_preferences" ALTER COLUMN "use_cases" SET NOT NULL;
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_date_format_valid" CHECK ("date_format" IN ('DMY', 'MDY', 'YMD'));
