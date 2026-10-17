-- Staff credentials: a scrypt hash per user. NULL means the account has no password yet and cannot sign in.
ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT;
