-- Phase 4: file status and preview details; why a timer stopped.

-- CreateEnum
CREATE TYPE "FileStatus" AS ENUM ('processing', 'ready', 'failed');

-- AlterTable
ALTER TABLE "files" ADD COLUMN     "discarded_at" TIMESTAMPTZ,
ADD COLUMN     "duration_s" DOUBLE PRECISION,
ADD COLUMN     "height" INTEGER,
ADD COLUMN     "pages" INTEGER,
ADD COLUMN     "preview_path" TEXT,
ADD COLUMN     "status" "FileStatus" NOT NULL DEFAULT 'processing',
ADD COLUMN     "width" INTEGER;

-- AlterTable
ALTER TABLE "time_entries" ADD COLUMN     "stop_reason" TEXT;

