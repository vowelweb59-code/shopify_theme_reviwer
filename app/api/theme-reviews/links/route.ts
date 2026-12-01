import { NextResponse } from "next/server";
import { invalidIdResponse, isValidObjectId } from "@/lib/api/validation";
import { connectToDatabase } from "@/lib/db/connect";
import { ReviewLinkDoc } from "@/models/review-tracking";

// POST { themeId, reviewKey, shopDomain } — ties a Theme Store review the name match could not place to a customer; shopDomain null removes the link.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { themeId?: string; reviewKey?: string; shopDomain?: string | null } | null;
  const themeId = body?.themeId ?? "";
  const reviewKey = body?.reviewKey ?? "";
  if (!isValidObjectId(themeId)) return invalidIdResponse("themeId");
  if (!reviewKey) return NextResponse.json({ error: "reviewKey is required." }, { status: 400 });
  await connectToDatabase();
  const shopDomain = body?.shopDomain?.trim().toLowerCase();
  if (!shopDomain) {
    await ReviewLinkDoc.deleteOne({ themeId, reviewKey });
    return NextResponse.json({ ok: true });
  }
  await ReviewLinkDoc.updateOne({ themeId, reviewKey }, { $set: { shopDomain } }, { upsert: true });
  return NextResponse.json({ ok: true });
}
