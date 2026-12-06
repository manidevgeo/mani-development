-- Roles and invitations (Admin › Users & roles).

-- CreateTable
CREATE TABLE "admin_roles" (
    "id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "description" VARCHAR(200) NOT NULL DEFAULT '',
    "is_owner" BOOLEAN NOT NULL DEFAULT false,
    "permissions" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "admin_roles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_roles_name_key" ON "admin_roles"("name");

-- There is exactly one Owner role.
CREATE UNIQUE INDEX "admin_roles_one_owner" ON "admin_roles"("is_owner") WHERE "is_owner";

-- The Owner role, with a fixed id. Every account that exists today belongs to it: until now every
-- admin could do everything.
INSERT INTO "admin_roles" ("id", "name", "description", "is_owner", "permissions", "updated_at")
VALUES ('01a23c00-0000-7000-8000-000000000001', 'Owner', 'Full access, including people and roles.', true, '{}', CURRENT_TIMESTAMP);

-- AlterTable
ALTER TABLE "admin_users" ADD COLUMN "role_id" UUID;
UPDATE "admin_users" SET "role_id" = '01a23c00-0000-7000-8000-000000000001';
ALTER TABLE "admin_users" ALTER COLUMN "role_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX "admin_users_role_id_idx" ON "admin_users"("role_id");

-- AddForeignKey
ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "admin_invites" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "role_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "invited_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),

    CONSTRAINT "admin_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_invites_token_hash_key" ON "admin_invites"("token_hash");
CREATE INDEX "admin_invites_email_idx" ON "admin_invites"("email");
CREATE INDEX "admin_invites_role_id_idx" ON "admin_invites"("role_id");
CREATE INDEX "admin_invites_invited_by_id_idx" ON "admin_invites"("invited_by_id");

-- AddForeignKey
ALTER TABLE "admin_invites" ADD CONSTRAINT "admin_invites_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "admin_invites" ADD CONSTRAINT "admin_invites_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
