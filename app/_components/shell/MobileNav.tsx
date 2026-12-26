"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Brand } from "./Brand";
import { FOOTER_ITEMS, NAV_ITEMS } from "./navItems";
import { NavLinks } from "./NavLinks";
import { SignOutButton } from "./SignOutButton";

/** Top bar + slide-in drawer, shown only below md. Radix Dialog supplies the focus trap and Escape-to-close for the drawer. */
export function MobileNav({ authEnabled }: { authEnabled: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-4 py-3 md:hidden">
      <Brand />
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
            <nav aria-label="Main" className="flex flex-col gap-1 px-3">
              <NavLinks items={NAV_ITEMS} onNavigate={() => setOpen(false)} />
            </nav>
            <nav aria-label="Footer" className="mt-auto flex flex-col gap-1 border-t border-border-subtle px-3 py-3">
              <NavLinks items={FOOTER_ITEMS} onNavigate={() => setOpen(false)} />
            </nav>
            {authEnabled && (
              <div className="px-3 pb-3">
                <SignOutButton />
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
