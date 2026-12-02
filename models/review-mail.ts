import { Schema, model, models } from "mongoose";

// A connected Zoho mailbox that sends the review requests of its themes (lib/themes/reviewMailboxes.ts). One document per mailbox key.
const schema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    email: { type: String, required: true },
    accountId: { type: String, required: true },
    /** Zoho data centre the sign-in happened on (com, in, eu ...). */
    dataCenter: { type: String, default: "com" },
    encryptedRefreshToken: { type: String, required: true, select: false },
    status: { type: String, enum: ["active", "revoked"], default: "active" },
    lastError: { type: String, default: null },
  },
  { collection: "review_mail_connections", timestamps: true }
);

export const ReviewMailConnection = models.ReviewMailConnection ?? model("ReviewMailConnection", schema);
