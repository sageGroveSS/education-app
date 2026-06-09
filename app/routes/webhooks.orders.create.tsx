import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import {
  saveOrderFromWebhook,
  type ShopifyOrderPayload,
} from "../models/order.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { payload, shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  await saveOrderFromWebhook(shop, payload as ShopifyOrderPayload);

  return new Response();
};
