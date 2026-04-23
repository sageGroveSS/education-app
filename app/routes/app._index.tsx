import type {
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { authenticate } from "../shopify.server";
import { boundary } from "@shopify/shopify-app-react-router/server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);

  return null;
};

type ProductRow = {
  product: string;
  price: string;
  sku: string;
  netQuantity: string;
  netSales: string;
};

const totalsRow: ProductRow = {
  product: "Totals",
  price: "",
  sku: "",
  netQuantity: "255",
  netSales: "$155,830.00",
};

const productRows: ProductRow[] = [
  {
    product: "Emerald Silk Gown",
    price: "$875.00",
    sku: "124689",
    netQuantity: "140",
    netSales: "$122,500.00",
  },
  {
    product: "Mauve Cashmere Scarf",
    price: "$230.00",
    sku: "124533",
    netQuantity: "83",
    netSales: "$19,090.00",
  },
  {
    product: "Navy Merino Wool Blazer with khaki chinos and yellow belt",
    price: "$445.00",
    sku: "124518",
    netQuantity: "32",
    netSales: "$14,240.00",
  },
];

export default function Index() {
  return (
    <s-page heading="Products">
      <s-section>
        <s-table variant="auto">
          <s-table-header-row>
            <s-table-header list-slot="primary">Product</s-table-header>
            <s-table-header list-slot="labeled">Price</s-table-header>
            <s-table-header list-slot="labeled">SKU Number</s-table-header>
            <s-table-header list-slot="labeled">Net quantity</s-table-header>
            <s-table-header list-slot="labeled">Net sales</s-table-header>
          </s-table-header-row>
          <s-table-body>
            <s-table-row>
              <s-table-cell>
                <s-text type="strong">{totalsRow.product}</s-text>
              </s-table-cell>
              <s-table-cell>
                <s-text type="strong">{totalsRow.price}</s-text>
              </s-table-cell>
              <s-table-cell>
                <s-text type="strong">{totalsRow.sku}</s-text>
              </s-table-cell>
              <s-table-cell>
                <s-text type="strong">{totalsRow.netQuantity}</s-text>
              </s-table-cell>
              <s-table-cell>
                <s-text type="strong">{totalsRow.netSales}</s-text>
              </s-table-cell>
            </s-table-row>
            {productRows.map((row) => (
              <s-table-row key={row.sku}>
                <s-table-cell>{row.product}</s-table-cell>
                <s-table-cell>{row.price}</s-table-cell>
                <s-table-cell>{row.sku}</s-table-cell>
                <s-table-cell>{row.netQuantity}</s-table-cell>
                <s-table-cell>{row.netSales}</s-table-cell>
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
