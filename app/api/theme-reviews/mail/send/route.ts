import { NextResponse } from "next/server";
import { invalidIdResponse, isValidObjectId } from "@/lib/api/validation";
import { connectToDatabase } from "@/lib/db/connect";
import { ReviewRequestDoc } from "@/models/review-tracking";
import { SaleRecord } from "@/models/sale-record";
import { Theme } from "@/models/theme";
import { requestMail } from "@/lib/themes/reviewTracker";
import { mailboxForTheme } from "@/lib/themes/reviewMailboxes";
import { mailboxStatuses, sendFromMailbox } from "@/lib/themes/zohoMail";

// POST { themeId, shopDomain }: sends the review request (or reminder) to the buyer from the theme's connected mailbox and records it as asked.
// 409 { connect: <mailbox key> } when the mailbox is not connected yet, so the page can start the sign-in.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { themeId?: string; shopDomain?: string } | null;
  const themeId = body?.themeId ?? "";
  const shopDomain = (body?.shopDomain ?? "").trim().toLowerCase();
  if (!isValidObjectId(themeId)) return invalidIdResponse("themeId");
  if (!shopDomain) return NextResponse.json({ error: "shopDomain is required." }, { status: 400 });
  await connectToDatabase();
  const theme = await Theme.findById(themeId).select("name themeStoreSlug").lean<{ name: string; themeStoreSlug?: string | null } | null>();
  if (!theme) return NextResponse.json({ error: "Theme not found." }, { status: 404 });
  const box = mailboxForTheme(theme.name);
  if (!box) return NextResponse.json({ error: `${theme.name} has no connected mailbox.` }, { status: 400 });
  const status = (await mailboxStatuses())[box.key];
  if (!status || status.status !== "active") return NextResponse.json({ connect: box.key }, { status: 409 });

  const sale = await SaleRecord.findOne({ themeId, shopDomain, shopEmail: { $nin: [null, ""] } })
    .select("shopName shopEmail")
    .sort({ soldAt: 1 })
    .lean<{ shopName?: string; shopEmail?: string } | null>();
  if (!sale?.shopEmail) return NextResponse.json({ error: "This buyer has no email in the sales sheet." }, { status: 400 });
  const url = theme.themeStoreSlug ? `https://themes.shopify.com/themes/${theme.themeStoreSlug}` : null;
  const mail = requestMail(theme.name, sale.shopName || shopDomain, url);
  try {
    await sendFromMailbox(box.key, sale.shopEmail, mail.subject, mail.body);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not send." }, { status: 502 });
  }
  await ReviewRequestDoc.updateOne({ themeId, shopDomain }, { $set: { status: "asked", askedAt: new Date() } }, { upsert: true });
  return NextResponse.json({ ok: true, from: status.email });
}
