import { Schema, model, models, type InferSchemaType } from "mongoose";

// Which theme a Google Ads campaign belongs to, set by hand in Settings > Google Ads for campaigns whose name does not contain exactly one theme
// name (lib/themes/googleAdsReport.ts mapAdsToThemes). `text` is matched as a part of the campaign name, case ignored; the campaign's full name is stored.
const adsCampaignMapSchema = new Schema(
  {
    text: { type: String, required: true, trim: true },
    themeId: { type: Schema.Types.ObjectId, ref: "Theme", required: true },
  },
  { timestamps: true, collection: "ads_campaign_map" }
);
adsCampaignMapSchema.index({ text: 1 }, { unique: true });
export type AdsCampaignMapDoc = InferSchemaType<typeof adsCampaignMapSchema>;
export const AdsCampaignMap = models.AdsCampaignMap ?? model("AdsCampaignMap", adsCampaignMapSchema);
