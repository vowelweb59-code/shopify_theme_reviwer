// Audit logging is OFF (owner 2026-12-01: "don't keep the logs, just keep the results"): nothing is written to a log any more. The function
// stays because every write in the Service section calls it, and it still does the one useful side effect: dropping the Service caches so
// a change shows at once instead of after the cache time.
import { forgetMemo } from "@/lib/cache/memo";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function recordServiceAudit(..._args: unknown[]): Promise<void> {
  forgetMemo("service:");
}
