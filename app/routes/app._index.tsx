import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useEffect, useMemo, useRef } from "react";
import {
  Form,
  useActionData,
  useLoaderData,
  useNavigate,
  useNavigation,
  useSearchParams,
} from "react-router";
import { OrderStatus } from "@prisma/client";
import { authenticate } from "../shopify.server";
import { boundary } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";

const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];
const PRICE_ASC = "price_asc";
const PRICE_DESC = "price_desc";
type SortParam = typeof PRICE_ASC | typeof PRICE_DESC;

type LoaderProduct = {
  id: string;
  title: string;
  imageUrl: string | null;
  imageAlt: string | null;
  priceAmount: string;
  currencyCode: string;
  inventory: number | null;
};

type LoaderData = {
  products: LoaderProduct[];
  pageSize: PageSize;
  pageInfo: {
    hasNextPage: boolean;
    hasPreviousPage: boolean;
    endCursor: string | null;
    startCursor: string | null;
  };
  sort: SortParam;
};

type ActionData =
  | {
      ok: true;
      orderName: string;
    }
  | {
      ok: false;
      error: string;
    };

type ProductsQueryResponse = {
  data?: {
    products?: {
      nodes: Array<{
        id: string;
        title: string;
        totalInventory: number | null;
        featuredImage: {
          url: string;
          altText: string | null;
        } | null;
        priceRangeV2: {
          minVariantPrice: {
            amount: string;
            currencyCode: string;
          };
        };
      }>;
      pageInfo: {
        hasNextPage: boolean;
        hasPreviousPage: boolean;
        endCursor: string | null;
        startCursor: string | null;
      };
    };
  };
};

const isSortParam = (value: string | null): value is SortParam =>
  value === PRICE_ASC || value === PRICE_DESC;

const isPageSize = (value: number): value is PageSize =>
  PAGE_SIZE_OPTIONS.includes(value as PageSize);

const formatMoney = (amount: string, currencyCode: string) => {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) {
    return `${amount} ${currencyCode}`;
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
  }).format(numeric);
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  const after = url.searchParams.get("after");
  const before = url.searchParams.get("before");
  const sortParam = url.searchParams.get("sort");
  const limitParam = Number(url.searchParams.get("limit"));
  const sort: SortParam = isSortParam(sortParam) ? sortParam : PRICE_ASC;
  const pageSize: PageSize = isPageSize(limitParam)
    ? limitParam
    : DEFAULT_PAGE_SIZE;

  const paginationVariables =
    before !== null
      ? { first: null, after: null, last: pageSize, before }
      : { first: pageSize, after, last: null, before: null };

  const response = await admin.graphql(
    `#graphql
      query ProductsIndex(
        $first: Int
        $after: String
        $last: Int
        $before: String
      ) {
        products(
          first: $first
          after: $after
          last: $last
          before: $before
        ) {
          nodes {
            id
            title
            totalInventory
            featuredImage {
              url
              altText
            }
            priceRangeV2 {
              minVariantPrice {
                amount
                currencyCode
              }
            }
          }
          pageInfo {
            hasNextPage
            hasPreviousPage
            endCursor
            startCursor
          }
        }
      }
    `,
    {
      variables: paginationVariables,
    },
  );
  const payload = (await response.json()) as ProductsQueryResponse;
  const productsConnection = payload.data?.products;

  if (!productsConnection) {
    throw new Response("Failed to load products", { status: 500 });
  }

  const products = productsConnection.nodes
    .map((product) => ({
      id: product.id,
      title: product.title,
      imageUrl: product.featuredImage?.url ?? null,
      imageAlt: product.featuredImage?.altText ?? null,
      priceAmount: product.priceRangeV2.minVariantPrice.amount,
      currencyCode: product.priceRangeV2.minVariantPrice.currencyCode,
      inventory: product.totalInventory,
    }))
    .sort((a, b) => {
      const aPrice = Number(a.priceAmount);
      const bPrice = Number(b.priceAmount);
      if (!Number.isFinite(aPrice) || !Number.isFinite(bPrice)) {
        return 0;
      }
      return sort === PRICE_DESC ? bPrice - aPrice : aPrice - bPrice;
    });

  return {
    products,
    pageSize,
    pageInfo: productsConnection.pageInfo,
    sort,
  } satisfies LoaderData;
};

const ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.PROCESSING,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
];

const randomOrderName = () => {
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `Order-${suffix}`;
};

const randomTotalAmount = () => {
  return (Math.random() * 500 + 10).toFixed(2);
};

const randomOrderStatus = () => {
  const index = Math.floor(Math.random() * ORDER_STATUSES.length);
  return ORDER_STATUSES[index];
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  try {
    const createdOrder = await prisma.order.create({
      data: {
        shopify_order_id: BigInt(Date.now()),
        shop: session.shop,
        name: randomOrderName(),
        created_at: new Date(),
        total_amount: randomTotalAmount(),
        status: randomOrderStatus(),
      },
      select: {
        name: true,
      },
    });

    return {
      ok: true,
      orderName: createdOrder.name,
    } satisfies ActionData;
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to create a random order",
    } satisfies ActionData;
  }
};

const withUpdatedParams = (
  currentParams: URLSearchParams,
  updates: Record<string, string | null>,
) => {
  const params = new URLSearchParams(currentParams);
  Object.entries(updates).forEach(([key, value]) => {
    if (value === null) {
      params.delete(key);
      return;
    }
    params.set(key, value);
  });
  return `?${params.toString()}`;
};

const getSortHref = (currentParams: URLSearchParams, sort: SortParam) => {
  return withUpdatedParams(currentParams, {
    sort,
    after: null,
    before: null,
  });
};

const getNextHref = (
  currentParams: URLSearchParams,
  endCursor: string,
  sort: SortParam,
  pageSize: PageSize,
) => {
  return withUpdatedParams(currentParams, {
    after: endCursor,
    before: null,
    sort,
    limit: String(pageSize),
  });
};

const getPreviousHref = (
  currentParams: URLSearchParams,
  startCursor: string,
  sort: SortParam,
  pageSize: PageSize,
) => {
  return withUpdatedParams(currentParams, {
    before: startCursor,
    after: null,
    sort,
    limit: String(pageSize),
  });
};

const getPageSizeHref = (
  currentParams: URLSearchParams,
  pageSize: PageSize,
) => {
  return withUpdatedParams(currentParams, {
    limit: String(pageSize),
    after: null,
    before: null,
  });
};

export default function Index() {
  const { products, pageInfo, sort, pageSize } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const tableRef = useRef<any>(null);
  const isCreatingOrder = navigation.state === "submitting";
  const nextHref = useMemo(
    () =>
      pageInfo.endCursor
        ? getNextHref(searchParams, pageInfo.endCursor, sort, pageSize)
        : null,
    [pageInfo.endCursor, pageSize, searchParams, sort],
  );
  const previousHref = useMemo(
    () =>
      pageInfo.startCursor
        ? getPreviousHref(searchParams, pageInfo.startCursor, sort, pageSize)
        : null,
    [pageInfo.startCursor, pageSize, searchParams, sort],
  );

  useEffect(() => {
    const table = tableRef.current as
      | (HTMLElement & {
          nextpage?: (() => void) | null;
          previouspage?: (() => void) | null;
        })
      | null;

    if (!table) return;

    const handleNextPage = () => {
      if (pageInfo.hasNextPage && nextHref) {
        navigate(nextHref);
      }
    };
    const handlePreviousPage = () => {
      if (pageInfo.hasPreviousPage && previousHref) {
        navigate(previousHref);
      }
    };

    // Support both callback properties and custom events from Polaris web component.
    table.nextpage = handleNextPage;
    table.previouspage = handlePreviousPage;
    table.addEventListener("nextpage", handleNextPage);
    table.addEventListener("previouspage", handlePreviousPage);

    return () => {
      table.removeEventListener("nextpage", handleNextPage);
      table.removeEventListener("previouspage", handlePreviousPage);
      table.nextpage = null;
      table.previouspage = null;
    };
  }, [
    navigate,
    nextHref,
    pageInfo.hasNextPage,
    pageInfo.hasPreviousPage,
    previousHref,
  ]);

  return (
    <s-page heading="Products">
      <s-section>
        <div style={{ marginBottom: "12px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <s-text type="strong">Sorting</s-text>
              <s-button commandFor="price-sort-menu" variant="secondary">
                Sort by price
              </s-button>
              <s-menu id="price-sort-menu" accessibilityLabel="Price sorting options">
                <s-button href={getSortHref(searchParams, PRICE_ASC)}>
                  Low to high
                </s-button>
                <s-button href={getSortHref(searchParams, PRICE_DESC)}>
                  High to low
                </s-button>
              </s-menu>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <s-text type="strong">Pagination</s-text>
              <s-button commandFor="page-size-menu" variant="secondary">
                Rows per page: {pageSize}
              </s-button>
              <s-menu id="page-size-menu" accessibilityLabel="Rows per page options">
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <s-button key={size} href={getPageSizeHref(searchParams, size)}>
                    {size === pageSize ? `Current: ${size}` : String(size)}
                  </s-button>
                ))}
              </s-menu>
            </div>

            <Form method="post">
              <s-button
                type="submit"
                variant="primary"
                loading={isCreatingOrder ? true : undefined}
              >
                {isCreatingOrder ? "Creating order..." : "Create random order"}
              </s-button>
            </Form>
          </div>

          <div style={{ marginTop: "8px" }}>
            <s-text>
              Current: {sort === PRICE_ASC ? "Low to high" : "High to low"}
            </s-text>
          </div>

          {actionData?.ok ? (
            <div style={{ marginTop: "8px" }}>
              <s-banner tone="success">
                Random order `{actionData.orderName}` created successfully.
              </s-banner>
            </div>
          ) : null}

          {actionData && !actionData.ok ? (
            <div style={{ marginTop: "8px" }}>
              <s-banner tone="critical">
                Failed to create order: {actionData.error}
              </s-banner>
            </div>
          ) : null}
        </div>
        <s-table
          ref={tableRef}
          variant="auto"
          paginate
          hasNextPage={pageInfo.hasNextPage}
          hasPreviousPage={pageInfo.hasPreviousPage}
        >
          <s-table-header-row>
            <s-table-header list-slot="primary">Product</s-table-header>
            <s-table-header list-slot="labeled">Icon</s-table-header>
            <s-table-header list-slot="labeled">Price</s-table-header>
            <s-table-header list-slot="labeled">Inventory</s-table-header>
          </s-table-header-row>
          <s-table-body>
            {products.map((row) => (
              <s-table-row key={row.id}>
                <s-table-cell>{row.title}</s-table-cell>
                <s-table-cell>
                  {row.imageUrl ? (
                    <img
                      src={row.imageUrl}
                      alt={row.imageAlt ?? row.title}
                      width={40}
                      height={40}
                      style={{ objectFit: "cover", borderRadius: "6px" }}
                    />
                  ) : (
                    <s-text>No image</s-text>
                  )}
                </s-table-cell>
                <s-table-cell>
                  {formatMoney(row.priceAmount, row.currencyCode)}
                </s-table-cell>
                <s-table-cell>{row.inventory ?? "N/A"}</s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
