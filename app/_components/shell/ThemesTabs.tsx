"use client";

import { usePathname } from "next/navigation";
import { BadgeDollarSign, ChartColumn, Megaphone, MessageSquareText, Palette, Scale, Store, UsersRound } from "lucide-react";
import { Tabs } from "@/app/_components/ui/Tabs";

// Themes, Product Team, Sales, Analytics and the Shopify Theme Store are one section (owner 2026-11-30). They keep their own addresses;
// this tab bar sits on top of each of them. A theme's or a project's own page (/themes/<id>, /projects/<id>) has no bar.
const TABS = [
  { href: "/themes", label: "Themes", icon: Palette, hint: "Audit and compare your themes, and the audit rules" },
  { href: "/projects", label: "Product Team", icon: UsersRound, hint: "Theme projects, deadlines, the team and current work" },
  { href: "/reviews", label: "Reviews", icon: MessageSquareText, hint: "Every customer per theme, with or without a Theme Store review" },
  {
    href: "/cost-vs-earning",
    label: "Cost vs Earning",
    icon: Scale,
    group: true,
    hint: "What each theme cost to make against what it earned in a sales period",
  },
  { href: "/google-ads", label: "Google Ads", icon: Megaphone, hint: "Each Google Ads account's balance, this month's spend and budget, and spend by theme" },
  { href: "/sales", label: "Sales", icon: BadgeDollarSign, hint: "Theme sales next to GA4 Try Theme clicks and installs" },
  { href: "/analytics", label: "Analytics", icon: ChartColumn, group: true, hint: "GA4 traffic, installs and geography per theme" },
  { href: "/demo-store", label: "Theme Store", icon: Store, hint: "Theme Store listings, rankings and demo stores" },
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
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 pt-5">
      <Tabs
        label="Themes section"
        variant="underline"
        items={TABS.map((t) => ({
          id: t.href,
          href: t.href,
          label: t.label,
          title: t.hint,
          icon: <t.icon className="h-4 w-4 shrink-0" aria-hidden />,
          separatorBefore: "group" in t,
        }))}
        activeId={activeTop}
      />
      {on(pathname, "/themes") && (
        <Tabs
          label="Themes pages"
          size="sm"
          items={THEME_SUB_TABS.map((t) => ({ id: t.href, href: t.href, label: t.label }))}
          activeId={pathname.startsWith("/insights") ? "/insights" : "/themes"}
        />
      )}
    </div>
  );
}
