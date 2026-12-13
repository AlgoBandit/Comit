-- An accepted invitation keeps its acceptance after the acceptor deletes their account
-- (accepted_by_user_id is SET NULL by the foreign key). The old rule made that delete fail.
ALTER TABLE "invitations" DROP CONSTRAINT "invitations_one_outcome";
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_one_outcome" CHECK (
  num_nonnulls("accepted_at", "rejected_at", "revoked_at") <= 1
  AND ("accepted_by_user_id" IS NULL OR "accepted_at" IS NOT NULL)
);
