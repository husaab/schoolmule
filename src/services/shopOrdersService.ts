import apiClient, { ApiError, handleSessionFailure } from "./apiClient";
import { refusalText } from "@/lib/readOnly";
import { useSchoolYearStore } from "@/store/useSchoolYearStore";
import type { ApiEnvelope } from "./types/finance";
import type {
  BundleChoice,
  CancelOrderInput,
  CounterOrder,
  CounterPeople,
  CounterQuoteOptions,
  HandOverInput,
  ItemTotals,
  OrderPayLink,
  OrderPaymentInput,
  OrderStatus,
  PackingSlips,
  ResendKind,
  ShopOrderDetail,
  ShopOrderFilters,
  ShopOrderList,
  ShopQr,
  ShopQuote,
  SwapOption,
} from "./types/shop";

// The office's shop orders (shop permission, /api/shop): the list, one order
// and every change to it (each answers with the whole order), packing slips,
// totals by item, the two CSVs and the shop's QR code; and from slice 5,
// selling at the counter and the pay-by-phone link. Shapes from
// planning/storefront/shop-slice-3-spec.md and shop-slice-5-spec.md section 4. Plain fetch through
// apiClient, except the two CSV downloads at the bottom, which need the file
// itself (the app replaces just those).
const BASE = "/shop";
const id = (value: string) => encodeURIComponent(value);

const query = (params: Record<string, string | null | undefined>): string => {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) qs.set(key, value);
  const text = qs.toString();
  return text ? `?${text}` : "";
};

// ─── The list ───────────────────────────────────────────────────────

/** Newest first, 50 a page. `counts` and `tiles` ignore the filters. */
export const listShopOrders = (filters: ShopOrderFilters = {}) =>
  apiClient<ApiEnvelope<ShopOrderList>>(
    `${BASE}/orders${query({ status: filters.status ?? null, q: filters.q?.trim() || null, before: filters.before ?? null, channel: filters.channel ?? null })}`,
  );

/** Marks every new order among these ready (up to 100); the others are skipped. */
export const markShopOrdersReady = (orderIds: string[], notify = true) =>
  apiClient<ApiEnvelope<{ ready: number; skipped: number }>>(`${BASE}/orders/bulk/ready`, {
    method: "POST",
    body: { orderIds, notify },
  });

// ─── One order ──────────────────────────────────────────────────────

/** 404 "Order not found" for another school's order, or one the office never sees. */
export const getShopOrder = (orderId: string) =>
  apiClient<ApiEnvelope<ShopOrderDetail>>(`${BASE}/orders/${id(orderId)}`);

/** New → Ready, emailing the family unless `notify` is false. 409 NOT_NEW otherwise. */
export const markShopOrderReady = (orderId: string, notify = true) =>
  apiClient<ApiEnvelope<ShopOrderDetail>>(`${BASE}/orders/${id(orderId)}/ready`, { method: "POST", body: { notify } });

/** Ready → New (no email). 409 NOT_READY otherwise. */
export const moveShopOrderBackToNew = (orderId: string) =>
  apiClient<ApiEnvelope<ShopOrderDetail>>(`${BASE}/orders/${id(orderId)}/back-to-new`, { method: "POST" });

/** How many of each line are handed over, or `{ all: true }` for the rest. 409 TOO_MANY, CANCELLED. */
export const setShopOrderHandedOver = (orderId: string, body: HandOverInput) =>
  apiClient<ApiEnvelope<ShopOrderDetail>>(`${BASE}/orders/${id(orderId)}/handed-over`, { method: "PUT", body });

/** The other sizes this line could become, and which can't be chosen. */
export const getShopOrderSwapOptions = (orderId: string, lineId: string) =>
  apiClient<ApiEnvelope<{ options: SwapOption[] }>>(`${BASE}/orders/${id(orderId)}/swap-options/${id(lineId)}`);

/** Same product, same unit price. 409 DIFFERENT_PRICE, OUT_OF_STOCK, SAME_SIZE, HANDED_OVER. */
export const swapShopOrderLine = (orderId: string, lineId: string, variantId: string) =>
  apiClient<ApiEnvelope<ShopOrderDetail>>(`${BASE}/orders/${id(orderId)}/swap`, { method: "POST", body: { lineId, variantId } });

/** Only staff see it. Up to 1,000 characters; empty clears it. */
export const saveShopOrderNote = (orderId: string, officeNote: string) =>
  apiClient<ApiEnvelope<ShopOrderDetail>>(`${BASE}/orders/${id(orderId)}/note`, { method: "PUT", body: { officeNote } });

/** Cash, a cheque or other, at the counter, through the ledger. 409 NOTHING_OWED, TOO_MUCH. */
export const recordShopOrderPayment = (orderId: string, body: OrderPaymentInput) =>
  apiClient<ApiEnvelope<ShopOrderDetail>>(`${BASE}/orders/${id(orderId)}/payment`, { method: "POST", body });

/** Only with nothing paid: 409 PAID otherwise. */
export const cancelShopOrder = (orderId: string, body: CancelOrderInput) =>
  apiClient<ApiEnvelope<ShopOrderDetail>>(`${BASE}/orders/${id(orderId)}/cancel`, { method: "POST", body });

/** Sends the order's email again. 409 NOT_SENT_YET for "ready" before it was marked ready. */
export const resendShopOrderEmail = (orderId: string, kind: ResendKind) =>
  apiClient<ApiEnvelope<{ sent: true }>>(`${BASE}/orders/${id(orderId)}/resend`, { method: "POST", body: { kind } });

// ─── Selling at the counter (slice 5) ───────────────────────────────

/**
 * Prices the order by the counter's rules (open or closed, any order-by
 * date, no grades or limits): GONE, SOLD_OUT, LIMITED only, never
 * NOT_FOR_GRADE, LIMIT_REACHED or CHOOSE_CHILD.
 */
export const quoteCounterOrder = (items: readonly { variantId: string; quantity: number; choices?: BundleChoice[] }[], { code, staffPrice }: CounterQuoteOptions = {}) =>
  apiClient<ApiEnvelope<ShopQuote>>(`${BASE}/orders/quote`, {
    method: "POST",
    body: {
      // Slice 7: a bundle's line carries the combination chosen for each item.
      items: items.map(({ variantId, quantity, choices }) => (choices && choices.length > 0 ? { variantId, quantity, choices } : { variantId, quantity })),
      // Slice 8: a code typed at the counter, and "Staff price" for a staff member standing there.
      ...(code ? { code } : {}),
      ...(staffPrice ? { staffPrice: true } : {}),
    },
  });

/**
 * Makes the order (201; 200 with the first order when the clientKey was used
 * already). 409 CART_CHANGED and OUT_OF_STOCK carry `data.quote`; 409
 * TOO_MUCH, PAYMENTS_UNAVAILABLE; 400 with the field's own sentence.
 */
export const placeCounterOrder = (body: CounterOrder) =>
  apiClient<ApiEnvelope<ShopOrderDetail>>(`${BASE}/orders`, { method: "POST", body });

/** This year's students matching a name (2+ letters), up to 10, with their guardians to offer as the buyer. */
export const searchCounterPeople = (q: string) =>
  apiClient<ApiEnvelope<CounterPeople>>(`${BASE}/counter/people${query({ q: q.trim() })}`);

/** The family's order page and its QR code, to pay by card on their own phone. 409 NOTHING_OWED, PAYMENTS_UNAVAILABLE. */
export const getShopOrderPayLink = (orderId: string) =>
  apiClient<ApiEnvelope<OrderPayLink>>(`${BASE}/orders/${id(orderId)}/pay-link`);

// ─── Packing slips, totals and the QR code ──────────────────────────

/** The orders named (up to 100), or every order with that status. */
export const getPackingSlips = (which: { ids: string[] } | { status: OrderStatus }) =>
  apiClient<ApiEnvelope<PackingSlips>>(
    `${BASE}/orders/slips${"ids" in which ? query({ ids: which.ids.join(",") }) : query({ status: which.status })}`,
  );

/** 'YYYY-MM-DD', school time; without dates, the last 30 days. */
export const getItemTotals = (range: { from?: string | null; to?: string | null } = {}) =>
  apiClient<ApiEnvelope<ItemTotals>>(`${BASE}/reports/items${query({ from: range.from ?? null, to: range.to ?? null })}`);

/** The shop's link as a QR code (404 for a school without a link name). */
export const getShopQr = () =>
  apiClient<ApiEnvelope<ShopQr>>(`${BASE}/settings/qr`);

// ─── The two CSVs (browser-only: they save a file) ──────────────────

async function downloadCsv(path: string, fileName: string, failMessage: string): Promise<void> {
  const token = typeof window === "undefined" ? null : localStorage.getItem("auth_token");
  const yearId = typeof window === "undefined" ? null : useSchoolYearStore.getState().selectedYearId;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (yearId) headers["X-School-Year"] = yearId;
  let res: Response;
  try {
    res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${path}`, { headers });
  } catch {
    throw new ApiError(failMessage, { status: 0 });
  }
  if (!res.ok) {
    let body: { message?: string; code?: string | null } | null = null;
    try {
      body = await res.json();
    } catch {
      // Not JSON: keep our own sentence.
    }
    await handleSessionFailure(res.status, body, token);
    throw new ApiError(refusalText(res.status, body) || failMessage, { status: res.status, code: body?.code ?? null });
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

/** One row per order line, for the list as filtered (and an optional date range). */
export const downloadShopOrdersCsv = (
  filters: { status?: OrderStatus | null; q?: string | null; from?: string | null; to?: string | null },
  fileName: string,
) =>
  downloadCsv(
    `${BASE}/orders.csv${query({ status: filters.status ?? null, q: filters.q?.trim() || null, from: filters.from ?? null, to: filters.to ?? null })}`,
    fileName,
    "Could not export the orders. Try again.",
  );

/** Totals by item for the range, as a CSV. */
export const downloadItemTotalsCsv = (range: { from?: string | null; to?: string | null }, fileName: string) =>
  downloadCsv(`${BASE}/reports/items.csv${query({ from: range.from ?? null, to: range.to ?? null })}`, fileName, "Could not download the totals. Try again.");
