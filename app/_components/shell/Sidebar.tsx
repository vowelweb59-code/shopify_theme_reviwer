"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FOOTER_ITEMS, NAV_ITEMS } from "./navItems";
import { SignOutButton } from "./SignOutButton";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({ authEnabled }: { authEnabled: boolean }) {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-border-subtle bg-surface-sidebar md:flex">
      <div className="px-4 py-5">
        <Link href="/themes" className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
          Shopify Theme Auditor
        </Link>
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 px-2">
        {NAV_ITEMS.map((item) => {
          const active = [item.href, ...(item.also ?? [])].some((h) => isActive(pathname, h));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                active
                  ? "bg-primary-tint font-medium text-primary-tint-text"
                  : "text-zinc-600 hover:bg-black/[.04] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[.04] dark:hover:text-zinc-100"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <nav aria-label="Footer" className="flex flex-col gap-0.5 border-t empty:hidden border-border-subtle px-2 py-2">
        {FOOTER_ITEMS.map((item) => {
          const active = [item.href, ...(item.also ?? [])].some((h) => isActive(pathname, h));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                active
                  ? "bg-primary-tint font-medium text-primary-tint-text"
                  : "text-zinc-600 hover:bg-black/[.04] hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/[.04] dark:hover:text-zinc-100"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-border-subtle px-2 py-2">
        {authEnabled ? <SignOutButton /> : <p className="px-2.5 py-1 text-xs text-zinc-500">Internal tool</p>}
      </div>
    </aside>
  );
}
