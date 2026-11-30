import { Briefcase, Search, FolderKanban, Palette, ShieldCheck, Store, Settings } from "lucide-react";

type NavItem = { href: string; label: string; icon: typeof Palette; also?: readonly string[] };

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/themes", label: "Themes", icon: Palette, also: ["/sales", "/analytics"] },
  { href: "/projects", label: "Product Team", icon: FolderKanban },
  { href: "/service", label: "Service Team", icon: Briefcase },
  { href: "/crawl-hunt", label: "Crawl Hunt", icon: Search },
  { href: "/demo-store", label: "Shopify Theme Store", icon: Store },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** Reference pages kept out of the main list (owner, 2026-11-23): shown in the footer menu of the sidebar and the mobile drawer. */
export const FOOTER_ITEMS: readonly NavItem[] = [{ href: "/insights", label: "Audit Rules", icon: ShieldCheck }];
