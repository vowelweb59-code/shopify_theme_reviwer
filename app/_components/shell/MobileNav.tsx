"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { FOOTER_ITEMS, NAV_ITEMS } from "./navItems";
import { SignOutButton } from "./SignOutButton";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Top bar + slide-in drawer, shown only below md. Radix Dialog supplies the focus trap and Escape-to-close for the drawer. */
export function MobileNav({ authEnabled }: { authEnabled: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-4 py-3 md:hidden">
      <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">Shopify Theme Auditor</span>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <button
            type="button"
            aria-label="Open navigation menu"
            className="rounded-md p-1.5 text-zinc-600 hover:bg-black/[.04] dark:text-zinc-400 dark:hover:bg-white/[.06]"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
          <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-64 max-w-[80vw] flex-col bg-surface-sidebar shadow-lg focus:outline-none">
            <div className="flex items-center justify-between px-4 py-4">
              <Dialog.Title className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">Menu</Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  className="rounded-md p-1 text-zinc-400 hover:bg-black/[.04] dark:hover:bg-white/[.06]"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </Dialog.Close>
            </div>
            <nav aria-label="Main" className="flex flex-col gap-0.5 px-2">
              {NAV_ITEMS.map((item) => {
                const active = [item.href, ...(item.also ?? [])].some((h) => isActive(pathname, h));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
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
            <nav aria-label="Footer" className="mt-auto flex flex-col gap-0.5 border-t empty:hidden border-border-subtle px-2 py-2">
              {FOOTER_ITEMS.map((item) => {
                const active = [item.href, ...(item.also ?? [])].some((h) => isActive(pathname, h));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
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
            {authEnabled && (
              <div className="border-t border-border-subtle px-2 py-2">
                <SignOutButton />
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
