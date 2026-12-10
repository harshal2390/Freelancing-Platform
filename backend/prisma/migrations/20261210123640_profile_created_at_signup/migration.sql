-- AlterTable
ALTER TABLE "employer_profiles" ALTER COLUMN "bio" SET DEFAULT '',
ALTER COLUMN "location" SET DEFAULT '';

-- AlterTable
ALTER TABLE "freelancer_profiles" ALTER COLUMN "bio" SET DEFAULT '',
ALTER COLUMN "skills" SET DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "portfolio_links" SET DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "location" SET DEFAULT '';

-- Data migration (written by hand): signup now creates an empty profile, so give one to
-- every freelancer and employer who signed up before this change. Runs once.
-- updated_at has no database default (Prisma fills it in), so NOW() is set here.
INSERT INTO "freelancer_profiles" ("id", "user_id", "updated_at")
SELECT gen_random_uuid(), u."id", NOW()
FROM "users" u
WHERE u."role" = 'FREELANCER'
  AND NOT EXISTS (SELECT 1 FROM "freelancer_profiles" p WHERE p."user_id" = u."id");

INSERT INTO "employer_profiles" ("id", "user_id", "updated_at")
SELECT gen_random_uuid(), u."id", NOW()
FROM "users" u
WHERE u."role" = 'EMPLOYER'
  AND NOT EXISTS (SELECT 1 FROM "employer_profiles" p WHERE p."user_id" = u."id");
