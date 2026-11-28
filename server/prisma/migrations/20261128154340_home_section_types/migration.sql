-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "block_type" ADD VALUE 'hero';
ALTER TYPE "block_type" ADD VALUE 'slider';
ALTER TYPE "block_type" ADD VALUE 'services-overview';
ALTER TYPE "block_type" ADD VALUE 'featured-projects';
ALTER TYPE "block_type" ADD VALUE 'testimonials';
ALTER TYPE "block_type" ADD VALUE 'reviews';
