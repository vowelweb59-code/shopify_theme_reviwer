import { NextResponse } from "next/server";
import { forgetMemo, memo } from "@/lib/cache/memo";
import { connectToDatabase } from "@/lib/db/connect";
import { Theme } from "@/models/theme";
import { Project } from "@/models/project";
import { MERGED_THEMES } from "@/lib/chat/resolve";
import { ThemeVersion } from "@/models/theme-version";
import { AuditRun } from "@/models/audit-run";
import { EnhancementPoint } from "@/models/enhancement-point";
import { demoStoreUrl, DEFAULT_DEMO_STORE } from "@/lib/demoStore/stores";
import { storeNameMatchesTheme } from "@/lib/projects/reviewStatus";
import type { ProjectStatus } from "@/lib/projects/constants";
import { themeLifecycle, type DemoSighting } from "@/lib/themes/lifecycle";
import { DemoStoreThemeRecord } from "@/models/demo-store-theme-record";
import { pickLatestVersion } from "@/lib/themes/compareVersions";
import { deriveChecksForAuditRun, loadCheckCatalog } from "@/lib/themes/deriveChecksForAuditRun";
import { computeScoreboard } from "@/lib/themes/computeScoreboard";
import { uploadThemeVersion } from "@/lib/themes/uploadThemeVersion";
import { sanitizePresets } from "@/lib/themes/presets";
import { syncThemesFromCatalog } from "@/lib/themes/syncFromCatalog";
import type { EnhancementDetectionRecord } from "@/lib/audit/enhancementReport";

/**
 * Lists every Theme (including ones created before this module existed,
 * via the original /audit page) alongside its version-tracking state. A
 * theme with no ThemeVersion yet — every pre-existing theme, until someone
 * uploads a version for it — comes back with latestVersion: null rather
 * than a fabricated placeholder; the UI shows "no version tracked yet".
 */
// Themes the owner closed that have no build project to mark Rejected (Silver: rejected, project closed, 2026-12-03).
const CLOSED_THEMES = ["silver"];

// The list is the slowest theme-side read (each theme derives its checks and scoreboard), so it is kept for 60 s per variant and dropped
// when a theme is created or a version uploaded (POST). A finished audit shows within the minute.
export async function GET(request: Request) {
  await connectToDatabase();
  const unreleasedKey = new URL(request.url).searchParams.get("unreleased") === "1" ? "1" : "0";
  return NextResponse.json(await memo(`themes:list:${unreleasedKey}`, 60_000, () => loadThemeRows(request)));
}

async function loadThemeRows(request: Request) {
  // Only themes live on the Theme Store. A theme whose status isn't known yet (never synced) is still shown; if any is
  // unknown, decide it now from the catalog the daily read already stored.
  if (await Theme.exists({ themeStoreLive: null })) await syncThemesFromCatalog().catch(() => undefined);
  // ?unreleased=1 also lists the themes that are not on the Theme Store: uploaded to Shopify, under development, or rejected.
  // Each row says which (lib/themes/lifecycle.ts).
  const unreleased = new URL(request.url).searchParams.get("unreleased") === "1";
  const found = await Theme.find(unreleased ? {} : { themeStoreLive: { $ne: false } })
    .sort({ name: 1 })
    .lean();
  // A theme merged into another (Aspire is Rare, owner 2026-12-03) is not listed apart.
  const themes = unreleased ? found.filter((t) => !MERGED_THEMES[t.name.toLowerCase()]) : found;
  const themeIds = themes.map((t) => t._id);
  const versions = await ThemeVersion.find({ themeId: { $in: themeIds } }).lean();

  const versionsByTheme = new Map<string, typeof versions>();
  for (const v of versions) {
    const key = String(v.themeId);
    const list = versionsByTheme.get(key) ?? [];
    list.push(v);
    versionsByTheme.set(key, list);
  }

  // Fetched once, not per theme — the same global catalog every theme's
  // "Opportunities"/"Features" scores are computed against (see
  // computeScoreboard.ts), same as the Theme Detail route does.
  // Likewise the requirement/rule catalog every theme's checks derive from.
  const [enhancementPoints, catalog] = await Promise.all([EnhancementPoint.find().select("pointId themeCount").lean(), loadCheckCatalog()]);

  // What decides each theme's section: its build project (status and portal) and where Shopify's ops demo stores have shown it.
  // A theme whose build project is Rejected, or that the owner closed, is rejected (owner 2026-12-03, 2026-12-26).
  const [buildProjects, sightings] = await Promise.all([
    Project.find({ themeId: { $in: themeIds }, type: { $in: ["theme_development", null] } })
      .sort({ updatedAt: 1 })
      .select("_id themeId status portal")
      .lean<{ _id: unknown; themeId: unknown; status?: ProjectStatus | null; portal?: string | null }[]>(),
    DemoStoreThemeRecord.find()
      .sort({ startedAt: 1 })
      .select("store themeName schemaName lastSeenAt startedAt endedAt")
      .lean<{ store?: string; themeName: string; schemaName?: string | null; lastSeenAt?: Date | null; startedAt: Date; endedAt?: Date | null }[]>(),
  ]);

  const standing = (theme: (typeof themes)[number]) => {
    const own = buildProjects.filter((p) => String(p.themeId) === String(theme._id));
    // The rejected one if there is one (it is what puts the theme under Rejected), else the latest: its status is edited from the page.
    const project = own.find((p) => p.status === "rejected") ?? own.at(-1);
    const byStore = new Map<string, DemoSighting>();
    for (const r of sightings) {
      if (!storeNameMatchesTheme(r.themeName, theme.name) && !storeNameMatchesTheme(r.schemaName, theme.name)) continue;
      const domain = r.store ?? DEFAULT_DEMO_STORE;
      byStore.set(domain, {
        store: domain.replace(".myshopify.com", ""),
        url: demoStoreUrl(domain),
        current: !r.endedAt,
        lastSeenAt: (r.lastSeenAt ?? r.endedAt ?? r.startedAt).toISOString(),
      });
    }
    const demoStores = [...byStore.values()];
    return {
      ...themeLifecycle({
        themeStoreLive: theme.themeStoreLive,
        rejected: CLOSED_THEMES.includes(theme.name.toLowerCase()) || own.some((p) => p.status === "rejected"),
        projectStatus: project?.status ?? null,
        onDemoStore: demoStores.length > 0,
      }),
      portal: project?.portal ?? null,
      projectId: project ? String(project._id) : null,
      projectStatus: project?.status ?? null,
      demoStores,
    };
  };

  const rows = await Promise.all(
    themes.map(async (theme) => {
      const themeVersions = versionsByTheme.get(String(theme._id)) ?? [];
      const latestVersion = pickLatestVersion(themeVersions);
      if (!latestVersion) {
        return { theme, ...standing(theme), latestVersion: null, latestAudit: null, checkTotals: null, scoreboard: null };
      }

      // Only what this route and the list page use — not the whole run
      // (timings, diagnostics, version snapshots, ...).
      const latestAudit = await AuditRun.findOne({ themeVersionId: latestVersion._id, status: "complete" })
        .sort({ startedAt: -1 })
        .select("_id startedAt enhancementDetections liveFeatures pageSpeed demoStorePresets")
        .lean();
      if (!latestAudit) {
        return { theme, ...standing(theme), latestVersion, latestAudit: null, checkTotals: null, scoreboard: null };
      }

      const checks = await deriveChecksForAuditRun(latestAudit._id, Boolean(latestAudit.demoStorePresets?.length), catalog);

      // Same reasoning as the Theme Detail route: if this run's own PSI
      // calls all failed, fall back to the most recent other complete run
      // (any version) that does have page-speed data, so a transient PSI
      // outage doesn't make this comparison show "—" when a real score is
      // known — keeps this table consistent with what Theme Detail shows.
      let pageSpeed = latestAudit.pageSpeed ?? [];
      if (pageSpeed.length === 0) {
        const themeVersionIds = themeVersions.map((v) => v._id);
        const fallbackAudit = await AuditRun.findOne({
          themeVersionId: { $in: themeVersionIds },
          status: "complete",
          _id: { $ne: latestAudit._id },
          "pageSpeed.0": { $exists: true },
        })
          .sort({ startedAt: -1 })
          .select("pageSpeed")
          .lean();
        if (fallbackAudit) pageSpeed = fallbackAudit.pageSpeed ?? [];
      }

      const scoreboard = computeScoreboard({
        categories: checks.categories,
        pageSpeed,
        enhancementDetections: latestAudit.enhancementDetections as EnhancementDetectionRecord[] | undefined,
        enhancementPoints,
        themeStoreFeatures: theme.themeStoreFeatures,
        liveFeatures: latestAudit.liveFeatures,
      });
      return { theme, ...standing(theme), latestVersion, latestAudit, checkTotals: checks.totals, scoreboard };
    })
  );

  return { themes: rows };
}

/**
 * Creates a Theme (or reuses an existing one by name, exactly like
 * /api/audit/run does) and its first ThemeVersion/ThemeZip. Never runs an
 * audit — "Run Audit" is a separate, explicit step.
 */
export async function POST(request: Request) {
  await connectToDatabase();

  const formData = await request.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: "A multipart form is required." }, { status: 400 });
  const themeName = formData.get("themeName")?.toString().trim();
  const file = formData.get("file");

  if (!themeName) {
    return NextResponse.json({ error: "themeName is required." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "A theme ZIP file is required." }, { status: 400 });
  }

  const theme = (await Theme.findOne({ name: themeName })) ?? (await Theme.create({ name: themeName }));
  if (theme.sourceFileName !== file.name) {
    theme.sourceFileName = file.name;
    await theme.save();
  }

  const presetsRaw = formData.get("demoStorePresets")?.toString();
  if (presetsRaw) {
    try {
      const presets = sanitizePresets(JSON.parse(presetsRaw));
      if (presets.length > 0) {
        theme.demoStorePresets = presets;
        await theme.save();
      }
    } catch {
      // malformed JSON — ignore, same best-effort handling as /api/audit/run
    }
  }

  forgetMemo("themes:");
  const result = await uploadThemeVersion(theme._id, file);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  forgetMemo("themes:");
  return NextResponse.json({ theme, themeVersion: result.themeVersion, themeZip: result.themeZip, reusedZip: result.reusedZip }, { status: 201 });
}
