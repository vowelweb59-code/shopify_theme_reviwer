"use client";

import { usePathname } from "next/navigation";
import { FolderKanban, Gauge, MessagesSquare, Undo2 } from "lucide-react";
import { Tabs } from "@/app/_components/ui/Tabs";

// The Service Team section's own tab strip: every page under /service sits behind it, apart from the theme team's pages.
// Owner, 2026-11-16: only the projects overview is shown for now; the other tabs are hidden (their pages still exist and open by
// URL) and will be brought back one at a time by moving them into VISIBLE.
const VISIBLE = new Set(["/service", "/service/performance", "/service/space-scan", "/service/re-approach"]);
const ALL_TABS = [
  { href: "/service", label: "Projects", exact: true },
  { href: "/service/performance", label: "Team performance" },
  { href: "/service/space-scan", label: "Live Project Chat Summary" },
  { href: "/service/re-approach", label: "Approach again" },
  { href: "/service/projects", label: "Projects" },
  { href: "/service/team", label: "Team" },
  { href: "/service/departments", label: "Departments" },
  { href: "/service/review", label: "Review hours", exact: true },
  { href: "/service/review/clients", label: "Clients" },
  { href: "/service/review/profiles", label: "Upwork profiles" },
  { href: "/service/review/senders", label: "Chat senders" },
  { href: "/service/chat", label: "Chat sync" },
];
const TABS = ALL_TABS.filter((t) => VISIBLE.has(t.href));
const ICONS: Record<string, typeof Gauge> = {
  "/service": FolderKanban,
  "/service/performance": Gauge,
  "/service/space-scan": MessagesSquare,
  "/service/re-approach": Undo2,
};

export function ServiceNav() {
  const pathname = usePathname();
  const activeId = TABS.find((t) => (t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(`${t.href}/`)))?.href ?? null;
  const items = TABS.map((t) => {
    const Icon = ICONS[t.href];
    return { id: t.href, href: t.href, label: t.label, icon: Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden /> };
  });
  return <Tabs label="Service team" variant="underline" items={items} activeId={activeId} />;
}
