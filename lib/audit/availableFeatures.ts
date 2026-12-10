// Shopify's own Theme Store "optional features" checklist (the merchant-
// facing feature-selection list), as a fixed catalog independent of the
// EnhancementPoint collection's own category/adoption-tier organization.
// Detection is NOT new code: it reuses whichever EnhancementPoint(s)
// already cover a given feature — `pointIds` names them, and this run's
// AuditRun.enhancementDetections' `detected` boolean (OR'd across every
// listed pointId) decides the status shown for it. An empty `pointIds`
// means no detector exists for that exact feature yet — shown as "not yet
// checked", never silently omitted or guessed at, and never shown as
// "not detected" (which would claim a real check ran and failed).
//
// Mappings here are deliberately conservative: a feature only lists a
// pointId when the two titles genuinely describe the same capability, not
// merely a related one — see each item's `note` for anything approximate.
// New, unmapped features get a real EnhancementPoint + detector in a later
// pass rather than a guessed pattern now.

import { LIVE_CHECKABLE } from "./liveFeatures";

export type AvailableFeature = {
  id: string;
  label: string;
  category: string;
  pointIds: string[];
  note?: string;
};

export const AVAILABLE_FEATURES: AvailableFeature[] = [
  // --- Cart & merchandising ---
  { id: "pre-order", label: "Pre-order", category: "Cart & merchandising", pointIds: [] },
  { id: "cart-notes", label: "Cart notes", category: "Cart & merchandising", pointIds: [] },
  { id: "gift-wrapping", label: "Gift wrapping", category: "Cart & merchandising", pointIds: ["FEATURE-GIFT-WRAP"] },
  { id: "in-store-pickups", label: "In-store pickups", category: "Cart & merchandising", pointIds: ["TREND-DISCOVERY-007"] },
  { id: "quick-buy", label: "Quick buy", category: "Cart & merchandising", pointIds: ["TREND-DISCOVERY-008"] },
  { id: "sign-in-with-shop", label: "Sign in with Shop", category: "Cart & merchandising", pointIds: [] },
  { id: "slide-out-cart", label: "Slide-out cart", category: "Cart & merchandising", pointIds: ["TREND-CART-001"] },
  {
    id: "sticky-cart",
    label: "Sticky cart",
    category: "Cart & merchandising",
    pointIds: ["TREND-CUSTOM-004"],
    note: "Detector covers sticky headers/bars/add-to-cart together, not sticky-cart specifically.",
  },
  {
    id: "cross-selling",
    label: "Cross-selling",
    category: "Cart & merchandising",
    pointIds: ["TREND-MERCH-001"],
    note: "Detector covers recommendations + recently viewed together.",
  },
  { id: "quick-view", label: "Quick view", category: "Cart & merchandising", pointIds: ["TREND-DISCOVERY-008"] },
  { id: "recently-viewed", label: "Recently viewed", category: "Cart & merchandising", pointIds: ["TREND-MERCH-001"] },
  { id: "recommended-products", label: "Recommended products", category: "Cart & merchandising", pointIds: ["TREND-MERCH-001"] },
  { id: "stock-counter", label: "Stock counter", category: "Cart & merchandising", pointIds: ["TREND-MERCH-004"] },
  { id: "quantity-pricing", label: "Quantity pricing (Shopify Plus)", category: "Cart & merchandising", pointIds: ["TREND-PLATFORM-003"] },
  { id: "quick-order-list", label: "Quick order list", category: "Cart & merchandising", pointIds: ["TREND-PLATFORM-004"] },
  { id: "back-in-stock-alert", label: "Back-in-stock alert", category: "Cart & merchandising", pointIds: ["TREND-MERCH-004"] },

  // --- Content & promotion ---
  { id: "customizable-contact-form", label: "Customizable contact form", category: "Content & promotion", pointIds: ["NATIVE-PLATFORM-001"] },
  {
    id: "blogs",
    label: "Blogs",
    category: "Content & promotion",
    pointIds: [],
    note: "Blog template structure is checked separately as a static Theme Store Compliance rule, not here.",
  },
  { id: "countdown-timer", label: "Countdown timer", category: "Content & promotion", pointIds: ["TREND-MERCH-003"] },
  { id: "in-menu-promos", label: "In-menu promos", category: "Content & promotion", pointIds: [] },
  { id: "press-coverage", label: "Press coverage", category: "Content & promotion", pointIds: [] },
  { id: "product-badges", label: "Product badges", category: "Content & promotion", pointIds: ["TREND-MERCH-010"] },
  {
    id: "promo-banners",
    label: "Promo banners",
    category: "Content & promotion",
    pointIds: ["TREND-MERCH-002"],
    note: "Mapped to the announcement-bar detector — the closest existing match, not an exact one.",
  },
  { id: "promo-popups", label: "Promo popups", category: "Content & promotion", pointIds: [] },
  { id: "promo-tiles", label: "Promo tiles", category: "Content & promotion", pointIds: [] },

  // --- Trust & localization ---
  { id: "age-verifier", label: "Age verifier", category: "Trust & localization", pointIds: ["TREND-TRUST-002"] },
  {
    id: "faq-page",
    label: "FAQ page",
    category: "Trust & localization",
    pointIds: ["TREND-CUSTOM-006"],
    note: "Mapped to the accordion/collapsible-content detector — FAQ pages typically use this pattern.",
  },
  {
    id: "trust-badges",
    label: "Trust badges",
    category: "Trust & localization",
    pointIds: ["TREND-TRUST-005"],
    note: "Detector only covers payment-method icons specifically, a narrower thing than trust badges generally.",
  },
  { id: "eu-translations", label: "EU translations (EN, FR, IT, DE, ES)", category: "Trust & localization", pointIds: ["TREND-I18N-001"] },
  { id: "right-to-left", label: "Right-to-left", category: "Trust & localization", pointIds: ["TREND-I18N-003"] },

  // --- Media ---
  {
    id: "high-resolution-images",
    label: "High-resolution images",
    category: "Media",
    pointIds: [],
    note: "Checked separately via a live per-image resolution check, not this system.",
  },
  {
    id: "image-galleries",
    label: "Image galleries",
    category: "Media",
    pointIds: ["TREND-MEDIA-001"],
    note: "Detector covers video/3D media in galleries, not plain image galleries specifically.",
  },
  { id: "image-hotspot", label: "Image hotspot", category: "Media", pointIds: [] },
  { id: "image-rollover", label: "Image rollover", category: "Media", pointIds: [] },
  { id: "image-zoom", label: "Image zoom", category: "Media", pointIds: [] },
  { id: "before-after-image-slider", label: "Before/after image slider", category: "Media", pointIds: ["TREND-MEDIA-003"] },
  { id: "lookbooks", label: "Lookbooks", category: "Media", pointIds: ["FEATURE-LOOKBOOK"] },
  { id: "slideshow", label: "Slideshow", category: "Media", pointIds: [] },

  // --- Product page ---
  { id: "color-swatches", label: "Color swatches", category: "Product page", pointIds: ["TREND-DISCOVERY-001"] },
  { id: "combined-listing", label: "Combined listing", category: "Product page", pointIds: ["TREND-PLATFORM-002"] },
  { id: "ingredients-nutritional-information", label: "Ingredients or nutritional information", category: "Product page", pointIds: [] },
  { id: "product-options", label: "Product options", category: "Product page", pointIds: ["TREND-DISCOVERY-005"] },
  {
    id: "product-tabs",
    label: "Product tabs",
    category: "Product page",
    pointIds: ["TREND-CUSTOM-006"],
    note: "Mapped to the accordion/collapsible-content detector — product tabs typically use this pattern.",
  },
  { id: "product-videos", label: "Product videos", category: "Product page", pointIds: ["TREND-MEDIA-001"] },
  { id: "shipping-delivery-information", label: "Shipping/delivery information", category: "Product page", pointIds: ["TREND-CART-003"] },
  { id: "size-chart", label: "Size chart", category: "Product page", pointIds: ["TREND-MEDIA-004"] },
  { id: "usage-information", label: "Usage information", category: "Product page", pointIds: [] },

  // --- Navigation & browsing ---
  { id: "animation", label: "Animation", category: "Navigation & browsing", pointIds: [] },
  { id: "back-to-top-button", label: "Back-to-top button", category: "Navigation & browsing", pointIds: [] },
  {
    id: "breadcrumbs",
    label: "Breadcrumbs",
    category: "Navigation & browsing",
    pointIds: [],
    note: "Breadcrumb JSON-LD structured data is checked separately as a static SEO/AEO rule; visible breadcrumb navigation isn't checked here.",
  },
  { id: "collection-page-navigation", label: "Collection page navigation", category: "Navigation & browsing", pointIds: ["TREND-DISCOVERY-004"] },
  { id: "enhanced-search", label: "Enhanced search", category: "Navigation & browsing", pointIds: ["TREND-DISCOVERY-003"] },
  { id: "infinite-scroll", label: "Infinite scroll", category: "Navigation & browsing", pointIds: ["TREND-DISCOVERY-006"] },
  { id: "mega-menu", label: "Mega menu", category: "Navigation & browsing", pointIds: ["TREND-DISCOVERY-002"] },
  { id: "product-filtering-and-sorting", label: "Product filtering and sorting", category: "Navigation & browsing", pointIds: ["TREND-DISCOVERY-004"] },
  { id: "sticky-header", label: "Sticky header", category: "Navigation & browsing", pointIds: ["TREND-CUSTOM-004"] },
  { id: "swatch-filters", label: "Swatch filters", category: "Navigation & browsing", pointIds: ["TREND-DISCOVERY-001", "TREND-DISCOVERY-004"] },

  // --- Account ---
  {
    id: "account-menu",
    label: "Account menu",
    category: "Account",
    pointIds: ["TREND-PLATFORM-006"],
    note: "Mapped to the new-customer-accounts detector, the closest existing match.",
  },
];

// "conflict": our own code-level detector explicitly found the feature
// absent, but the theme's Shopify Theme Store listing names it — e.g. the
// listing advertises a capability the merchant gets from an app (Markets,
// Translate & Adapt) rather than from files shipped in the theme package
// itself. Still counts as "checked" for scoring (we do have an answer),
// but never as "detected" (the code-level signal remains authoritative for
// coverage) — surfaced separately so it reads as "worth a second look",
// not silently identical to a plain, uncontested absence.
export type FeatureStatus = "detected" | "not_detected" | "not_checked" | "conflict";

/**
 * `detections` is a run's AuditRun.enhancementDetections (pointId ->
 * detected). `themeStoreLabels` is a theme's cached Shopify Theme Store
 * listing feature names (see lib/themes/themeStoreFeatures.ts), lowercased
 * — checked only as a fallback when our own detectors have nothing to say
 * (no pointIds mapped, or the mapped point(s) never ran), and only ever
 * used to confirm a feature is present, never to conclude it's absent: the
 * Theme Store listing not mentioning something doesn't prove the theme
 * lacks it, it just means the merchant-facing marketing copy didn't call
 * it out. When a detector explicitly says "absent" but the listing says
 * otherwise, that's a real disagreement worth flagging — see "conflict".
 */
export function featureStatus(
  feature: AvailableFeature,
  detections: Map<string, boolean>,
  themeStoreLabels?: Set<string>,
  liveFeatureIds?: Set<string>
): FeatureStatus {
  // Seeing the feature's markup on the live demo store confirms it whatever the code detector or the listing said. Not seeing it
  // proves nothing (it may sit behind a click or on another template), so it never lowers a status.
  if (liveFeatureIds && LIVE_CHECKABLE.has(feature.id) && liveFeatureIds.has(feature.id)) return "detected";
  const themeStoreConfirms = listingHasFeature(feature, themeStoreLabels);
  if (feature.pointIds.length > 0) {
    const relevant = feature.pointIds.map((id) => detections.get(id)).filter((v): v is boolean => v !== undefined);
    if (relevant.length > 0) {
      if (relevant.some(Boolean)) return "detected";
      return themeStoreConfirms ? "conflict" : "not_detected";
    }
  }
  return themeStoreConfirms ? "detected" : "not_checked";
}

/** Where the evidence for one feature comes from: the theme's code, the live demo store, and the Theme Store listing. */
export type FeatureSources = { code: boolean | null; live: boolean | null; store: boolean };

/** null = that source has no answer (no code detector mapped or it never ran; the live store wasn't read or can't show this feature). */
export function featureSources(
  feature: AvailableFeature,
  detections: Map<string, boolean>,
  themeStoreLabels?: Set<string>,
  liveFeatureIds?: Set<string>
): FeatureSources {
  const relevant = feature.pointIds.map((id) => detections.get(id)).filter((v): v is boolean => v !== undefined);
  return {
    code: relevant.length === 0 ? null : relevant.some(Boolean),
    live: liveFeatureIds && LIVE_CHECKABLE.has(feature.id) ? liveFeatureIds.has(feature.id) : null,
    store: listingHasFeature(feature, themeStoreLabels),
  };
}

/**
 * Whether the Theme Store listing names this feature. The catalog label can carry a note the listing does not ("Quantity pricing (Shopify
 * Plus)" is listed as "Quantity pricing"), so the label is also tried without a trailing parenthesis. Checked against the live listings of all
 * 11 themes on 2026-12-07: this was the only catalog label that never matched.
 */
export function listingHasFeature(feature: AvailableFeature, themeStoreLabels?: Set<string>): boolean {
  if (!themeStoreLabels) return false;
  const label = feature.label.toLowerCase();
  return themeStoreLabels.has(label) || themeStoreLabels.has(label.replace(/\s*\([^)]*\)\s*$/, ""));
}

/**
 * Where the theme's code and its Theme Store listing disagree about a feature (owner, 2026-12-10: flag both ways in the reports):
 * "listing_only" = the listing names it, our code check did not find it; "code_only" = the code has it, the listing does not name it.
 * null = they agree, or one of them has no answer (no detector ran, or the listing was never read).
 */
export type FeatureMismatch = "listing_only" | "code_only" | null;

export function featureMismatch(sources: FeatureSources, listingRead: boolean): FeatureMismatch {
  if (!listingRead || sources.code === null) return null;
  if (sources.code && !sources.store) return "code_only";
  if (!sources.code && sources.store) return "listing_only";
  return null;
}
