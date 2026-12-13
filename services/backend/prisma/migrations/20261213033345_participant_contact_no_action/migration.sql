-- DropForeignKey
ALTER TABLE "commitment_participants" DROP CONSTRAINT "commitment_participants_contact_id_fkey";

-- AddForeignKey
ALTER TABLE "commitment_participants" ADD CONSTRAINT "commitment_participants_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
