"use client";

import Link from "next/link";
import { Brand } from "./Brand";
import { FOOTER_ITEMS, NAV_ITEMS } from "./navItems";
import { NavLinks } from "./NavLinks";
import { SignOutButton } from "./SignOutButton";

export function Sidebar({ authEnabled }: { authEnabled: boolean }) {
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border-subtle bg-surface-sidebar md:flex">
      <div className="border-b border-border-subtle px-4 py-4">
        <Link href="/themes">
          <Brand />
        </Link>
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">Workspace</p>
        <NavLinks items={NAV_ITEMS} />
      </nav>
      <div className="flex flex-col gap-1 border-t border-border-subtle px-3 py-3">
        <nav aria-label="Footer" className="flex flex-col gap-1">
          <NavLinks items={FOOTER_ITEMS} />
        </nav>
        {authEnabled ? <SignOutButton /> : <p className="px-3 py-1 text-xs text-zinc-500">Internal tool</p>}
      </div>
    </aside>
  );
}
