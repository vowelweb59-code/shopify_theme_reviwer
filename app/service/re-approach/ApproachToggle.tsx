"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "@/lib/service/ui/client";

// One button on the Approach again page: put a client on / take it off the "do not approach" list.
export function ApproachToggle({ clientId, blocked }: { clientId: string; blocked: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    let note = "";
    if (!blocked) {
      const n = window.prompt("Why not approach this client again? (optional note)", "");
      if (n === null) return;
      note = n;
    }
    setBusy(true);
    setError(null);
    const r = await mutate("PUT", `/clients/${clientId}/do-not-approach`, { doNotApproach: !blocked, note });
    setBusy(false);
    if (!r.ok) setError(r.error);
    else router.refresh();
  }
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        disabled={busy}
        onClick={() => void go()}
        className="rounded-md border border-border-subtle bg-surface px-2.5 py-1 text-xs hover:bg-surface-muted disabled:opacity-60"
      >
        {busy ? "Saving…" : blocked ? "Allow again" : "Do not approach"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
