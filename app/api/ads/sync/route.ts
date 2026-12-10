import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db/connect";
import { withLease } from "@/lib/jobs/lease";
import { syncAdsSpend } from "@/lib/ads/spend";

// POST { sinceMonth?: "YYYY-MM" } — reads Google Ads spend now (default: the last 3 months; send an older month to re-read history).
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { sinceMonth?: string } | null;
  const since = body?.sinceMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(body.sinceMonth) ? body.sinceMonth : null;
  await connectToDatabase();
  try {
    const run = await withLease("ads-sync", 15 * 60_000, () => syncAdsSpend(since ?? monthsAgo(3)));
    if (!run.ran) return NextResponse.json({ error: "A Google Ads sync is already running." }, { status: 409 });
    return NextResponse.json({ result: run.value });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Couldn't read Google Ads." }, { status: 502 });
  }
}

function monthsAgo(n: number): string {
  const d = new Date(Date.now() + 5.5 * 3_600_000);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 7);
}
