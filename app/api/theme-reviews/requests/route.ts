import { NextResponse } from "next/server";
import { invalidIdResponse, isValidObjectId } from "@/lib/api/validation";
import { connectToDatabase } from "@/lib/db/connect";
import { ReviewRequestDoc } from "@/models/review-tracking";

// POST { themeId, shopDomain, action } — the team's review requests: "asked" (sent it, starts the reminder clock), "declined" (do not ask this
// store), "clear" (forget the request, back to the queue). The app sends no e-mail itself.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { themeId?: string; shopDomain?: string; action?: string } | null;
  const themeId = body?.themeId ?? "";
  const shopDomain = (body?.shopDomain ?? "").trim().toLowerCase();
  if (!isValidObjectId(themeId)) return invalidIdResponse("themeId");
  if (!shopDomain) return NextResponse.json({ error: "shopDomain is required." }, { status: 400 });
  await connectToDatabase();
  if (body?.action === "clear") {
    await ReviewRequestDoc.deleteOne({ themeId, shopDomain });
    return NextResponse.json({ ok: true });
  }
  if (body?.action !== "asked" && body?.action !== "declined") return NextResponse.json({ error: "action must be asked, declined or clear." }, { status: 400 });
  await ReviewRequestDoc.updateOne(
    { themeId, shopDomain },
    { $set: { status: body.action, askedAt: body.action === "asked" ? new Date() : null } },
    { upsert: true }
  );
  return NextResponse.json({ ok: true });
}
