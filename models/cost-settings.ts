import { Schema, model, models, type InferSchemaType } from "mongoose";

// Cost vs Earning inputs that are not in the code (personal pay amounts are never written into the repo): one settings document and the
// monthly Google Ads spend per theme.
const costSettingsSchema = new Schema(
  {
    key: { type: String, default: "main", unique: true },
    /** What the person who runs the Vowel Web ads is paid per month, in INR; split over the themes they advertise (lib/themes/costExtras.ts). */
    adsManagerMonthlyInr: { type: Number, default: null },
    /** The owner's commission per net sale, in INR, on every theme except the sales of its first month. */
    commissionPerSaleInr: { type: Number, default: null },
    /** Themes the ads manager works on; null = the default rule (Vowel Web themes sold before Voltix). */
    adsManagerThemeIds: { type: [Schema.Types.ObjectId], default: null },
    /** The Google Sheet a Google Ads script writes campaign spend into (lib/ads/sheetSpend.ts); read daily, no Google Ads developer token needed. */
    adsSheetUrl: { type: String, default: null },
    /** The last Google Ads spend read, from either source (lib/ads/spend.ts): when, which source, what it wrote and what it could not place. */
    adsLastSyncAt: { type: Date, default: null },
    adsLastSource: { type: String, enum: ["api", "sheet", null], default: null },
    adsLastResult: { type: Schema.Types.Mixed, default: null },
    /** Per account, from the spend sheet's "Accounts" tab: lifetime spend and balance in the account's own currency (lib/ads/sheetSpend.ts). */
    adsAccounts: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true, collection: "cost_settings" }
);
export type CostSettingsDoc = InferSchemaType<typeof costSettingsSchema>;
export const CostSettings = models.CostSettings ?? model("CostSettings", costSettingsSchema);

const adSpendSchema = new Schema(
  {
    themeId: { type: Schema.Types.ObjectId, ref: "Theme", required: true },
    /** "YYYY-MM". */
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    amountUsd: { type: Number, required: true, min: 0 },
    /** "manual" (typed on the page) or "google_ads" (read from the Ads API when connected). One row per theme, month and source. */
    source: { type: String, enum: ["manual", "google_ads"], default: "manual" },
    note: { type: String, default: "" },
  },
  { timestamps: true, collection: "ad_spend" }
);
adSpendSchema.index({ themeId: 1, month: 1, source: 1 }, { unique: true });
export type AdSpendDoc = InferSchemaType<typeof adSpendSchema>;
export const AdSpend = models.AdSpend ?? model("AdSpend", adSpendSchema);
