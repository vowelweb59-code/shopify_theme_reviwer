import { Schema, model, models, type InferSchemaType } from "mongoose";

// The USD to INR rate used for one month of Cost vs Earning (owner, 2026-12-10): salaries are paid on the 7th, so a month's costs are
// converted at the rate on the 7th of that month (the last business day on or before it). One row per month. "ecb" rows are fetched by
// scripts/fetch-fx-rates.ts; "manual" rows are set by hand there (--set) and are never overwritten by a fetch.
const fxRateSchema = new Schema(
  {
    /** "YYYY-MM". */
    month: { type: String, required: true, unique: true, match: /^\d{4}-\d{2}$/ },
    inrPerUsd: { type: Number, required: true, min: 0 },
    /** The day the rate is from (YYYY-MM-DD): the 7th, or the business day before it. */
    rateDate: { type: String, default: null },
    source: { type: String, enum: ["ecb", "manual"], default: "ecb" },
  },
  { timestamps: true, collection: "fx_rates" }
);
export type FxRateDoc = InferSchemaType<typeof fxRateSchema>;
export const FxRate = models.FxRate ?? model("FxRate", fxRateSchema);
