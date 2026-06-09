-- Clear demo orders that lack Shopify identifiers
DELETE FROM "Orders";

-- AlterTable
ALTER TABLE "Orders" ADD COLUMN "shopify_order_id" BIGINT NOT NULL,
ADD COLUMN "shop" TEXT NOT NULL;

ALTER TABLE "Orders" ALTER COLUMN "created_at" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "Orders_shopify_order_id_key" ON "Orders"("shopify_order_id");

-- CreateIndex
CREATE INDEX "Orders_shop_idx" ON "Orders"("shop");
