
ALTER TABLE "users" ADD COLUMN     "password_hash" TEXT,
ADD COLUMN     "role" TEXT NOT NULL DEFAULT 'user';

UPDATE "users"
SET "password_hash" = '$argon2id$v=19$m=65536,t=3,p=4$CpwxA+u1MKHahWlY082rQA$RtGcVkGx2F4NWxTd71KI2WI5DRZSwoMPlUKAZu5Gzz4'
WHERE "password_hash" IS NULL;

ALTER TABLE "users" ALTER COLUMN "password_hash" SET NOT NULL;
