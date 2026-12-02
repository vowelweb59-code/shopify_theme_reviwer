"use client";

import { useState } from "react";
import { Card, CardHeader } from "@/app/_components/ui/Card";
import type { FilterParam } from "@/lib/analytics/engine/filters";
import type { BreakdownSort } from "@/lib/analytics/engine/params";
import { BreakdownTable } from "./BreakdownTable";
import { FILTER_LABELS } from "./FilterBar";
import { Tabs } from "@/app/_components/ui/Tabs";

/**
 * One analytics section (Geography, Pages): a card with a
 * dimension switcher and that dimension's breakdown table. One table at a
 * time, so a page load is one request, not one per dimension.
 */
export function BreakdownSection({
  title,
  description,
  dimensions,
  defaultSort,
  byTheme = false,
}: {
  title: string;
  description: string;
  dimensions: FilterParam[];
  defaultSort?: BreakdownSort;
  /** With All Themes selected, show one row per value and theme. */
  byTheme?: boolean;
}) {
  const [dimension, setDimension] = useState<FilterParam>(dimensions[0]);
  return (
    <Card>
      <CardHeader
        title={title}
        description={description}
        action={
          dimensions.length > 1 && (
            <Tabs
              label={`${title} dimension`}
              size="sm"
              items={dimensions.map((d) => ({ id: d, label: FILTER_LABELS[d] }))}
              activeId={dimension}
              onSelect={(id) => setDimension(id as typeof dimension)}
            />
          )
        }
      />
      <BreakdownTable key={dimension} dimension={dimension} defaultSort={defaultSort} byTheme={byTheme} />
    </Card>
  );
}
