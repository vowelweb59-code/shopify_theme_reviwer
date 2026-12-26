import { ShieldCheck } from "lucide-react";

/** The app's mark and name, at the top of the sidebar and of the phone top bar. */
export function Brand() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <ShieldCheck className="h-4.5 w-4.5" aria-hidden />
      </span>
      <span className="text-sm font-semibold leading-tight tracking-tight text-zinc-950 dark:text-zinc-50">Shopify Theme Auditor</span>
    </span>
  );
}
