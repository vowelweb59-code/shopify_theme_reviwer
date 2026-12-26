"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "./navItems";

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** The menu links, shared by the desktop sidebar and the phone drawer. */
export function NavLinks({ items, onNavigate }: { items: readonly NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return items.map((item) => {
    const active = [item.href, ...(item.also ?? [])].some((h) => isActive(pathname, h));
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
          active
            ? "bg-surface text-zinc-950 shadow-sm ring-1 ring-border-subtle before:absolute before:-left-3 before:top-2 before:bottom-2 before:w-1 before:rounded-r-full before:bg-primary dark:bg-white/[.06] dark:text-zinc-50"
            : "text-zinc-600 hover:bg-black/[.04] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[.04] dark:hover:text-zinc-100"
        }`}
      >
        <Icon
          className={`h-4 w-4 shrink-0 ${active ? "text-primary" : "text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300"}`}
          aria-hidden
        />
        {item.label}
      </Link>
    );
  });
}
