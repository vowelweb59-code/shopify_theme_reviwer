import { connectToDatabase } from "@/lib/db/connect";
import { createRepeatingJob } from "@/lib/jobs/repeatingJob";
import { withLease } from "@/lib/jobs/lease";
import { ServiceChatConnection } from "@/models/service-chat";
import { syncAllSalesSheets } from "./googleSheet";

// Re-reads every theme's sales Google Sheet once a day (owner 2026-12-01: the sheets are updated monthly; a daily check picks the new
// month up within a day and costs nothing when nothing changed, since rows already imported are skipped). Skipped while the Google
// account is not connected. Called once from instrumentation.ts.
const DAY_MS = 24 * 60 * 60 * 1000;

export const startSalesSheetScheduler = createRepeatingJob(
  "sales-sheets",
  "sales-sheets",
  DAY_MS,
  async () => {
    await connectToDatabase();
    const conn = await ServiceChatConnection.findOne({ key: "service-chat" }).select("status").lean<{ status: string } | null>();
    if (conn?.status !== "active") return;
    await withLease("sales-sheets", 15 * 60_000, () => syncAllSalesSheets());
  },
  5 * 60_000
);
