import { Schema, model, models } from "mongoose";

// Review tracker (Themes > Reviews). A request = the team asked this store for a Theme Store review (or chose not to); a link = a Theme
// Store review the automatic name match could not place, tied to a customer by hand.
const requestSchema = new Schema(
  {
    themeId: { type: Schema.Types.ObjectId, required: true, index: true },
    shopDomain: { type: String, required: true },
    status: { type: String, enum: ["asked", "declined"], required: true },
    askedAt: { type: Date, default: null },
  },
  { collection: "review_requests", timestamps: true }
);
requestSchema.index({ themeId: 1, shopDomain: 1 }, { unique: true });

const linkSchema = new Schema(
  {
    themeId: { type: Schema.Types.ObjectId, required: true, index: true },
    /** `reviewKey` of the review: the reviewing store's name and its date. */
    reviewKey: { type: String, required: true },
    shopDomain: { type: String, required: true },
  },
  { collection: "review_links", timestamps: true }
);
linkSchema.index({ themeId: 1, reviewKey: 1 }, { unique: true });

export const ReviewRequestDoc = models.ReviewRequestDoc ?? model("ReviewRequestDoc", requestSchema);
export const ReviewLinkDoc = models.ReviewLinkDoc ?? model("ReviewLinkDoc", linkSchema);
