// School Shop, slice 1: the catalogue (shop permission, /api/shop).
// Shapes from planning/storefront/shop-slice-1-spec.md section 4. Money is
// integer cents; dates are 'YYYY-MM-DD'; ids are UUIDs.

import type { TaxMode } from './registration';

export type { TaxMode };

export type ShopProductStatus = 'draft' | 'active' | 'archived';

/** Who may order from the shop: anyone with the link, or signed-in families only. */
export type ShopWhoCanOrder = 'anyone' | 'families';

/** A product follows the shop's setting, or is for signed-in families only. */
export type ProductWhoCanOrder = 'shop' | 'families';

export type ShopNotifyMode = 'each' | 'daily';

/** A live tax rate, as Shop settings lists them. */
export interface ShopTaxRate {
  taxRateId: string;
  name: string;
  rateMilli: number;
}

/** GET /shop/settings (defaults when the school has no row yet). */
export interface ShopSettings {
  /** Always false in this slice; stored, no control yet. */
  isOpen: boolean;
  /** Null means "<School name> Shop". */
  name: string | null;
  /** The name families will see. */
  displayName: string;
  intro: string | null;
  closedMessage: string | null;
  whoCanOrder: ShopWhoCanOrder;
  offerPickup: boolean;
  offerSendHome: boolean;
  pickupNote: string | null;
  /** Families may choose to pay at the office. */
  allowOffline: boolean;
  /** How long an unpaid office order is held. */
  holdDays: number;
  notifyMode: ShopNotifyMode;
  notifyExtraEmails: string[];
  taxMode: TaxMode;
  // Read-only
  /** Stripe connected and active. */
  canTakeCards: boolean;
  taxRates: ShopTaxRate[];
}

/** PUT /shop/settings: any of the writable fields. */
export type ShopSettingsInput = Partial<
  Pick<
    ShopSettings,
    | 'name'
    | 'intro'
    | 'closedMessage'
    | 'whoCanOrder'
    | 'offerPickup'
    | 'offerSendHome'
    | 'pickupNote'
    | 'allowOffline'
    | 'holdDays'
    | 'notifyMode'
    | 'notifyExtraEmails'
    | 'taxMode'
  >
>;

export interface ShopCategory {
  categoryId: string;
  name: string;
  sortOrder: number;
  productCount: number;
}

export interface ShopImage {
  imageId: string;
  /** The large copy (longest side 1600px). */
  url: string;
  /** 480px. */
  thumbUrl: string;
  alt: string | null;
  sortOrder: number;
}

export interface ShopVariant {
  variantId: string;
  label: string;
  /** Its own price, when different from the product's. */
  priceCents: number | null;
  /** Its own, else the product's. */
  effectivePriceCents: number | null;
  /** Null: not counted (always available). */
  stockQty: number | null;
  hidden: boolean;
  sortOrder: number;
  /** 0 until slice 2. */
  soldCount: number;
}

export interface ShopProductTax {
  name: string;
  rateMilli: number;
  archived: boolean;
}

export interface ShopProduct {
  productId: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  categoryName: string | null;
  status: ShopProductStatus;
  priceCents: number | null;
  taxRateId: string | null;
  tax: ShopProductTax | null;
  whoCanOrder: ProductWhoCanOrder;
  hasSizes: boolean;
  maxPerOrder: number;
  /** 'YYYY-MM-DD' */
  orderBy: string | null;
  /** orderBy is before today, school time (America/Toronto). */
  orderingClosed: boolean;
  availabilityNote: string | null;
  sortOrder: number;
  images: ShopImage[];
  /** Visible and hidden, in order. */
  variants: ShopVariant[];
  /** Over visible variants. */
  priceRange: { minCents: number; maxCents: number } | null;
  /** 0 until slice 2. */
  soldCount: number;
  canDelete: boolean;
  /** Plain sentences; empty when it can go on sale. */
  saleProblems: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ShopProductCounts {
  active: number;
  draft: number;
  archived: number;
}

/** GET /shop/products and PUT /shop/products/order. */
export interface ShopProductList {
  products: ShopProduct[];
  /** Ignore the filters. */
  counts: ShopProductCounts;
}

export interface ShopProductFilters {
  status?: ShopProductStatus;
  q?: string;
}

/** PATCH /shop/products/:id: any of these. */
export type ShopProductPatch = Partial<
  Pick<
    ShopProduct,
    | 'name'
    | 'description'
    | 'categoryId'
    | 'priceCents'
    | 'taxRateId'
    | 'whoCanOrder'
    | 'maxPerOrder'
    | 'orderBy'
    | 'availabilityNote'
  >
>;

/** One row of PUT /shop/products/:id/variants. Without variantId it is a new size. */
export interface ShopVariantInput {
  variantId?: string;
  label: string;
  priceCents: number | null;
  stockQty: number | null;
  hidden: boolean;
}

/** PUT /shop/products/:id/variants: replaces the list. */
export interface ShopVariantsInput {
  hasSizes: boolean;
  variants: ShopVariantInput[];
}

// ─── Stock ──────────────────────────────────────────────────────────

/** One size of a non-archived product, as the Stock page lists them. */
export interface StockRow {
  variantId: string;
  productId: string;
  productName: string;
  productStatus: 'draft' | 'active';
  hasSizes: boolean;
  label: string;
  /** Null: not counted. */
  stockQty: number | null;
  hidden: boolean;
  thumbUrl: string | null;
}

export type StockMovementReason =
  | 'set'
  | 'delivery'
  | 'count'
  | 'correction'
  | 'order'
  | 'cancel'
  | 'expire'
  | 'refund'
  | 'swap';

export interface StockMovement {
  movementId: string;
  /** 0 when counting starts or stops. */
  delta: number;
  /** Null when the size is no longer counted. */
  resultingQty: number | null;
  reason: StockMovementReason | string;
  note: string | null;
  userName: string | null;
  createdAt: string;
}

export type StockAdjustMode = 'add' | 'set' | 'untrack';

/** The reasons a person can give; the others are written by orders (slice 2). */
export type StockAdjustReason = 'delivery' | 'count' | 'correction';

/** POST /shop/stock/adjust */
export interface StockAdjustInput {
  variantId: string;
  mode: StockAdjustMode;
  /** add: a non-zero whole number (negative removes). set: 0 to 100,000. Not sent for untrack. */
  quantity?: number;
  reason: StockAdjustReason;
  note?: string;
}

export interface StockAdjustResult {
  row: StockRow;
  movement: StockMovement;
}

/** GET /shop/summary */
export interface ShopSummary {
  products: ShopProductCounts;
  /** Visible sizes of products on sale with 1 to 3 left. */
  lowStock: number;
  soldOut: number;
}
