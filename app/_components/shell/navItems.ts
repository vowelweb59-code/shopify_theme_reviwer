import { Briefcase, Search, Palette, Settings } from "lucide-react";

export type NavItem = { href: string; label: string; icon: typeof Palette; also?: readonly string[] };

export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/themes",
    label: "Themes",
    icon: Palette,
    also: ["/projects", "/reviews", "/cost-vs-earning", "/google-ads", "/sales", "/analytics", "/demo-store", "/insights"],
  },
  { href: "/service", label: "Service Team", icon: Briefcase },
  { href: "/crawl-hunt", label: "Crawl Hunt", icon: Search },
];

// Pinned to the bottom of the menu, apart from the two workspaces.
export const FOOTER_ITEMS: readonly NavItem[] = [{ href: "/settings", label: "Settings", icon: Settings }];
