import { Briefcase, Search, Palette, Settings } from "lucide-react";

type NavItem = { href: string; label: string; icon: typeof Palette; also?: readonly string[] };

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/themes", label: "Themes", icon: Palette, also: ["/projects", "/reviews", "/sales", "/analytics", "/demo-store", "/insights"] },
  { href: "/service", label: "Service Team", icon: Briefcase },
  { href: "/crawl-hunt", label: "Crawl Hunt", icon: Search },
  { href: "/settings", label: "Settings", icon: Settings },
];

// Audit Rules moved inside Themes >> Themes (owner 2026-11-30), so the footer menu is empty and hidden.
export const FOOTER_ITEMS: readonly NavItem[] = [];
