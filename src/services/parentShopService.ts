import apiClient from "./apiClient";
import type { ApiEnvelope } from "./types/finance";
import type { ParentShop } from "./types/shop";

/**
 * The parent's shop (parent portal, slice 4): whether the menu shows Shop,
 * the shop's card, and My orders. Asked for by the sidebar on every page, so
 * read it through useParentShopStore (once a minute per account).
 */
export const getParentShop = () =>
  apiClient<ApiEnvelope<ParentShop>>("/parent-portal/shop");
