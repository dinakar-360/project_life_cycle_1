-- AlterTable
ALTER TABLE "reviews" ADD COLUMN     "client_new_request" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "jobs_client_approved_at_idx" ON "jobs"("client_approved_at");

