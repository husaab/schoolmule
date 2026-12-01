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
  /** Families can see the shop and order. Opening is refused (409 CANT_OPEN) while it can't work. */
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
  /** The shop's public page: '/<school-slug>/shop'; null for a school without a link name. */
  shopPath: string | null;
  /** Products on sale now (opening needs at least one). */
  productsOnSale: number;
}

/**
 * PUT /shop/settings: any of the writable fields. Opening when it can't:
 * 409 CANT_OPEN with `data.problems`. Turning off paying at the office while
 * open with no cards: 409 NO_WAY_TO_PAY.
 */
export type ShopSettingsInput = Partial<
  Pick<
    ShopSettings,
    | 'isOpen'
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

/** Where the shop lives, for the office's quick links. A product's page is `<path>/<productId>`. */
export interface ShopLinkInfo {
  /** '/<school-slug>/shop'; null for a school without a link name. */
  path: string | null;
  open: boolean;
}

/** GET /shop/products and PUT /shop/products/order. */
export interface ShopProductList {
  products: ShopProduct[];
  /** Ignore the filters. */
  counts: ShopProductCounts;
  /** Optional so an answer from before slice 2 still reads. */
  shop?: ShopLinkInfo;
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
  shop?: ShopLinkInfo;
}

// ─── The storefront (slice 2): /api/shop/public, no sign-in needed ──
// Shapes from planning/storefront/shop-slice-2-spec.md section 4.

/** A size is in stock, low (1 to 3 left) or sold out. A number above 3 is never shown. */
export type StockState = 'in' | 'low' | 'out';

/** Why this viewer can't order a product; null when they can. */
export type OrderBlock = 'sign_in' | 'closed' | 'sold_out';

export type ShopFulfilment = 'pickup' | 'send_home';
export type ShopPayMethod = 'card' | 'office';

export interface PublicShopChild {
  studentId: string;
  name: string;
  grade: string | null;
}

/** Who the server thinks is looking: a signed-in parent of this school, or a guest. */
export interface PublicShopViewer {
  signedIn: boolean;
  name: string | null;
  email: string | null;
  children: PublicShopChild[];
}

export interface PublicVariant {
  variantId: string;
  /** 'One size' for a product without sizes. */
  label: string;
  priceCents: number;
  stock: StockState;
  /** 1 to 3 when low, otherwise null. */
  left: number | null;
  /** min(maxPerOrder, stock when counted); 0 when out. */
  maxQuantity: number;
}

export interface PublicProduct {
  productId: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  images: { url: string; thumbUrl: string; alt: string | null }[];
  hasSizes: boolean;
  /** Visible sizes, in order. */
  variants: PublicVariant[];
  priceRange: { minCents: number; maxCents: number };
  tax: { name: string; rateMilli: number } | null;
  maxPerOrder: number;
  /** 'YYYY-MM-DD' */
  orderBy: string | null;
  availabilityNote: string | null;
  /** sold_out only when every size is out. */
  blocked: OrderBlock | null;
}

/** GET /shop/public/:schoolSlug (404 "School not found" for an unknown slug). */
export interface PublicShop {
  open: boolean;
  /**
   * Staff of this school with the shop permission looking at their closed
   * shop: the products are there, `open` stays false, ordering stays off.
   */
  preview: boolean;
  schoolName: string;
  schoolSlug: string;
  /** The shop's display name. */
  name: string;
  intro: string | null;
  /** Shown when !open. */
  closedMessage: string | null;
  viewer: PublicShopViewer;
  whoCanOrder: ShopWhoCanOrder;
  fulfilment: { pickup: boolean; sendHome: boolean; pickupNote: string | null };
  paying: { card: boolean; office: boolean; holdDays: number; testMode: boolean };
  /** Open, and at least one way to pay. */
  canTakeOrders: boolean;
  taxMode: TaxMode;
  /** Only those with a product shown, in the office's order. */
  categories: { categoryId: string; name: string }[];
  /** In the office's order; [] when closed (unless a staff preview). */
  products: PublicProduct[];
}

export type QuoteProblemCode = 'GONE' | 'SOLD_OUT' | 'LIMITED' | 'SIGN_IN' | 'CLOSED';

export interface QuoteProblem {
  code: QuoteProblemCode;
  message: string;
  /** LIMITED: what the page should lower the quantity to. */
  availableQuantity?: number;
}

export interface QuoteLine {
  variantId: string;
  productId: string | null;
  /** The product's name ('This item' when it is gone). */
  name: string;
  /** Null for a product without sizes. */
  sizeLabel: string | null;
  thumbUrl: string | null;
  unitPriceCents: number;
  /** As asked. */
  quantity: number;
  amountCents: number;
  maxQuantity: number;
  problem: QuoteProblem | null;
}

/** POST /shop/public/:schoolSlug/quote: a cart priced from the catalogue. */
export interface ShopQuote {
  /** In the cart's order; the same size twice is merged. */
  lines: QuoteLine[];
  /** Lines without a problem, before tax added on top. */
  subtotalCents: number;
  taxCents: number;
  taxSummary: { name: string; rateMilli: number; cents: number; included: boolean }[];
  /** What the family would pay for the lines without a problem. */
  totalCents: number;
  /** At least one line and no line has a problem. */
  canOrder: boolean;
}

export interface PlaceOrderItem {
  variantId: string;
  quantity: number;
  /** A signed-in parent's child this line is for. */
  studentId?: string | null;
}

/** POST /shop/public/:schoolSlug/orders */
export interface PlaceOrder {
  /** A UUID the page makes once per attempt at an order. */
  clientKey: string;
  items: PlaceOrderItem[];
  buyer: { name: string; email: string; phone?: string | null };
  /** A guest's student; ignored for a signed-in parent. */
  student?: { name: string; grade?: string | null };
  fulfilment: ShopFulfilment;
  method: ShopPayMethod;
  note?: string | null;
  expectedTotalCents: number;
  /** Card only; default hosted. */
  ui?: 'embedded' | 'hosted';
  /** The honeypot field forms use; always empty from a person. */
  website?: string;
}

/** 201 (or 200 when `clientKey` was already used). */
export interface PlacedOrder {
  orderNumber: number;
  token: string;
  /** '/pay/<token>' */
  payPath: string;
  method: ShopPayMethod;
  /** Card; null for office, or when Checkout couldn't be opened just now (the pay page tries again). */
  payment: { clientSecret: string | null; stripeAccountId: string | null; url: string | null } | null;
}

export type ShopOrderStatus = 'awaiting_payment' | 'new' | 'ready' | 'handed_over' | 'cancelled';

export interface PublicOrderItem {
  name: string;
  sizeLabel: string | null;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  thumbUrl: string | null;
  studentName: string | null;
}

/** The order on the family's own page (/pay/<token>); null for forms and requests. */
export interface PublicOrder {
  orderNumber: number;
  status: ShopOrderStatus;
  placedAt: string;
  shopName: string;
  /** '/<slug>/shop' */
  shopPath: string;
  method: ShopPayMethod;
  fulfilment: ShopFulfilment;
  /** When fulfilment is pickup. */
  pickupNote: string | null;
  buyerName: string;
  /** The guest's student, or the one child every line is for. */
  studentName: string | null;
  /** awaiting_payment */
  payBy: string | null;
  /** office, unpaid */
  holdUntil: string | null;
  cancelReason: 'unpaid' | null;
  items: PublicOrderItem[];
}
