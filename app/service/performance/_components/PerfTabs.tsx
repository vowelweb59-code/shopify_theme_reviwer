"use client";

import { usePathname } from "next/navigation";
import { Tabs } from "@/app/_components/ui/Tabs";

// Internal tabs of the Team performance section (owner, 2026-11-20): Overview (this week's availability and occupancy) and Members (every
// member's whole record). A member's own page sits under Members.
const TABS = [
  { href: "/service/performance", label: "Overview", exact: true },
  { href: "/service/performance/members", label: "Members" },
];

export function PerfTabs() {
  const pathname = usePathname();
  // A member's page (/service/performance/<name>) belongs to Members.
  const onMember =
    pathname.startsWith("/service/performance/") && pathname !== "/service/performance/members" && !pathname.startsWith("/service/performance/members/");
  const activeId = onMember
    ? "/service/performance/members"
    : (TABS.find((t) => (t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`)))?.href ?? null);
  return <Tabs label="Team performance" items={TABS.map((t) => ({ id: t.href, href: t.href, label: t.label }))} activeId={activeId} />;
}
