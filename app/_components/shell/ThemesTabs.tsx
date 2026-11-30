"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Themes, Sales and Analytics are one section (owner 2026-11-30: Sales moved inside Themes, Analytics inside Sales). They keep their own addresses;
// this tab bar sits on top of each of them. A theme's own page (/themes/<id>) has no bar.
const TABS = [
  { href: "/themes", label: "Themes", hint: "Audit and compare your themes" },
  { href: "/sales", label: "Sales", hint: "Theme sales next to GA4 Try Theme clicks and installs" },
  { href: "/analytics", label: "Analytics", hint: "GA4 traffic, installs and geography per theme" },
] as const;

const on = (pathname: string, href: string) => (href === "/themes" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

export function ThemesTabs() {
  const pathname = usePathname();
  if (!TABS.some((t) => on(pathname, t.href))) return null;
  return (
    <div className="mx-auto w-full max-w-6xl px-6 pt-6">
      <nav aria-label="Themes section" className="flex gap-1 border-b border-border-subtle">
        {TABS.map((t) => {
          const active = on(pathname, t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              title={t.hint}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${active ? "border-primary text-primary" : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"}`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
