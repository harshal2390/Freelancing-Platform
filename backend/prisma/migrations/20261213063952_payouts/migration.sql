-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "approved_at" TIMESTAMP(3),
ADD COLUMN     "auto_release_at" TIMESTAMP(3),
ADD COLUMN     "completed_at" TIMESTAMP(3),
ADD COLUMN     "delivered_at" TIMESTAMP(3),
ADD COLUMN     "delivery_message" TEXT;

-- AlterTable
ALTER TABLE "payments" ALTER COLUMN "stripe_id" DROP NOT NULL;
