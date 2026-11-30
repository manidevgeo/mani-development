-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "block_type" ADD VALUE 'button';
ALTER TYPE "block_type" ADD VALUE 'list';
ALTER TYPE "block_type" ADD VALUE 'quote';
ALTER TYPE "block_type" ADD VALUE 'divider';
ALTER TYPE "block_type" ADD VALUE 'columns';
