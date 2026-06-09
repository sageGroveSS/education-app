import { OrderStatus } from "@prisma/client";
import prisma from "../db.server";

export type ShopifyOrderPayload = {
  id: number;
  name: string;
  created_at: string;
  total_price: string;
  financial_status: string | null;
};

export const mapFinancialStatus = (
  status: string | null | undefined,
): OrderStatus => {
  switch (status) {
    case "pending":
      return OrderStatus.PENDING;
    case "authorized":
    case "partially_paid":
      return OrderStatus.PROCESSING;
    case "paid":
      return OrderStatus.COMPLETED;
    case "partially_refunded":
    case "refunded":
    case "voided":
      return OrderStatus.CANCELLED;
    default:
      return OrderStatus.PENDING;
  }
};

export const saveOrderFromWebhook = async (
  shop: string,
  payload: ShopifyOrderPayload,
) => {
  const shopifyOrderId = BigInt(payload.id);
  const status = mapFinancialStatus(payload.financial_status);

  return prisma.order.upsert({
    where: { shopify_order_id: shopifyOrderId },
    create: {
      shopify_order_id: shopifyOrderId,
      shop,
      name: payload.name,
      created_at: new Date(payload.created_at),
      total_amount: payload.total_price,
      status,
    },
    update: {
      name: payload.name,
      total_amount: payload.total_price,
      status,
    },
  });
};
