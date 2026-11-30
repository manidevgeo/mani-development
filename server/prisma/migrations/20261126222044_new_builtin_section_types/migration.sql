-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "block_type" ADD VALUE 'feature';
ALTER TYPE "block_type" ADD VALUE 'points';
ALTER TYPE "block_type" ADD VALUE 'stats';
ALTER TYPE "block_type" ADD VALUE 'steps';
ALTER TYPE "block_type" ADD VALUE 'faq';
ALTER TYPE "block_type" ADD VALUE 'team';
ALTER TYPE "block_type" ADD VALUE 'services-list';
