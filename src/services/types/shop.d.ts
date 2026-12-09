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
  // Slice 5. Optional so an answer from before it still reads.
  /** The banner across the top of the shop's home page (at most 2000px wide), or null. */
  bannerUrl?: string | null;
  /** The 800px copy, for phones. */
  bannerSmallUrl?: string | null;
  /** Email the office when an order takes a size to the low mark or below (default true). */
  lowStockAlerts?: boolean;
  /** The low mark, 1 to 50 (default 3): the office's "low" call-outs use it too. */
  lowStockAt?: number;
  /** Slice 6: the school's grades in order, for "Only for certain grades". Optional so an older answer still reads. */
  grades?: string[];
  /**
   * Slice 8: the sibling price, 1 to 90 percent off every child's items but
   * the one whose items come to the most, on one order. Null: off. Optional
   * so an older answer still reads.
   */
  siblingPercent?: number | null;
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
    | 'lowStockAlerts'
    | 'lowStockAt'
    | 'siblingPercent'
  >
>;

export interface ShopCategory {
  categoryId: string;
  name: string;
  sortOrder: number;
  productCount: number;
}

// ─── Options (slice 6) ──────────────────────────────────────────────
// Shapes from planning/storefront/shop-slice-6-spec.md section 4. Every new
// field is optional here because an older answer (a server or an app build
// from before slice 6) leaves it out; `normalizeOptions` in lib/shop.ts reads
// such a product as one option "Size" made of its variants' labels.

/** One of a product's options ("Size", "Colour") and its values, in the office's order. */
export interface ProductOption {
  name: string;
  values: string[];
}

/** A product can carry "at most N per student" or "at most N per family". */
export type ShopLimitPer = 'student' | 'family';

export interface ShopImage {
  imageId: string;
  /** The large copy (longest side 1600px). */
  url: string;
  /** 480px. */
  thumbUrl: string;
  alt: string | null;
  sortOrder: number;
  /** Slice 6: the option this photo shows a value of (0-based), or null. */
  optionIndex?: number | null;
  /** And which value ("Navy"). */
  optionValue?: string | null;
}

export interface ShopVariant {
  variantId: string;
  /** Its values joined with " / " ("Youth M / Navy"), or 'One size'. */
  label: string;
  /** Slice 6: aligned with the product's options; [] for a product without options. */
  optionValues?: string[];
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
  // Slice 8. Optional so an older answer still reads.
  /** Its own staff price, when it has one. */
  staffPriceCents?: number | null;
  /** Its own, else the product's, else null (staff pay the ordinary price). */
  effectiveStaffPriceCents?: number | null;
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
  // Slice 6. Optional so an older answer still reads.
  /** [] for a product without options. */
  options?: ProductOption[];
  /** [] means every grade. */
  grades?: string[];
  limitQty?: number | null;
  limitPer?: ShopLimitPer | null;
  /** "For Grades 1 to 3 · 1 per student", ready to show; null when unlimited. */
  limitLine?: string | null;
  // Slice 7 (bundles). Optional so an older answer still reads: no `kind` is an ordinary product.
  kind?: ShopProductKind;
  /** A bundle's items, in order; [] for an ordinary product. */
  items?: BundleItem[];
  /** A bundle that costs less than its items bought on their own; null otherwise. */
  savingCents?: number | null;
  /** For an ordinary product: the bundles it is in. */
  inBundles?: BundleRef[];
  // Slice 8 (discounts). Optional so an older answer still reads.
  /** What signed-in staff pay; lower than the price. A combination can have its own. */
  staffPriceCents?: number | null;
  /** False: the sibling price and discount codes skip it (a staff price still applies). Missing means true. */
  discountable?: boolean;
}

// ─── Bundles (slice 7) ──────────────────────────────────────────────
// Shapes from planning/storefront/shop-slice-7-spec.md section 4.

/** A product of its own kind: an ordinary product, or a bundle of the school's products at one price. */
export type ShopProductKind = 'product' | 'bundle';

/** One bundle an ordinary product is in. */
export interface BundleRef {
  productId: string;
  name: string;
  status: ShopProductStatus;
}

/** One item of a bundle, as the office's catalogue sends it. */
export interface BundleItem {
  itemId: string;
  productId: string;
  name: string;
  thumbUrl: string | null;
  /** How many of it, 1 to 10. */
  quantity: number;
  /** The item's product's status. */
  status: ShopProductStatus;
  /** What the family will choose from; [] when there is nothing to choose. */
  options: ProductOption[];
  /** How many combinations can be chosen (not hidden). */
  combinations: number;
  /** "Not counted", "Youth M sold out · 3 others low", "All in stock". */
  stockLine: string;
}

/** One row of PUT /shop/products/:id/items. Without itemId it is a new one. */
export interface BundleItemInput {
  itemId?: string;
  productId: string;
  quantity: number;
}

/** PUT /shop/products/:id/items: 1 to 12 items, a product at most once. */
export interface BundleItemsInput {
  items: BundleItemInput[];
}

/** POST /shop/products/:id/status: the product, and the bundles that went back to drafts because it was archived. */
export type ShopProductStatusResult = ShopProduct & { bundlesOffSale?: string[] };

/** A family's (or the office's) choice for one item of a bundle. */
export interface BundleChoice {
  itemId: string;
  variantId: string;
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
  /** Slice 7: only bundles, or only ordinary products. */
  kind?: ShopProductKind;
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
> & {
  /** Slice 6: each one of the school's grades (400 "Choose from your school's grades."); [] for everyone. */
  grades?: string[];
  /** 1 to 99, or null. Sent with limitPer: both set or neither. */
  limitQty?: number | null;
  limitPer?: ShopLimitPer | null;
  /** Slice 8: null takes it away. Not lower than the price: 400 "The staff price must be lower than the price." */
  staffPriceCents?: number | null;
  discountable?: boolean;
};

/** One combination in PUT /shop/products/:id/variants. Without variantId it is a new one. */
export interface ShopVariantInput {
  variantId?: string;
  /** One value of each option, in the options' order; [] for a product without options. */
  optionValues: string[];
  priceCents: number | null;
  stockQty: number | null;
  hidden: boolean;
  /** Slice 8: its own staff price; null uses the product's. */
  staffPriceCents?: number | null;
}

/**
 * PUT /shop/products/:id/variants (slice 6): replaces the options and the
 * combinations. With `options: []` the product ends with one variant
 * (`variants[0]` carries its stock). A combination left out is removed, or
 * hidden if it has been ordered.
 */
export interface ShopVariantsInput {
  options: ProductOption[];
  variants: ShopVariantInput[];
}

/** PATCH /shop/products/:id/images/:imageId: tie a photo to one value, or to nothing (both null). */
export interface ShopImageTie {
  optionIndex: number | null;
  optionValue: string | null;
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
  /** Slice 6: the combination's values ([] without options). Optional so an older answer still reads. */
  optionValues?: string[];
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

/** GET /shop/summary (refused to someone holding only shop.handout). */
export interface ShopSummary {
  products: ShopProductCounts;
  /** Visible sizes of products on sale with 1 to `lowStockAt` left. */
  lowStock: number;
  soldOut: number;
  shop?: ShopLinkInfo;
  /** Orders the office hasn't started on (slice 3); optional so an older answer still reads. */
  newOrders?: number;
  /** The school's low mark (slice 5; 3 when absent). */
  lowStockAt?: number;
}

// ─── The storefront (slice 2): /api/shop/public, no sign-in needed ──
// Shapes from planning/storefront/shop-slice-2-spec.md section 4.

/** A size is in stock, low (1 to 3 left) or sold out. A number above 3 is never shown. */
export type StockState = 'in' | 'low' | 'out';

/**
 * Why this viewer can't order a product; null when they can. Slice 8 adds
 * 'families': a staff viewer, in the staff view, and a product that needs a
 * child (families-only, grade-limited or limited).
 */
export type OrderBlock = 'sign_in' | 'closed' | 'sold_out' | 'families';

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
  /**
   * Slice 4: '/parent/shop' (My orders) for a signed-in parent, otherwise
   * null. Optional so an answer from before slice 4 still reads.
   */
  ordersPath?: string | null;
  /**
   * Slice 8: signed in with a staff account of this school (a teacher or an
   * admin, in either view; a "view as" preview is nobody). Staff see staff
   * prices; for staff `name` and `email` are filled in. Optional so an older
   * answer still reads.
   */
  staff?: boolean;
  /** A staff member who also holds the parent view (says which sentence a 'families' product shows). */
  canSwitchToParent?: boolean;
}

export interface PublicVariant {
  variantId: string;
  /** 'One size' for a product without sizes; "Youth M / Navy" for a combination. */
  label: string;
  /** Slice 6: aligned with the product's options. Optional so an older answer still reads. */
  optionValues?: string[];
  priceCents: number;
  stock: StockState;
  /** 1 to 3 when low, otherwise null. */
  left: number | null;
  /** min(maxPerOrder, stock when counted); 0 when out. */
  maxQuantity: number;
  /** Slice 8, a staff viewer only: what they pay for it (its own, else the product's), or null. Absent for everyone else. */
  staffPriceCents?: number | null;
}

export interface PublicProduct {
  productId: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  images: { url: string; thumbUrl: string; alt: string | null; optionIndex?: number | null; optionValue?: string | null }[];
  hasSizes: boolean;
  /** Visible sizes, in order. */
  variants: PublicVariant[];
  priceRange: { minCents: number; maxCents: number };
  tax: { name: string; rateMilli: number } | null;
  maxPerOrder: number;
  /** 'YYYY-MM-DD' */
  orderBy: string | null;
  availabilityNote: string | null;
  /** sold_out only when every size is out. A limited or grade-limited product is 'sign_in' for a guest. */
  blocked: OrderBlock | null;
  // Slice 6. Optional so an older answer still reads.
  /** Only values that have a visible combination. */
  options?: ProductOption[];
  /** [] means every grade. */
  grades?: string[];
  /** "For Grades 1 to 3 · 1 per student"; null when unlimited. */
  limitLine?: string | null;
  // Slice 7. Optional so an older answer still reads.
  kind?: ShopProductKind;
  /** A bundle's items, in order; [] for an ordinary product. */
  items?: PublicBundleItem[];
  savingCents?: number | null;
  /** Slice 8, a staff viewer only: the staff prices over visible variants, or null when it has none. Absent for everyone else. */
  staffPriceRange?: { minCents: number; maxCents: number } | null;
}

/** One combination of a bundle's item. Stock is judged for one bundle (the item's quantity). */
export interface PublicBundleVariant {
  variantId: string;
  optionValues: string[];
  label: string;
  stock: StockState;
  left: number | null;
}

/** One item of a bundle on the storefront. */
export interface PublicBundleItem {
  itemId: string;
  productId: string;
  name: string;
  thumbUrl: string | null;
  quantity: number;
  /** Only choices that have a visible combination. */
  options: ProductOption[];
  variants: PublicBundleVariant[];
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
  /** Slice 5: the banner above the name on the home page, and its 800px copy for phones. Optional so an older answer still reads. */
  bannerUrl?: string | null;
  bannerSmallUrl?: string | null;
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
  /**
   * Slice 8: the school's sibling percent, sent only to a signed-in parent
   * with more than one child (null otherwise). Optional so an older answer
   * still reads.
   */
  siblingPercent?: number | null;
}

/**
 * Slice 6 adds NOT_FOR_GRADE ("This is for Grades 1 to 3. Noor is in Grade
 * 5."), LIMIT_REACHED ("You can order 1 per student. Noor already has one.")
 * and CHOOSE_CHILD ("Say who this is for."). The counter never gets them.
 * Slice 8 adds FAMILIES: a staff member in the staff view and a product that
 * needs a child ("Switch to your parent view to order this." or "This is for
 * families.", the server's sentence).
 */
export type QuoteProblemCode = 'GONE' | 'SOLD_OUT' | 'LIMITED' | 'SIGN_IN' | 'CLOSED' | 'NOT_FOR_GRADE' | 'LIMIT_REACHED' | 'CHOOSE_CHILD' | 'CHOOSE_ITEMS' | 'FAMILIES';

/** Slice 7: one item of a bundle's quote line. */
export interface QuotePart {
  itemId: string;
  name: string;
  /** The combination chosen ("Youth M"), or null for an item without options or not chosen yet. */
  label: string | null;
  /** The item's count times the number of bundles. */
  quantity: number;
  /** The combination chosen (or the only one), null while not chosen. */
  variantId: string | null;
  /** What is wrong with this item, in a sentence; null when nothing. */
  problem: string | null;
}

export interface QuoteProblem {
  code: QuoteProblemCode;
  message: string;
  /** LIMITED and LIMIT_REACHED: what the page should lower the quantity to, when some can still be ordered. */
  availableQuantity?: number;
}

export interface QuoteLine {
  variantId: string;
  productId: string | null;
  /** The product's name ('This item' when it is gone). */
  name: string;
  /** Null for a product without sizes; the combination ("Youth M / Navy") for one with options. */
  sizeLabel: string | null;
  thumbUrl: string | null;
  unitPriceCents: number;
  /** As asked. */
  quantity: number;
  amountCents: number;
  maxQuantity: number;
  problem: QuoteProblem | null;
  /** Slice 6: the child this line is for, as sent. Optional so an older answer still reads. */
  studentId?: string | null;
  studentName?: string | null;
  /** Slice 7: a bundle's line carries its items. Optional: no `kind` is an ordinary item. */
  kind?: 'item' | 'bundle';
  parts?: QuotePart[];
  // Slice 8. Optional so an older answer still reads. `amountCents` is what is paid for the line.
  /** What the line would have cost; null (or the same as amountCents) when nothing came off. */
  listAmountCents?: number | null;
  /** What came off it (0 when nothing did). */
  discountCents?: number;
  /** Why: "Staff price", "Sibling 10%", "WELCOME10", or two joined with " + ". */
  discountLabel?: string | null;
}

/** One reason something came off an order, with how much: "Sibling 10%", 520. */
export interface DiscountReason {
  label: string;
  cents: number;
}

/** The code a quote was asked to use, and whether it could. `message` is the server's sentence when it couldn't. */
export interface QuoteCode {
  /** As the server read it (in capitals). */
  code: string;
  applied: boolean;
  /** What it took off (0 when not applied). */
  cents: number;
  message: string | null;
}

/** POST /shop/public/:schoolSlug/quote: a cart priced from the catalogue. */
export interface ShopQuote {
  /** In the cart's order; the same size for the same child (or no child) is merged, different children stay apart. */
  lines: QuoteLine[];
  /** Lines without a problem, before tax added on top (slice 8: after every reduction). */
  subtotalCents: number;
  taxCents: number;
  taxSummary: { name: string; rateMilli: number; cents: number; included: boolean }[];
  /** What the family would pay for the lines without a problem. */
  totalCents: number;
  /** At least one line and no line has a problem. */
  canOrder: boolean;
  // Slice 8. Optional so an older answer still reads.
  /** The lines without a problem before any reduction. */
  listSubtotalCents?: number;
  /** Everything that came off. */
  discountCents?: number;
  /** One entry per reason, largest first. */
  discounts?: DiscountReason[];
  /** The code sent, or null when none was. */
  code?: QuoteCode | null;
}

export interface PlaceOrderItem {
  variantId: string;
  quantity: number;
  /** A signed-in parent's child this line is for. */
  studentId?: string | null;
  /** Slice 7, a bundle: the combination chosen for each item (one without options may be left out). */
  choices?: BundleChoice[];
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
  /** Slice 8: a discount code. When it can't be used any more: 409 CART_CHANGED with the fresh quote. */
  code?: string;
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
  /** How many of `quantity` the office has handed over (slice 3; absent from an older answer). */
  handedOver?: number;
  /** Slice 7: a bundle is one entry with its items (`parts`, only on a bundle). Optional so an older answer still reads. */
  kind?: 'item' | 'bundle';
  parts?: PublicOrderPart[];
  /** Slice 8: what it would have cost (null when nothing came off), what came off and why. `amountCents` is what was paid. */
  listAmountCents?: number | null;
  discountCents?: number;
  discountLabel?: string | null;
}

/** One item of a bundle on the family's order page. */
export interface PublicOrderPart {
  name: string;
  sizeLabel: string | null;
  quantity: number;
  handedOver: number;
  thumbUrl: string | null;
}

/** Why an order was cancelled: never paid by card, its office hold ran out, by the office, or a full refund. */
export type OrderCancelReason = 'unpaid' | 'hold_expired' | 'office' | 'refunded';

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
  cancelReason: OrderCancelReason | null;
  /** Slice 3 (optional so an older answer still reads): when it was marked ready and fully handed over. */
  readyAt?: string | null;
  handedOverAt?: string | null;
  /** The office's note to the family when it cancelled the order. */
  cancelNote?: string | null;
  /**
   * Slice 4: the request carried the token of the parent who placed it, so
   * the page offers My orders. Optional so an older answer still reads.
   */
  mine?: boolean;
  items: PublicOrderItem[];
  /** Slice 8: everything that came off, and why (one entry per reason, largest first). Optional so an older answer still reads. */
  discountCents?: number;
  discounts?: DiscountReason[];
  /** A staff member's own order (`studentName` stays null). */
  staffOrder?: boolean;
}

// ─── The office's orders (slice 3): /api/shop/orders ────────────────
// Shapes from planning/storefront/shop-slice-3-spec.md section 4.

/** Where an order the office can see stands. Whether it is paid is separate (OrderPayment). */
export type OrderStatus = 'new' | 'ready' | 'handed_over' | 'cancelled';

/** Read from the order's charge. */
export type OrderPayment = 'paid' | 'part_paid' | 'to_pay' | 'refunded' | 'part_refunded';

export interface ShopOrderRow {
  orderId: string;
  orderNumber: number;
  placedAt: string;
  status: OrderStatus;
  payment: OrderPayment;
  method: ShopPayMethod;
  fulfilment: ShopFulfilment;
  buyerName: string;
  /** No signed-in parent. */
  guest: boolean;
  /** "Noor Gr 5 · Zayd Gr 2", or the guest's "Omar Ali, Grade 5". */
  forWhom: string;
  /** "Polo navy · Youth M × 2 · Spirit hoodie · Youth L" */
  itemsSummary: string;
  /** Total quantity. */
  itemCount: number;
  handedOverCount: number;
  totalCents: number;
  balanceCents: number;
  /** Office, unpaid. */
  holdUntil: string | null;
  /** Slice 5: made at the counter by the office, or placed online. Optional so an older answer still reads (online). */
  channel?: OrderChannel;
  /** The staff name of whoever made a counter order. */
  placedBy?: string | null;
  // Slice 8. Optional so an older answer still reads.
  /** Everything that came off the order, all lines. */
  discountCents?: number;
  /** The code used, as it was (kept if the code is deleted); null for none. */
  discountCode?: string | null;
  /** A staff member's own order: it says "Staff" where it would name a student. */
  staffOrder?: boolean;
}

/** Where an order was made: by a family online, or by the office at the counter (slice 5). */
export type OrderChannel = 'online' | 'counter';

export interface OrderCounts {
  new: number;
  ready: number;
  handed_over: number;
  cancelled: number;
  all: number;
}

export interface OrderTiles {
  newOrders: number;
  readyWaiting: number;
  /** Unpaid pay-at-the-office orders that aren't cancelled. */
  toCollectCents: number;
  toCollectOrders: number;
  /** Orders placed this month (school time) that aren't cancelled. */
  soldThisMonthCents: number;
  soldThisMonthOrders: number;
}

/** GET /shop/orders. `counts` and `tiles` ignore the filters. */
export interface ShopOrderList {
  orders: ShopOrderRow[];
  /** The cursor for the next page (`before`), or null on the last. */
  next: string | null;
  counts: OrderCounts;
  tiles: OrderTiles;
}

export interface ShopOrderFilters {
  status?: OrderStatus | null;
  q?: string | null;
  before?: string | null;
  /** Slice 5: only counter orders (or only online ones). */
  channel?: OrderChannel | null;
}

export interface ShopOrderLine {
  lineId: string;
  productId: string | null;
  variantId: string | null;
  name: string;
  sizeLabel: string | null;
  thumbUrl: string | null;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  studentId: string | null;
  studentName: string | null;
  studentGrade: string | null;
  handedOver: number;
  handedOverAt: string | null;
  /** A staff name. */
  handedOverBy: string | null;
  /** Not fully handed over, order not cancelled, and the product has other sizes. */
  canSwap: boolean;
  /**
   * Slice 7: a bundle's own line (its price; quantity and handed over in
   * bundles, from its parts), and one `part` line per item under it (amount
   * 0, its own quantity, handed over on it). Optional: no `kind` is an item.
   */
  kind?: OrderLineKind;
  /** A part's bundle line. */
  parentLineId?: string | null;
  // Slice 8. Optional so an older answer still reads. `amountCents` is what is paid for the line; `unitPriceCents` stays the ordinary price.
  /** What it would have cost; null when nothing came off. A part is always null. */
  listAmountCents?: number | null;
  discountCents?: number;
  /** "Staff price", "Sibling 10%", "WELCOME10", or two joined with " + ". */
  discountLabel?: string | null;
}

/** An ordinary line, a bundle's own line, or one of its items. */
export type OrderLineKind = 'item' | 'bundle' | 'part';

export interface OrderHistoryEntry {
  kind: string;
  /** A ready sentence: "Marked ready by Sara Ahmed · family emailed". */
  text: string;
  at: string;
  by: string | null;
}

export interface OrderAbilities {
  ready: boolean;
  backToNew: boolean;
  handOver: boolean;
  cancel: boolean;
  recordPayment: boolean;
  resendReceived: boolean;
  resendReady: boolean;
  /** Whether the family can pay what is owed by card now (the school takes cards). Missing from an older server. */
  payByCard?: boolean;
}

/** GET /shop/orders/:id, and the answer to every change. */
export interface ShopOrderDetail extends ShopOrderRow {
  /** Empty (or null) for a counter order made without one: nothing is emailed to the family then. */
  buyerEmail: string | null;
  buyerPhone: string | null;
  /** The guest's student. */
  studentName: string | null;
  studentGrade: string | null;
  /** The family's. */
  note: string | null;
  officeNote: string | null;
  pickupNote: string | null;
  subtotalCents: number;
  taxCents: number;
  taxSummary: { name: string; rateMilli: number; cents: number; included: boolean }[];
  amountPaidCents: number;
  amountRefundedCents: number;
  card: { brand: string | null; last4: string | null } | null;
  /** For "Open payment"; null once the charge is gone. */
  chargeId: string | null;
  /** The family's page, '/pay/<token>'. */
  orderPath: string;
  readyAt: string | null;
  handedOverAt: string | null;
  cancelledAt: string | null;
  cancelReason: 'hold_expired' | 'office' | 'refunded' | null;
  cancelNote: string | null;
  lines: ShopOrderLine[];
  /** Newest last. */
  history: OrderHistoryEntry[];
  can: OrderAbilities;
  /** Slice 8: what came off, one entry per reason, largest first. Optional so an older answer still reads. */
  discounts?: DiscountReason[];
}

/** PUT /shop/orders/:id/handed-over: some lines' handed-over counts, or all that remain. */
export type HandOverInput = { lines: { lineId: string; handedOver: number }[] } | { all: true };

export interface SwapOption {
  variantId: string;
  label: string;
  /** Slice 6: the combination's values. Optional so an older answer still reads. */
  optionValues?: string[];
  stock: StockState;
  left: number | null;
  samePrice: boolean;
}

export type OfficePaymentKind = 'cash' | 'cheque' | 'other';

/** POST /shop/orders/:id/payment. `amountCents` defaults to what is still owed. */
export interface OrderPaymentInput {
  kind: OfficePaymentKind;
  amountCents?: number;
  note?: string;
}

/** POST /shop/orders/:id/cancel. Both ticks default to true on the server. */
export interface CancelOrderInput {
  note?: string;
  restock?: boolean;
  notify?: boolean;
}

export type ResendKind = 'received' | 'ready';

export interface PackingSlip {
  orderId: string;
  orderNumber: number;
  placedAt: string;
  buyerName: string;
  forWhom: string;
  grade: string | null;
  fulfilment: ShopFulfilment;
  payment: OrderPayment;
  balanceCents: number;
  note: string | null;
  lines: PackingSlipLine[];
  /**
   * Slice 8, not in the spec's contract (the web reads them when the server
   * sends them): what came off the order, its code, and whether it is a
   * staff member's own order.
   */
  discountCents?: number;
  discountCode?: string | null;
  staffOrder?: boolean;
}

export interface PackingSlipLine {
  name: string;
  sizeLabel: string | null;
  quantity: number;
  handedOver: number;
  studentName: string | null;
  // Slice 7. Optional so an older answer still reads; a part follows its bundle.
  kind?: OrderLineKind;
  parentLineId?: string | null;
  /** Sent when the server has it, so a part can name its bundle's line. */
  lineId?: string;
}

/** GET /shop/orders/slips: sorted by grade, then student, then order number. */
export interface PackingSlips {
  shopName: string;
  schoolName: string;
  slips: PackingSlip[];
}

export interface ItemTotal {
  productId: string | null;
  variantId: string | null;
  name: string;
  sizeLabel: string | null;
  ordered: number;
  handedOver: number;
  toHandOver: number;
  amountCents: number;
}

/** GET /shop/reports/items: 'YYYY-MM-DD', school time. */
export interface ItemTotals {
  from: string;
  to: string;
  items: ItemTotal[];
  totals: { ordered: number; handedOver: number; toHandOver: number; amountCents: number };
  /** Slice 7: bundles sold, apart from the items (whose parts count under their own products). */
  bundles?: BundleTotal[];
}

export interface BundleTotal {
  productId: string | null;
  name: string;
  ordered: number;
  amountCents: number;
}

/** GET /shop/settings/qr (404 for a school without a link name). */
export interface ShopQr {
  svg: string;
  url: string;
}

// ─── Office extras (slice 5) ────────────────────────────────────────
// Shapes from planning/storefront/shop-slice-5-spec.md section 4.

/** One item of an order waiting to be handed out. No prices: a hand-out person never sees them. */
export interface HandoutLine {
  lineId: string;
  name: string;
  sizeLabel: string | null;
  thumbUrl: string | null;
  quantity: number;
  handedOver: number;
  studentName: string | null;
  studentGrade: string | null;
  /** Slice 7, as on the office's order lines. */
  kind?: OrderLineKind;
  parentLineId?: string | null;
}

/**
 * An order as the Hand out screen sees it (shop.handout or shop): who it's
 * for, how they get it and its items. Never the buyer's email or phone,
 * prices, totals or notes.
 */
export interface HandoutOrder {
  orderId: string;
  orderNumber: number;
  placedAt: string;
  status: 'new' | 'ready' | 'handed_over';
  fulfilment: ShopFulfilment;
  /** "Noor Haddad" or "Noor · Zayd", or the typed student's name. */
  forWhom: string;
  /** Every grade on the order, for the filter and the label. */
  grades: string[];
  /** False: nothing may be ticked on this screen (409 NOT_PAID). */
  paid: boolean;
  itemCount: number;
  handedOverCount: number;
  lines: HandoutLine[];
}

/** GET /shop/handout/orders: New and Ready orders not fully handed over, newest first, up to 200. */
export interface HandoutList {
  orders: HandoutOrder[];
  /** The grades that have an order waiting. */
  grades: string[];
}

export interface HandoutFilters {
  grade?: string | null;
  fulfilment?: ShopFulfilment | null;
  q?: string | null;
}

/** GET /shop/orders/:id/pay-link: the family's order page, to pay by card on their own phone. */
export interface OrderPayLink {
  url: string;
  svg: string;
}

/** A guardian offered as the buyer when the office picks a student. */
export interface CounterGuardian {
  name: string;
  email: string | null;
}

/** GET /shop/counter/people?q: this year's students matching a name, with their guardians. */
export interface CounterStudent {
  studentId: string;
  name: string;
  grade: string | null;
  guardians: CounterGuardian[];
}

export interface CounterPeople {
  /** Up to 10. */
  students: CounterStudent[];
}

export type CounterHandover = 'now' | 'pickup' | 'send_home';

export type CounterPayment =
  | { method: OfficePaymentKind; amountCents?: number; note?: string | null }
  | { method: 'card_link' }
  | { method: 'later' };

/** POST /shop/orders: an order the office makes at the counter (201 ShopOrderDetail, 200 for a clientKey used already). */
export interface CounterOrder {
  /** A UUID per attempt. */
  clientKey: string;
  items: { variantId: string; quantity: number; studentId?: string | null; choices?: BundleChoice[] }[];
  buyer: { name: string; email?: string | null; phone?: string | null };
  /** Typed, when no studentId is given on the lines. */
  student?: { name: string; grade?: string | null } | null;
  handover: CounterHandover;
  payment: CounterPayment;
  /** The office's note on the order. */
  note?: string | null;
  expectedTotalCents: number;
  /** Slice 8: a discount code (refused with 409 CART_CHANGED and the fresh quote when it can't be used). */
  code?: string;
  /** Slice 8: a staff member standing there pays the staff prices. */
  staffPrice?: boolean;
}

/** Slice 8: what the counter's quote takes besides the items. */
export interface CounterQuoteOptions {
  code?: string | null;
  staffPrice?: boolean;
}

// ─── Discount codes (slice 8): /api/shop/discounts ──────────────────
// Shapes from planning/storefront/shop-slice-8-spec.md section 4.1.

export type DiscountKind = 'percent' | 'amount';

/** Where a code stands: on, turned off, before its first day, after its last, or every use taken. */
export type DiscountState = 'on' | 'off' | 'not_started' | 'ended' | 'used_up';

/** POST /shop/discounts (PATCH takes any of these). */
export interface DiscountCodeInput {
  /** 3 to 20 of A–Z, 0–9 and hyphens, typed in any case (stored in capitals). */
  code: string;
  kind: DiscountKind;
  /** 1 to 100, for kind 'percent'. */
  percent?: number | null;
  /** From 50, for kind 'amount'. */
  amountCents?: number | null;
  /** [] or missing: everything that can be discounted. */
  productIds?: string[];
  /** 'YYYY-MM-DD', school time. */
  startsOn?: string | null;
  endsOn?: string | null;
  /** Counted on the discountable lines after staff and sibling reductions. */
  minSubtotalCents?: number | null;
  maxUses?: number | null;
  /** Needs a signed-in parent. */
  oncePerFamily?: boolean;
  active?: boolean;
  /** For the office only. */
  note?: string | null;
}

export interface DiscountCode extends Required<DiscountCodeInput> {
  codeId: string;
  /** Orders that aren't cancelled. */
  uses: number;
  state: DiscountState;
  /** "10% off everything", "$5.00 off 2 products, on orders of $50.00 or more". */
  summary: string;
  /** The chosen products still in the shop, with their names. */
  products: { productId: string; name: string }[];
  createdAt: string;
  /** Never used: it can be deleted (otherwise only turned off). Optional so an answer without it falls back to `uses`. */
  canDelete?: boolean;
}

/** GET /shop/discounts: newest first. */
export interface DiscountCodeList {
  codes: DiscountCode[];
}

/** One order a code was used on. */
export interface DiscountCodeOrder {
  orderId: string;
  orderNumber: number;
  placedAt: string;
  buyerName: string;
  discountCents: number;
  status: OrderStatus;
}

/** GET /shop/discounts/:id/orders: newest first, cancelled ones too (each with its status). */
export interface DiscountCodeOrders {
  orders: DiscountCodeOrder[];
}

// ─── The families' side (slice 4): /api/parent-portal/shop ──────────
// Shapes from planning/storefront/shop-slice-4-spec.md section 3.1.

/** One order the parent placed while signed in, at their school, in the server's Stripe mode. */
export interface ParentOrder {
  orderNumber: number;
  placedAt: string;
  /** A card order not paid yet is listed too (awaiting_payment). */
  status: ShopOrderStatus;
  payment: OrderPayment;
  method: ShopPayMethod;
  fulfilment: ShopFulfilment;
  /** "Polo shirt, navy · Youth M × 2 · Spirit hoodie · Youth L" */
  itemsSummary: string;
  /** Total quantity. */
  itemCount: number;
  /** The children's first names, "Noor · Zayd"; null when no line names a child. */
  forWhom: string | null;
  /** The first item's photo. */
  thumbUrl: string | null;
  totalCents: number;
  balanceCents: number;
  /** awaiting_payment: when the items stop being held. */
  payBy: string | null;
  /** Office, unpaid, not cancelled. */
  holdUntil: string | null;
  /** A never-paid card order is not listed, so 'unpaid' never comes. */
  cancelReason: 'hold_expired' | 'office' | 'refunded' | null;
  /** The family's order page, '/pay/<token>'. */
  orderPath: string;
  /** For the app's own order screen. */
  token: string;
}

/** GET /parent-portal/shop: the parent's Shop entry, the shop's card and My orders. */
export interface ParentShop {
  /** The shop is open, or this parent has an order listed: the menu shows Shop. */
  show: boolean;
  open: boolean;
  canTakeOrders: boolean;
  /** The shop's display name. */
  name: string;
  intro: string | null;
  closedMessage: string | null;
  schoolSlug: string | null;
  /** '/<slug>/shop'; null when the school has no link name. */
  shopPath: string | null;
  /** Newest first, up to 50. */
  orders: ParentOrder[];
}
