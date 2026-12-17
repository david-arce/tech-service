-- AlterTable
ALTER TABLE "service_orders" ADD COLUMN     "photoUrls" TEXT[] DEFAULT ARRAY[]::TEXT[];
