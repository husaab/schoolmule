import apiClient from "./apiClient";
import type { ApiEnvelope } from "./types/finance";
import type { HandOverInput, HandoutFilters, HandoutList, HandoutOrder } from "./types/shop";

// Hand out (slice 5): the orders waiting to be handed over, for someone who
// holds `shop.handout` (or `shop`). No prices, contact details or notes ever
// come this way. Shapes from planning/storefront/shop-slice-5-spec.md 4.2.
const BASE = "/shop/handout";
const id = (value: string) => encodeURIComponent(value);

/** New and Ready orders not fully handed over, newest first, up to 200, and the grades that have one. */
export const listHandoutOrders = (filters: HandoutFilters = {}) => {
  const qs = new URLSearchParams();
  if (filters.grade) qs.set("grade", filters.grade);
  if (filters.fulfilment) qs.set("fulfilment", filters.fulfilment);
  if (filters.q?.trim()) qs.set("q", filters.q.trim());
  const text = qs.toString();
  return apiClient<ApiEnvelope<HandoutList>>(`${BASE}/orders${text ? `?${text}` : ""}`);
};

/** How many of each line are handed over, or `{ all: true }`. 409 NOT_PAID, TOO_MANY, CANCELLED; 404. */
export const setHandoutHandedOver = (orderId: string, body: HandOverInput) =>
  apiClient<ApiEnvelope<HandoutOrder>>(`${BASE}/orders/${id(orderId)}/handed-over`, { method: "PUT", body });
