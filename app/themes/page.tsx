"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Plus, Palette } from "lucide-react";
import { PageContainer } from "@/app/_components/shell/PageContainer";
import { Button } from "@/app/_components/ui/Button";
import { ResponsiveTable, type TableColumn } from "@/app/_components/ui/Table";
import { EmptyState } from "@/app/_components/ui/EmptyState";
import { AddThemeModal } from "./_components/AddThemeModal";
import { FeatureMatrixTable } from "./_components/FeatureMatrixTable";
import { FeatureSuggestions } from "./_components/FeatureSuggestions";
import { UnderDevelopmentSection, type DevThemeRow } from "./_components/UnderDevelopmentSection";
import type { ScoreCard } from "@/lib/themes/computeScoreboard";
import { computeUpdatePriority, type UpdatePriorityResult } from "@/lib/themes/updatePriority";
import { formatDateOnly as formatDate } from "@/app/_components/formatDate";

type CheckTotals = { total: number; passed: number; failed: number; warnings: number; notTested: number };

type ThemeRow = {
  theme: {
    _id: string;
    name: string;
    themeStoreFeatures?: string[];
    themeStoreLive?: boolean | null;
    themeStoreVersion?: string | null;
    themeStoreVersionReleasedAt?: string | null;
  };
  latestVersion: { _id: string; version: string } | null;
  latestAudit: { _id: string; startedAt: string; enhancementDetections?: { pointId: string; detected: boolean }[]; liveFeatures?: string[] } | null;
  checkTotals: CheckTotals | null;
  scoreboard: ScoreCard[] | null;
};

type PrioritizedThemeRow = ThemeRow & { priority: UpdatePriorityResult };

/** What `GET /api/themes/audit-all-from-git` returns: whether a Git audit runs, the batch numbers, and each audited theme's percentage (by id). */
type GitAuditState = {
  running: boolean;
  progress: { total: number; done: number; current: string | null; failed: { name: string; error: string }[] } | null;
  themes: Record<string, { percent: number; label: string }>;
};

function healthPercent(totals: CheckTotals | null): number | null {
  if (!totals || totals.total === 0) return null;
  return Math.round((totals.passed / totals.total) * 100);
}

function healthTone(percent: number) {
  if (percent >= 90) return "text-status-pass-text";
  if (percent >= 70) return "text-status-warning-text";
  return "text-status-fail-text";
}

function scoreCard(scoreboard: ScoreCard[] | null, id: string): ScoreCard | undefined {
  return scoreboard?.find((c) => c.id === id);
}

function scoreCell(card: ScoreCard | undefined) {
  if (!card || card.score === null) return <span className="text-zinc-400">—</span>;
  return <span className={`font-semibold ${healthTone(card.score)}`}>{card.score}%</span>;
}

const STALE_THRESHOLD_DAYS = 90;

function isVersionMismatch(r: ThemeRow): boolean {
  const uploaded = r.latestVersion?.version;
  const live = r.theme.themeStoreVersion;
  return Boolean(uploaded && live && uploaded !== live);
}

function isStale(daysSinceUpdate: number | null): boolean {
  return daysSinceUpdate !== null && daysSinceUpdate > STALE_THRESHOLD_DAYS;
}

// A row is flagged for at most one reason visually (a colored left border +
// tint) — version mismatch takes precedence over plain staleness since it's
// the more actionable signal ("re-upload the current ZIP" vs. "check back
// later"), even though both conditions can be true at once.
function rowTone(r: PrioritizedThemeRow): "mismatch" | "stale" | null {
  if (isVersionMismatch(r)) return "mismatch";
  if (isStale(r.priority.daysSinceUpdate)) return "stale";
  return null;
}

const ROW_TONE_CLASS: Record<"mismatch" | "stale", string> = {
  mismatch: "border-l-4 border-l-status-fail-icon bg-status-fail-bg/40",
  stale: "border-l-4 border-l-status-warning-icon bg-status-warning-bg/40",
};

function withPriority(row: ThemeRow): PrioritizedThemeRow {
  return {
    ...row,
    priority: computeUpdatePriority({
      themeStoreVersionReleasedAt: row.theme.themeStoreVersionReleasedAt,
      featuresScore: scoreCard(row.scoreboard, "features")?.score ?? null,
      desktopPerformanceScore: scoreCard(row.scoreboard, "desktop-performance")?.score ?? null,
      mobilePerformanceScore: scoreCard(row.scoreboard, "mobile-performance")?.score ?? null,
      opportunitiesScore: scoreCard(row.scoreboard, "opportunities")?.score ?? null,
    }),
  };
}

export default function ThemesPage() {
  const [allRows, setAllRows] = useState<PrioritizedThemeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [checkingAll, setCheckingAll] = useState(false);
  const [checkAllProgress, setCheckAllProgress] = useState<{ done: number; total: number } | null>(null);
  const [auditAll, setAuditAll] = useState<{ message: string; error: boolean } | null>(null);
  const [gitAudit, setGitAudit] = useState<GitAuditState | null>(null);
  const wasRunningRef = useRef(false);

  function load() {
    fetch("/api/themes?unreleased=1")
      .then((res) => res.json())
      .then((data) => {
        const prioritized = ((data.themes ?? []) as ThemeRow[]).map(withPriority);
        // Default order: the theme most in need of an update first. Ties
        // (including every theme with no data at all, score: null) keep
        // the API's own name-ascending order via a stable sort.
        prioritized.sort((a, b) => {
          if (a.priority.score === null && b.priority.score === null) return 0;
          if (a.priority.score === null) return 1;
          if (b.priority.score === null) return -1;
          return b.priority.score - a.priority.score;
        });
        setAllRows(prioritized);
        setLoading(false);
      });
  }

  useEffect(() => {
    load();
  }, []);

  // Themes on the Theme Store (or not decided yet) fill the main table; themes known not to be there yet are the "Under development" section.
  const rows = allRows.filter((r) => r.theme.themeStoreLive !== false);
  const devRows = allRows.filter((r) => r.theme.themeStoreLive === false) as unknown as DevThemeRow[];

  // "Last Update"/version-mismatch data only exists for a theme once its
  // Theme Store listing has been checked (a per-theme, on-request action —
  // see OverviewPanel's "Check Theme Store" button) — a real chore across a
  // long theme list, so this runs that same check for every theme here,
  // one at a time (a burst of a dozen simultaneous external page fetches
  // would be impolite and easy to rate-limit), then reloads once done.
  async function handleCheckAllThemeStores() {
    setCheckingAll(true);
    setCheckAllProgress({ done: 0, total: rows.length });
    for (let i = 0; i < rows.length; i++) {
      try {
        await fetch(`/api/themes/${rows[i].theme._id}/theme-store-features`, { method: "POST" });
      } catch {
        // Best-effort — one theme's listing failing to fetch shouldn't stop the rest.
      }
      setCheckAllProgress({ done: i + 1, total: rows.length });
    }
    setCheckingAll(false);
    setCheckAllProgress(null);
    load();
  }

  // Pulls every live theme's repository and audits it, one theme at a time on the server (minutes each). The server only starts it;
  // the status poll below (which also picks up an audit started earlier, or by the 48-hour timer, after a reload) shows the progress.
  async function handleAuditAll() {
    setAuditAll({ message: "Starting…", error: false });
    try {
      const res = await fetch("/api/themes/audit-all-from-git", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuditAll({ message: data.error ?? "Could not start the audits.", error: true });
        return;
      }
      setGitAudit({ running: true, themes: {}, progress: null });
    } catch {
      setAuditAll({ message: "Lost connection to the server. The audits may still be running.", error: true });
    }
  }

  // Polls while a Git audit runs (and once on load, to notice one already running): drives the bars in the table and the banner.
  const gitRunning = gitAudit?.running ?? null;
  useEffect(() => {
    let stopped = false;
    async function poll() {
      const state = (await fetch("/api/themes/audit-all-from-git")
        .then((r) => r.json())
        .catch(() => null)) as GitAuditState | null;
      if (stopped || !state) return;
      const wasRunning = wasRunningRef.current;
      wasRunningRef.current = state.running;
      setGitAudit(state);
      if (state.running && state.progress) {
        const p = state.progress;
        setAuditAll({ message: `Auditing ${Math.min(p.done + 1, p.total)}/${p.total}${p.current ? `: ${p.current}` : ""}…`, error: false });
      } else if (state.running) {
        setAuditAll((cur) => cur ?? { message: "A Git audit is running…", error: false });
      } else if (wasRunning) {
        const p = state.progress;
        const failed = p?.failed ?? [];
        setAuditAll({
          message: `Finished${p ? ` ${p.done}/${p.total}` : ""}.${failed.length ? ` Problems: ${failed.map((f) => `${f.name} (${f.error})`).join("; ")}` : " No errors."}`,
          error: failed.length > 0,
        });
        load();
      }
    }
    void poll();
    const timer = setInterval(() => void poll(), gitRunning ? 4000 : 20000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [gitRunning]);

  // While a Git audit runs, a column shows each theme's audit: a bar with its percentage for the theme being audited now, "Waiting"
  // for the others.
  const auditColumn: TableColumn<PrioritizedThemeRow> = {
    key: "audit",
    header: "Git audit",
    render: (r) => {
      const s = gitAudit?.themes[r.theme._id];
      if (!s) return <span className="text-xs text-zinc-400">Waiting</span>;
      return (
        <div className="flex min-w-[140px] flex-col gap-1" title={s.label}>
          <div className="flex items-center justify-between text-xs">
            <span className="truncate text-zinc-500">{s.label}</span>
            <span className="ml-2 font-semibold tabular-nums text-primary">{s.percent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${s.percent}%` }} />
          </div>
        </div>
      );
    },
  };

  const columns: TableColumn<PrioritizedThemeRow>[] = [
    {
      key: "theme",
      header: "Theme",
      render: (r) => (
        <Link href={`/themes/${r.theme._id}`} className="font-medium text-zinc-950 hover:text-primary hover:underline dark:text-zinc-50">
          {r.theme.name}
        </Link>
      ),
      sortValue: (r) => r.theme.name,
    },
    ...(gitAudit?.running ? [auditColumn] : []),
    {
      key: "version",
      header: "Current Version",
      render: (r) => {
        if (!r.latestVersion) return <span className="text-zinc-400">—</span>;
        const mismatch = isVersionMismatch(r);
        return (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs">{r.latestVersion.version}</span>
            {mismatch && (
              <span
                className="rounded-full bg-status-fail-bg px-1.5 py-0.5 text-[10px] font-semibold text-status-fail-text"
                title="The uploaded ZIP's version doesn't match the version currently live on the Shopify Theme Store."
              >
                Theme Store: {r.theme.themeStoreVersion}
              </span>
            )}
          </span>
        );
      },
    },
    {
      key: "lastUpdate",
      header: "Last Update",
      render: (r) => {
        const releasedAt = r.theme.themeStoreVersionReleasedAt;
        if (!releasedAt) return <span className="text-zinc-400">—</span>;
        const stale = isStale(r.priority.daysSinceUpdate);
        return (
          <span className={stale ? "font-medium text-status-warning-text" : ""}>
            {formatDate(releasedAt)}
            {stale && <span className="ml-1 text-xs">({r.priority.daysSinceUpdate}d ago)</span>}
          </span>
        );
      },
      sortValue: (r) => (r.theme.themeStoreVersionReleasedAt ? new Date(r.theme.themeStoreVersionReleasedAt).getTime() : -1),
    },
    {
      key: "health",
      header: "Health",
      render: (r) => {
        const pct = healthPercent(r.checkTotals);
        return pct === null ? <span className="text-zinc-400">—</span> : <span className={`font-semibold ${healthTone(pct)}`}>{pct}%</span>;
      },
      sortValue: (r) => healthPercent(r.checkTotals) ?? -1,
    },
    {
      key: "results",
      header: "Passed / Failed / Warnings",
      render: (r) =>
        r.checkTotals ? (
          <span className="text-xs">
            <span className="text-status-pass-text">{r.checkTotals.passed}</span>
            {" / "}
            <span className="text-status-fail-text">{r.checkTotals.failed}</span>
            {" / "}
            <span className="text-status-warning-text">{r.checkTotals.warnings}</span>
          </span>
        ) : (
          <span className="text-zinc-400">—</span>
        ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (r) => (
        <Link
          href={`/themes/${r.theme._id}`}
          className="rounded-full border border-border-subtle px-3 py-1.5 text-xs text-zinc-700 hover:border-border-strong hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-zinc-50"
        >
          Open Theme
        </Link>
      ),
    },
  ];

  // Deliberately narrower than the 8-card scoreboard: only Features,
  // Future Updates (Opportunities), and both Performance scores — no
  // Accessibility/SEO/Internal Standards, and explicitly no Store
  // Requirement, per what this comparison is meant to answer ("which
  // themes cover what features/future-update opportunities, and how do
  // they perform"), not a full compliance comparison.
  const comparisonColumns: TableColumn<PrioritizedThemeRow>[] = [
    {
      key: "theme",
      header: "Theme",
      render: (r) => (
        <Link href={`/themes/${r.theme._id}`} className="font-medium text-zinc-950 hover:text-primary hover:underline dark:text-zinc-50">
          {r.theme.name}
        </Link>
      ),
      sortValue: (r) => r.theme.name,
    },
    {
      key: "features",
      header: "Features Covered",
      render: (r) => scoreCell(scoreCard(r.scoreboard, "features")),
      sortValue: (r) => scoreCard(r.scoreboard, "features")?.score ?? -1,
    },
    {
      key: "opportunities",
      header: "Future Updates Covered",
      render: (r) => scoreCell(scoreCard(r.scoreboard, "opportunities")),
      sortValue: (r) => scoreCard(r.scoreboard, "opportunities")?.score ?? -1,
    },
    {
      key: "desktop-performance",
      header: "Desktop Performance",
      render: (r) => scoreCell(scoreCard(r.scoreboard, "desktop-performance")),
      sortValue: (r) => scoreCard(r.scoreboard, "desktop-performance")?.score ?? -1,
    },
    {
      key: "mobile-performance",
      header: "Mobile Performance",
      render: (r) => scoreCell(scoreCard(r.scoreboard, "mobile-performance")),
      sortValue: (r) => scoreCard(r.scoreboard, "mobile-performance")?.score ?? -1,
    },
  ];

  return (
    <PageContainer>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-zinc-950 dark:text-zinc-50">Themes</h1>
          <p className="mt-1 text-sm text-zinc-500">Manage theme versions and audit history.</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden />
          Add Theme
        </Button>
      </div>

      <AddThemeModal open={modalOpen} onOpenChange={setModalOpen} onCreated={load} />

      {loading && <p className="text-sm text-zinc-500">Loading…</p>}

      {!loading && allRows.length === 0 && (
        <EmptyState
          icon={Palette}
          title="No themes yet"
          description="Upload your first Shopify theme to start running automated audits."
          action={<Button onClick={() => setModalOpen(true)}>+ Add Theme</Button>}
        />
      )}

      {!loading && rows.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="text-sm text-zinc-500">
              The theme most in need of an update is listed first — ranked by how long it&apos;s been since its last Theme Store release, feature coverage, Core
              Web Vitals, and future-update opportunities, together.{" "}
              <span className="inline-flex items-center gap-1 font-medium text-status-fail-text">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-status-fail-icon" /> Red rows
              </span>{" "}
              have a different version live on the Theme Store than what&apos;s uploaded here.{" "}
              <span className="inline-flex items-center gap-1 font-medium text-status-warning-text">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-status-warning-icon" /> Amber rows
              </span>{" "}
              haven&apos;t had a Theme Store release in over {STALE_THRESHOLD_DAYS} days.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleAuditAll}
                loading={Boolean(gitAudit?.running || (auditAll && /^(Starting|Auditing)/.test(auditAll.message)))}
              >
                Pull from Git and audit all
              </Button>
              <Button variant="secondary" size="sm" onClick={handleCheckAllThemeStores} loading={checkingAll}>
                {checkingAll ? `Checking ${checkAllProgress?.done ?? 0}/${checkAllProgress?.total ?? rows.length}…` : "Check All Theme Stores"}
              </Button>
            </div>
          </div>
          {auditAll && (
            <div
              className={`rounded-md border px-3 py-2 text-xs ${auditAll.error ? "border-red-300 bg-status-fail-bg text-status-fail-text" : "border-green-300 text-status-pass-text"}`}
            >
              {auditAll.message}
            </div>
          )}
          <ResponsiveTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.theme._id}
            theadClassName="bg-primary-tint text-primary-tint-text"
            rowClassName={(r) => {
              const tone = rowTone(r);
              return tone ? ROW_TONE_CLASS[tone] : "";
            }}
          />
        </div>
      )}

      {!loading && <UnderDevelopmentSection rows={devRows} onChanged={load} />}

      {!loading && rows.length > 0 && (
        <div className="flex flex-col gap-2">
          <div>
            <h2 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">Compare Themes</h2>
            <p className="mt-1 text-sm text-zinc-500">Features, future-update opportunities, and performance across every theme&apos;s latest audit.</p>
          </div>
          <ResponsiveTable columns={comparisonColumns} rows={rows} rowKey={(r) => r.theme._id} theadClassName="bg-primary-tint text-primary-tint-text" />
        </div>
      )}

      {!loading && rows.length > 0 && (
        <FeatureSuggestions
          themes={rows.map((r) => ({
            name: r.theme.name,
            themeStoreFeatures: r.theme.themeStoreFeatures,
            detections: r.latestAudit?.enhancementDetections,
            liveFeatures: r.latestAudit?.liveFeatures,
          }))}
        />
      )}

      {!loading && rows.length > 0 && (
        <div className="flex flex-col gap-2">
          <div>
            <h2 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">Feature Availability</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Every feature in the catalog, per theme: from the theme&apos;s code, its live demo stores (read on each audit) and its Shopify Theme Store
              listing. Hover a check to see which sources found it.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> Available (found in the code or listed on the Theme Store; not seen on the
                live demo store)
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-2.5 py-1 font-medium text-white ring-1 ring-emerald-600/40">
                <span className="inline-block h-2 w-2 rounded-full bg-white" /> Seen on the live demo store
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 font-medium text-amber-700 ring-1 ring-amber-500/40 dark:text-amber-300">
                <span className="inline-block h-2 w-2 rounded-full bg-amber-500" /> Listed on the Theme Store but not found in the code: worth a second look
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-500/10 px-2.5 py-1 font-medium text-zinc-600 ring-1 ring-zinc-500/20 dark:text-zinc-300">
                <span className="inline-block h-1 w-1 rounded-full bg-zinc-400" /> Not available
              </span>
            </div>
          </div>
          <FeatureMatrixTable rows={rows} />
        </div>
      )}
    </PageContainer>
  );
}
