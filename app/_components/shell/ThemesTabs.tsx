"use client";

import { usePathname } from "next/navigation";
import { Tabs } from "@/app/_components/ui/Tabs";

// Themes, Product Team, Sales, Analytics and the Shopify Theme Store are one section (owner 2026-11-30). They keep their own addresses;
// this tab bar sits on top of each of them. A theme's or a project's own page (/themes/<id>, /projects/<id>) has no bar.
const TABS = [
  { href: "/themes", label: "Themes", hint: "Audit and compare your themes, and the audit rules" },
  { href: "/projects", label: "Product Team", hint: "Theme projects, deadlines, the team and current work" },
  { href: "/reviews", label: "Reviews", hint: "Every customer per theme, with or without a Theme Store review" },
  { href: "/cost-vs-earning", label: "Cost vs Earning", hint: "What each theme cost to make against what it earned in a sales period" },
  { href: "/google-ads", label: "Google Ads", hint: "Each Google Ads account's balance, this month's spend and budget, and spend by theme" },
  { href: "/sales", label: "Sales", hint: "Theme sales next to GA4 Try Theme clicks and installs" },
  { href: "/analytics", label: "Analytics", hint: "GA4 traffic, installs and geography per theme" },
  { href: "/demo-store", label: "Shopify Theme Store", hint: "Theme Store listings, rankings and demo stores" },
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
  const activeTop = TABS.find((t) => on(pathname, t.href))?.href ?? null;
  return (
    <div className="mx-auto w-full max-w-6xl space-y-3 px-6 pt-6">
      <Tabs label="Themes section" full items={TABS.map((t) => ({ id: t.href, href: t.href, label: t.label, title: t.hint }))} activeId={activeTop} />
      {on(pathname, "/themes") && (
        <Tabs
          label="Themes pages"
          variant="chips"
          size="sm"
          items={THEME_SUB_TABS.map((t) => ({ id: t.href, href: t.href, label: t.label }))}
          activeId={pathname.startsWith("/insights") ? "/insights" : "/themes"}
        />
      )}
    </div>
  );
}
