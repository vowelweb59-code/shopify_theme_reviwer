"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BarChart3 } from "lucide-react";
import { EmptyState, ErrorState } from "@/app/_components/ui/EmptyState";
import type { PublicAnalyticsTheme } from "@/lib/analytics/themes";
import { DashboardControls, type ThemeOption } from "./DashboardControls";
import { FilterBar } from "./FilterBar";
import { useApi } from "./useApi";
import { useDashboardParams } from "./useDashboardParams";
import { Tabs } from "@/app/_components/ui/Tabs";

export const ANALYTICS_SECTIONS = [
  { href: "/analytics", label: "Overview" },
  { href: "/analytics/geography", label: "Geography" },
  { href: "/analytics/pages", label: "Pages" },
  { href: "/analytics/installs", label: "Installs" },
] as const;

/**
 * Shared frame for every /analytics page: title, the global controls
 * (theme, date range, comparison), the filter bar, and section links that
 * carry the current selection along. Pages render below it and read the
 * same URL state. With no theme mapped yet, the empty state replaces them.
 */
export function AnalyticsShell({ children }: { children: ReactNode }) {
  const { params, setParams, ready, linkQuery } = useDashboardParams();
  const pathname = usePathname();
  const themesApi = useApi<{ themes: PublicAnalyticsTheme[] }>("/api/analytics/themes");

  const themeOptions: ThemeOption[] = (themesApi.data?.themes ?? [])
    .filter((t) => t.isActive)
    .map((t) => ({ slug: t.slug, name: t.name, mapped: Boolean(t.ga4PropertyId) }));
  const noThemesConnected = themesApi.data !== null && !themeOptions.some((t) => t.mapped);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold text-zinc-950 dark:text-zinc-50">Analytics</h1>
        <p className="mt-1 max-w-2xl text-sm text-zinc-500">
          Try Theme clicks and theme installs, from each theme&apos;s GA4 property. Figures are read from the synced copy in this app, not live from GA4.
        </p>
      </div>

      {themesApi.error && <ErrorState title="Couldn't load the theme list" description={themesApi.error} />}

      {noThemesConnected ? (
        <EmptyState
          icon={BarChart3}
          title="No themes are connected to GA4 yet"
          description="Connect a Google account and map each theme to its GA4 property. Its full history syncs automatically."
          action={
            <Link href="/settings?tab=analytics" className="text-sm font-medium text-primary underline-offset-2 hover:underline">
              Go to Settings → GA4 Analytics
            </Link>
          }
        />
      ) : (
        <>
          <DashboardControls params={params} onChange={setParams} themes={themeOptions} />
          <FilterBar params={params} onChange={setParams} />

          <Tabs
            label="Analytics sections"
            variant="underline"
            items={ANALYTICS_SECTIONS.map((s) => ({ id: s.href, href: linkQuery ? `${s.href}?${linkQuery}` : s.href, label: s.label }))}
            activeId={pathname}
          />

          {ready ? children : <p className="text-sm text-zinc-500">Choose a start and end date, then Apply.</p>}
        </>
      )}
    </div>
  );
}
