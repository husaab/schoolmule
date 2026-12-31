import apiClient, { ApiError, handleSessionFailure } from "./apiClient";
import { refusalText } from "@/lib/readOnly";
import { useSchoolYearStore } from "@/store/useSchoolYearStore";
import { BANNER_UPLOAD_FAILED, PHOTO_TOO_BIG, PHOTO_UPLOAD_FAILED } from "@/lib/shop";
import type { ApiEnvelope } from "./types/finance";
import type {
  BundleItemsInput,
  DiscountCode,
  DiscountCodeInput,
  DiscountCodeList,
  DiscountCodeOrders,
  ShopCategory,
  ShopImageTie,
  ShopProduct,
  ShopProductFilters,
  ShopProductKind,
  ShopProductList,
  ShopProductPatch,
  ShopProductStatus,
  ShopProductStatusResult,
  ShopSettings,
  ShopSettingsInput,
  ShopSummary,
  ShopVariantsInput,
  StockAdjustInput,
  StockAdjustResult,
  StockMovement,
  StockRow,
} from "./types/shop";

// School Shop API (shop permission): settings, categories, products, their
// sizes and photos, and stock. Every answer is the usual { status, data }.
// Everything here is plain fetch through apiClient except
// uploadShopProductImage at the bottom, the one browser-only call (the app
// replaces just that function).
const BASE = "/shop";
const id = (value: string) => encodeURIComponent(value);

// ─── Settings ───────────────────────────────────────────────────────

/** The shop's settings, or its defaults when the school has never saved them. */
export const getShopSettings = () =>
  apiClient<ApiEnvelope<ShopSettings>>(`${BASE}/settings`);

export const updateShopSettings = (body: ShopSettingsInput) =>
  apiClient<ApiEnvelope<ShopSettings>>(`${BASE}/settings`, { method: "PUT", body });

/** Takes the banner away (its files are removed). Answers with the settings. */
export const deleteShopBanner = () =>
  apiClient<ApiEnvelope<ShopSettings>>(`${BASE}/settings/banner`, { method: "DELETE" });

// ─── Categories (each change answers with the whole list, in order) ──

export const listShopCategories = () =>
  apiClient<ApiEnvelope<ShopCategory[]>>(`${BASE}/categories`);

export const createShopCategory = (name: string) =>
  apiClient<ApiEnvelope<ShopCategory[]>>(`${BASE}/categories`, { method: "POST", body: { name } });

export const renameShopCategory = (categoryId: string, name: string) =>
  apiClient<ApiEnvelope<ShopCategory[]>>(`${BASE}/categories/${id(categoryId)}`, { method: "PATCH", body: { name } });

/** Its products keep going, without a category. */
export const deleteShopCategory = (categoryId: string) =>
  apiClient<ApiEnvelope<ShopCategory[]>>(`${BASE}/categories/${id(categoryId)}`, { method: "DELETE" });

export const reorderShopCategories = (categoryIds: string[]) =>
  apiClient<ApiEnvelope<ShopCategory[]>>(`${BASE}/categories/order`, { method: "PUT", body: { categoryIds } });

// ─── Products ───────────────────────────────────────────────────────

/** Ordered by sortOrder, then name. The counts ignore the filters. */
export const listShopProducts = (filters: ShopProductFilters = {}) => {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (filters.kind) params.set("kind", filters.kind);
  const qs = params.toString();
  return apiClient<ApiEnvelope<ShopProductList>>(`${BASE}/products${qs ? `?${qs}` : ""}`);
};

/**
 * A draft with one "One size" variant, placed last. Slice 7: `kind: 'bundle'`
 * makes a bundle (no items yet); a product's kind never changes afterwards.
 */
export const createShopProduct = (name: string, kind: ShopProductKind = "product") =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products`, { method: "POST", body: kind === "bundle" ? { name, kind } : { name } });

export const getShopProduct = (productId: string) =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products/${id(productId)}`);

/** Refused with 400 WOULD_BREAK_SALE when it would leave a product on sale with a problem. */
export const updateShopProduct = (productId: string, body: ShopProductPatch) =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products/${id(productId)}`, { method: "PATCH", body });

/**
 * Replaces the product's options and combinations (slice 6's body: options
 * and each combination's values). Rows without a variantId are new; one left
 * out is removed, or hidden if it has been ordered.
 */
export const saveShopVariants = (productId: string, body: ShopVariantsInput) =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products/${id(productId)}/variants`, { method: "PUT", body });

/**
 * Replaces a bundle's items (slice 7): 1 to 12, a product at most once, no
 * bundles, nothing archived. 409 NOT_A_BUNDLE for an ordinary product; 400
 * with the sentence ("A bundle can't contain another bundle.").
 */
export const saveBundleItems = (productId: string, body: BundleItemsInput) =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products/${id(productId)}/items`, { method: "PUT", body });

/**
 * Put on sale (400 NOT_READY with data.problems when it can't), take off sale,
 * archive, restore. Archiving a product in bundles on sale takes them back to
 * drafts; the answer names them (`bundlesOffSale`, slice 7).
 */
export const setShopProductStatus = (productId: string, status: ShopProductStatus) =>
  apiClient<ApiEnvelope<ShopProductStatusResult>>(`${BASE}/products/${id(productId)}/status`, { method: "POST", body: { status } });

/** A new draft, "Copy of …", with the same details and sizes (a bundle's items too). Photos and stock are not copied. */
export const duplicateShopProduct = (productId: string) =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products/${id(productId)}/duplicate`, { method: "POST" });

/** Refused with 409 HAS_ORDERS for a product that has been ordered, and 409 IN_A_BUNDLE for one in a bundle. */
export const deleteShopProduct = (productId: string) =>
  apiClient<ApiEnvelope<{ deleted: true }>>(`${BASE}/products/${id(productId)}`, { method: "DELETE" });

export const reorderShopProducts = (productIds: string[]) =>
  apiClient<ApiEnvelope<ShopProductList>>(`${BASE}/products/order`, { method: "PUT", body: { productIds } });

// ─── Photos (each change answers with the whole product) ────────────

export const updateShopProductImage = (productId: string, imageId: string, alt: string | null) =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products/${id(productId)}/images/${id(imageId)}`, { method: "PATCH", body: { alt } });

/** Ties a photo to one value of one option ("this is the Navy one"), or to nothing (both null). Slice 6. */
export const tieShopProductImage = (productId: string, imageId: string, tie: ShopImageTie) =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products/${id(productId)}/images/${id(imageId)}`, { method: "PATCH", body: tie });

export const deleteShopProductImage = (productId: string, imageId: string) =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products/${id(productId)}/images/${id(imageId)}`, { method: "DELETE" });

export const reorderShopProductImages = (productId: string, imageIds: string[]) =>
  apiClient<ApiEnvelope<ShopProduct>>(`${BASE}/products/${id(productId)}/images/order`, { method: "PUT", body: { imageIds } });

// ─── Stock ──────────────────────────────────────────────────────────

/** Every size (combination) of the products that aren't archived, in product order then size order. */
export const listShopStock = () =>
  apiClient<ApiEnvelope<StockRow[]>>(`${BASE}/stock`);

/** Refused with 409 when it would take stock below zero. */
export const adjustShopStock = (body: StockAdjustInput) =>
  apiClient<ApiEnvelope<StockAdjustResult>>(`${BASE}/stock/adjust`, { method: "POST", body });

/** Newest first, up to 50. */
export const getShopStockHistory = (variantId: string) =>
  apiClient<ApiEnvelope<StockMovement[]>>(`${BASE}/stock/${id(variantId)}/history`);

export const getShopSummary = () =>
  apiClient<ApiEnvelope<ShopSummary>>(`${BASE}/summary`);

// ─── Discount codes (slice 8) ───────────────────────────────────────

/** The school's codes, newest first. */
export const listDiscountCodes = () =>
  apiClient<ApiEnvelope<DiscountCodeList>>(`${BASE}/discounts`);

/** 201 with the code. 409 CODE_EXISTS "You already have a code called WELCOME10."; 400 with the field's sentence. */
export const createDiscountCode = (body: DiscountCodeInput) =>
  apiClient<ApiEnvelope<DiscountCode>>(`${BASE}/discounts`, { method: "POST", body });

/** Any of the input's fields (`active` turns it off or on). */
export const updateDiscountCode = (codeId: string, body: Partial<DiscountCodeInput>) =>
  apiClient<ApiEnvelope<DiscountCode>>(`${BASE}/discounts/${id(codeId)}`, { method: "PATCH", body });

/** Only a code never used: 409 USED "This code has been used, so it can only be turned off." */
export const deleteDiscountCode = (codeId: string) =>
  apiClient<ApiEnvelope<{ deleted: true }>>(`${BASE}/discounts/${id(codeId)}`, { method: "DELETE" });

/** The orders a code was used on. */
export const getDiscountCodeOrders = (codeId: string) =>
  apiClient<ApiEnvelope<DiscountCodeOrders>>(`${BASE}/discounts/${id(codeId)}/orders`);

// ─── The browser-only calls: uploading a photo or the banner ────────
//
// One file per request, multipart field `image` (a photo may add a text field
// `alt`). XMLHttpRequest rather than fetch, because only it reports how far
// the upload has got. Same headers and the same ApiError as apiClient. The app
// replaces these two functions (its files are RNFile descriptors, not File).

export interface PhotoUploadOptions {
  alt?: string;
  /** 0 to 1 while the file goes up; the server then makes its copies. */
  onProgress?: (fraction: number) => void;
}

function uploadImage<T>(path: string, form: FormData, onProgress: ((fraction: number) => void) | undefined, failed: string): Promise<ApiEnvelope<T>> {
  const token = typeof window === "undefined" ? null : localStorage.getItem("auth_token");
  const yearId = typeof window === "undefined" ? null : useSchoolYearStore.getState().selectedYearId;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${process.env.NEXT_PUBLIC_BASE_URL}${path}`);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    if (yearId) xhr.setRequestHeader("X-School-Year", yearId);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress?.(Math.min(1, e.loaded / e.total));
    };
    xhr.onload = () => {
      let body: { status?: string; message?: string; code?: string | null; data?: unknown } | null = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // A proxy that refuses a large body answers with HTML, or nothing.
      }
      if (xhr.status >= 200 && xhr.status < 300 && body) {
        resolve(body as ApiEnvelope<T>);
        return;
      }
      const fallback = xhr.status === 413 ? PHOTO_TOO_BIG : failed;
      void handleSessionFailure(xhr.status, body, token).finally(() =>
        reject(new ApiError(refusalText(xhr.status, body) || fallback, { status: xhr.status, code: body?.code ?? null, data: body?.data ?? null })),
      );
    };
    xhr.onerror = () => reject(new ApiError(failed, { status: 0 }));
    xhr.send(form);
  });
}

export function uploadShopProductImage(
  productId: string,
  file: File,
  { alt, onProgress }: PhotoUploadOptions = {},
): Promise<ApiEnvelope<ShopProduct>> {
  const form = new FormData();
  form.append("image", file);
  if (alt && alt.trim()) form.append("alt", alt.trim());
  return uploadImage<ShopProduct>(`${BASE}/products/${id(productId)}/images`, form, onProgress, PHOTO_UPLOAD_FAILED);
}

/** The shop's banner (slice 5): replaces the old one, whose files are removed. Answers with the settings. */
export function uploadShopBanner(file: File, { onProgress }: Pick<PhotoUploadOptions, "onProgress"> = {}): Promise<ApiEnvelope<ShopSettings>> {
  const form = new FormData();
  form.append("image", file);
  return uploadImage<ShopSettings>(`${BASE}/settings/banner`, form, onProgress, BANNER_UPLOAD_FAILED);
}
