"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Themes, Product Team, Sales, Analytics and the Shopify Theme Store are one section (owner 2026-11-30). They keep their own addresses;
// this tab bar sits on top of each of them. A theme's or a project's own page (/themes/<id>, /projects/<id>) has no bar.
const TABS = [
  { href: "/themes", label: "Themes", hint: "Audit and compare your themes, and the audit rules" },
  { href: "/projects", label: "Product Team", hint: "Theme projects, deadlines, the team, current work and attendance" },
  { href: "/reviews", label: "Reviews", hint: "Every customer per theme, with or without a Theme Store review" },
  { href: "/sales", label: "Sales", hint: "Theme sales next to GA4 Try Theme clicks and installs" },
  { href: "/analytics", label: "Analytics", hint: "GA4 traffic, installs and geography per theme" },
  { href: "/demo-store", label: "Shopify Theme Store", hint: "Theme Store listings, rankings, demo stores and the App Store" },
] as const;

// Themes >> Themes has two pages of its own: the theme list and Audit Rules (/insights, owner 2026-11-30).
const THEME_SUB_TABS = [
  { href: "/themes", label: "All themes" },
  { href: "/insights", label: "Audit Rules" },
] as const;

const on = (pathname: string, href: string) => {
  if (href === "/themes") return pathname === "/themes" || pathname === "/insights" || pathname.startsWith("/insights/");
  if (href === "/projects") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
};

export function ThemesTabs() {
  const pathname = usePathname();
  if (!TABS.some((t) => on(pathname, t.href))) return null;
  return (
    <div className="mx-auto w-full max-w-6xl px-6 pt-6">
      <nav aria-label="Themes section" className="flex gap-1 overflow-x-auto border-b border-border-subtle">
        {TABS.map((t) => {
          const active = on(pathname, t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              title={t.hint}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium ${active ? "border-primary text-primary" : "border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300"}`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      {on(pathname, "/themes") && (
        <nav aria-label="Themes pages" className="mt-3 flex gap-2">
          {THEME_SUB_TABS.map((t) => {
            const active = t.href === "/themes" ? pathname === "/themes" : pathname.startsWith("/insights");
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-full border px-3 py-1 text-sm ${active ? "border-transparent bg-primary-tint font-medium text-primary-tint-text" : "border-border-subtle text-zinc-600 hover:bg-surface-muted dark:text-zinc-400"}`}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
