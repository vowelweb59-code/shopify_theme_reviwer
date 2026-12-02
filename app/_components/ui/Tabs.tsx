"use client";

import Link from "next/link";
import type { ReactNode } from "react";

// The one tab component of the app (owner 2026-12-02: "the tabs all over the app don't look good, create a new modular UI"; style chosen by the
// owner: a segmented track). Every tab bar renders through it, so a change here changes them all.
//  - variant "track": tabs sit in a soft rounded track, the active one is a raised pill. Section bars, page tabs, sub tabs.
//  - variant "chips": separate outlined pills, the active one tinted. Queues and filters that sit inside a page.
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
};

type Props = {
  items: readonly TabItem[];
  activeId: string | null;
  /** Called by state tabs (items without `href`). */
  onSelect?: (id: string) => void;
  variant?: "track" | "chips";
  size?: "md" | "sm";
  /** Accessible name of the bar. */
  label: string;
  /** Stretch the track over the full width (section bars); default is to hug the tabs. */
  full?: boolean;
  className?: string;
};

const TRACK = "rounded-xl border border-border-subtle bg-surface-muted p-1";
const SIZE = { md: "px-3.5 py-1.5 text-sm", sm: "px-2.5 py-1 text-xs" } as const;

function itemClass(variant: "track" | "chips", size: "md" | "sm", active: boolean): string {
  const base = `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${SIZE[size]}`;
  if (variant === "chips") {
    return `${base} rounded-full border ${
      active
        ? "border-transparent bg-primary-tint font-medium text-primary-tint-text"
        : "border-border-subtle text-zinc-600 hover:bg-surface-muted hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
    }`;
  }
  return `${base} rounded-lg ${
    active
      ? "bg-surface font-semibold text-zinc-900 shadow-sm ring-1 ring-border-subtle dark:text-zinc-50"
      : "text-zinc-500 hover:bg-surface/60 hover:text-zinc-800 dark:hover:text-zinc-200"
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
  const wrap = variant === "track" ? `${TRACK} ${full ? "flex w-full" : "inline-flex max-w-full"} gap-1 overflow-x-auto` : "flex flex-wrap items-center gap-2";
  return (
    <nav aria-label={label} className={`${wrap} ${className}`}>
      {items.map((item) => {
        const active = item.id === activeId;
        const cls = itemClass(variant, size, active);
        return item.href ? (
          <Link key={item.id} href={item.href} aria-current={active ? "page" : undefined} title={item.title} className={cls}>
            <Inner item={item} active={active} />
          </Link>
        ) : (
          <button key={item.id} type="button" aria-pressed={active} title={item.title} onClick={() => onSelect?.(item.id)} className={cls}>
            <Inner item={item} active={active} />
          </button>
        );
      })}
    </nav>
  );
}
