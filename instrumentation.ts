// Next.js server-boot hook (stable, no config flag needed as of Next 15+).
// Starts the background jobs once per server process — see lib/audit/recovery.ts (fails audits a restart cut off),
// lib/demoStore/scheduler.ts, lib/themes/rankingScheduler.ts, lib/themeStore/scheduler.ts (daily Theme Store catalog read), lib/shopifyApps/scheduler.ts (daily App Store read) and
// lib/chat/scheduler.ts (Theme Status Group, every 5 minutes) and
// lib/analytics/sync/scheduler.ts (GA4 sync). Guarded
// to the nodejs runtime since these touch MongoDB/setTimeout, neither
// available on the edge runtime. Each starts independently: one failing
// (e.g. MongoDB unreachable at boot) is logged and doesn't stop the
// others or the server itself.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const secretProblem = (await import("./lib/auth/session")).sessionSecretProblem(process.env);
    // Fatal since 2026-12-01 (owner: refuse to start without a proper SESSION_SECRET): a deploy with the key missing or too short fails at once
    // instead of running with weaker login protection.
    if (secretProblem) throw new Error(`[security] ${secretProblem} The server will not start until it is fixed (Render > Environment).`);
    try {
      console.log(`[git] ${(await import("./lib/themes/gitSource")).gitTokenStatus(process.env)}`);
    } catch (err) {
      console.error("[git] could not report the token status:", err instanceof Error ? err.message : err);
    }
    const starters: [string, () => Promise<void>][] = [
      ["audit-recovery", async () => (await import("./lib/audit/recovery")).startAuditRecovery()],
      ["demo-store", async () => (await import("./lib/demoStore/scheduler")).startDemoStoreScheduler()],
      ["theme-ranking", async () => (await import("./lib/themes/rankingScheduler")).startThemeRankingScheduler()],
      ["theme-store", async () => (await import("./lib/themeStore/scheduler")).startThemeStoreScheduler()],
      ["theme-auto-audit", async () => (await import("./lib/themes/autoAuditScheduler")).startThemeAutoAuditScheduler()],
      ["shopify-apps", async () => (await import("./lib/shopifyApps/scheduler")).startShopifyAppsScheduler()],
      ["partners", async () => (await import("./lib/partners/scheduler")).startPartnerScheduler()],
      ["chat-sync", async () => (await import("./lib/chat/scheduler")).startChatSyncScheduler()],
      ["service-chat-sync", async () => (await import("./lib/service/chat/scheduler")).startServiceChatScheduler()],
      ["attendance-sync", async () => (await import("./lib/attendance/scheduler")).startAttendanceScheduler()],
      ["ga4-sync", async () => (await import("./lib/analytics/sync/scheduler")).startGa4SyncScheduler()],
    ];
    for (const [name, start] of starters) {
      try {
        await start();
      } catch (err) {
        console.error(`[instrumentation] ${name} scheduler failed to start:`, err instanceof Error ? err.message : err);
      }
    }
  }
}
