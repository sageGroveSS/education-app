import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  try {
    const { session } = await authenticate.public.appProxy(request);
    const url = new URL(request.url);
    const input = url.searchParams.get("input") ?? "";
    const productId = url.searchParams.get("product_id") ?? "";

    return Response.json(
      {
        message: `Received "${input}" for product ${productId} from ${session?.shop ?? "unknown shop"}`,
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          "Content-Type": "application/json",
        },
      },
    );
  } catch (error) {
    return Response.json(
      {
        message: "App proxy authentication failed",
        error: error instanceof Error ? error.message : "Unknown error",
      },
      {
        status: 401,
        headers: {
          "Content-Type": "application/json",
        },
      },
    );
  }
};
