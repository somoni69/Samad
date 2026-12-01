-- Staff sign in with a phone and an SMS code instead of an e-mail and a password.

-- The sign-in number as one key: «992» and nine digits, whatever way the phone was typed.
ALTER TABLE "User" ADD COLUMN "phoneKey" TEXT;
UPDATE "User"
SET "phoneKey" = CASE
  WHEN length(regexp_replace("phone", '\D', '', 'g')) = 9 THEN '992' || regexp_replace("phone", '\D', '', 'g')
  WHEN length(regexp_replace("phone", '\D', '', 'g')) = 12 AND regexp_replace("phone", '\D', '', 'g') LIKE '992%' THEN regexp_replace("phone", '\D', '', 'g')
  ELSE NULL
END;
CREATE INDEX "User_phoneKey_idx" ON "User"("phoneKey");

-- A one-time code now goes to an e-mail address or to a phone: the column names the recipient, not the channel.
ALTER TABLE "LoginCode" RENAME COLUMN "email" TO "target";
ALTER INDEX "LoginCode_email_purpose_idx" RENAME TO "LoginCode_target_purpose_idx";

-- Self-registration (closed on production servers) confirms the director's phone by SMS, not an address by mail.
ALTER TABLE "PendingRegistration" ADD COLUMN "phone" TEXT NOT NULL DEFAULT '';
ALTER TABLE "PendingRegistration" ALTER COLUMN "passwordHash" SET DEFAULT '';
