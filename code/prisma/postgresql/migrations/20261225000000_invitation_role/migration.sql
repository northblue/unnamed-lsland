-- Existing single-use invitations continue to grant ordinary membership.
ALTER TABLE "Invitation" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'member'
  CHECK ("role" IN ('member', 'advanced'));
