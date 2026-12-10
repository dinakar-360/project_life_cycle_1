-- Reports become one per employee, per client, per month (decided 2026-12-10). The table held no rows yet.
-- DropForeignKey
ALTER TABLE "reports" DROP CONSTRAINT "reports_created_by_id_fkey";

-- AlterTable
ALTER TABLE "reports" DROP COLUMN "created_by_id",
DROP COLUMN "period_end",
DROP COLUMN "period_start",
ADD COLUMN     "author_id" UUID NOT NULL,
ADD COLUMN     "items" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "month" DATE NOT NULL,
ADD COLUMN     "round" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "row_version" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "summary" TEXT NOT NULL DEFAULT '';

-- CreateIndex
CREATE INDEX "reports_stage_idx" ON "reports"("stage");

-- CreateIndex
CREATE UNIQUE INDEX "reports_client_id_author_id_month_key" ON "reports"("client_id", "author_id", "month");

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

