-- Admin sign-in is e-mail and password only: the authenticator-app second factor is removed.
ALTER TABLE "PlatformAdmin" DROP COLUMN "totpSecret",
DROP COLUMN "totpEnabledAt",
DROP COLUMN "totpLastStep";
