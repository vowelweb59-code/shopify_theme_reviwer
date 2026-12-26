"use client";

import Link from "next/link";
import { Fragment, type ReactNode } from "react";

// The one tab component of the app (owner 2026-12-02: "the tabs all over the app don't look good, create a new modular UI"; style chosen by the
// owner: a segmented track; redesigned 2026-12-26 as three levels). Every tab bar renders through it, so a change here changes them all.
//  - variant "underline": level 1, the pages of a section (and of one record). A baseline with the active tab underlined in the accent colour.
//  - variant "track" (default): level 2, views and switches inside a page. A soft segmented control, the active one raised.
//  - variant "chips": level 3, filters and queues inside a view. Outlined pills, the active one tinted.
// An item with an `href` is a link (route tabs); without one it is a button and `onSelect` is called (state tabs).

export type TabItem = {
  id: string;
  label: ReactNode;
  /** A small badge after the label (a count). */
  count?: number | string | null;
  /** Makes the tab a link. */
  href?: string;
  title?: string;
  icon?: ReactNode;
  /** Colour dot before the label (e.g. a status colour), any CSS colour or a Tailwind bg class. */
  dotClass?: string;
  /** Underline bars only: a thin divider before this tab, to group related tabs. */
  separatorBefore?: boolean;
};

type Props = {
  items: readonly TabItem[];
  activeId: string | null;
  /** Called by state tabs (items without `href`). */
  onSelect?: (id: string) => void;
  variant?: "underline" | "track" | "chips";
  size?: "md" | "sm";
  /** Accessible name of the bar. */
  label: string;
  /** Stretch the track over the full width; default is to hug the tabs. An underline bar is always full width. */
  full?: boolean;
  className?: string;
};

const TRACK = "rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800/60";
const SIZE = { md: "px-3 py-1.5 text-sm", sm: "px-2.5 py-1 text-xs" } as const;

function itemClass(variant: "underline" | "track" | "chips", size: "md" | "sm", active: boolean): string {
  const base = `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${SIZE[size]}`;
  if (variant === "underline") {
    // The focus ring sits inside the tab: the bar scrolls sideways, which would clip an outer one.
    return `relative inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-3 pb-3 pt-2 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full focus-visible:-outline-offset-2 ${
      active
        ? "text-zinc-950 after:bg-primary dark:text-zinc-50 [&_svg]:text-primary"
        : "text-zinc-500 hover:text-zinc-900 hover:after:bg-border-strong dark:text-zinc-400 dark:hover:text-zinc-100 [&_svg]:text-zinc-400"
    }`;
  }
  if (variant === "chips") {
    return `${base} rounded-full border ${
      active
        ? "border-transparent bg-primary-tint font-medium text-primary-tint-text"
        : "border-border-subtle text-zinc-600 hover:bg-surface-muted hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
    }`;
  }
  return `${base} rounded-md font-medium ${
    active
      ? "bg-surface text-zinc-950 shadow-sm ring-1 ring-border-subtle dark:bg-zinc-700 dark:text-zinc-50"
      : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
  }`;
}

function Inner({ item, active }: { item: TabItem; active: boolean }) {
  const hasCount = item.count !== undefined && item.count !== null && item.count !== "";
  return (
    <>
      {item.dotClass && <span aria-hidden className={`h-2 w-2 rounded-full ${item.dotClass}`} />}
      {item.icon}
      {item.label}
      {hasCount && (
        <span
          className={`rounded-full px-1.5 text-[11px] font-medium tabular-nums leading-5 ${
            active ? "bg-primary-tint text-primary-tint-text" : "bg-zinc-200/70 text-zinc-500 dark:bg-zinc-700/60 dark:text-zinc-400"
          }`}
        >
          {item.count}
        </span>
      )}
    </>
  );
}

export function Tabs({ items, activeId, onSelect, variant = "track", size = "md", label, full = false, className = "" }: Props) {
  const wrap = {
    // The baseline is an inset shadow, so the active underline can sit on it inside the scrolling box.
    underline: "flex w-full items-end gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--border-subtle)]",
    track: `${TRACK} ${full ? "flex w-full" : "inline-flex max-w-full self-start"} gap-0.5 overflow-x-auto`,
    chips: "flex flex-wrap items-center gap-2",
  }[variant];
  return (
    <nav aria-label={label} className={`${wrap} ${className}`}>
      {items.map((item) => {
        const active = item.id === activeId;
        const cls = itemClass(variant, size, active);
        const tab = item.href ? (
          <Link href={item.href} aria-current={active ? "page" : undefined} title={item.title} className={cls}>
            <Inner item={item} active={active} />
          </Link>
        ) : (
          <button type="button" aria-pressed={active} title={item.title} onClick={() => onSelect?.(item.id)} className={cls}>
            <Inner item={item} active={active} />
          </button>
        );
        return (
          <Fragment key={item.id}>
            {variant === "underline" && item.separatorBefore && <span aria-hidden className="mx-2 mb-3 h-4 w-px shrink-0 self-end bg-border-strong" />}
            {tab}
          </Fragment>
        );
      })}
    </nav>
  );
}
