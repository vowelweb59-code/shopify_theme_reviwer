"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/app/_components/ui/Button";
import { useApi } from "@/app/analytics/_components/useApi";
import { formatDateTime } from "@/app/_components/formatDate";
import { SectionTitle } from "./shared";

type ThemeSheet = { id: string; name: string; url: string; syncedAt: string | null; result: string | null; ok: boolean | null };

/** One row per theme: the address of its sales Google Sheet, Save, and "Read now". The app also reads them by itself once a day. */
export function GoogleSheetsPanel({ onImported }: { onImported: () => void }) {
  const sheets = useApi<{ themes: ThemeSheet[] }>("/api/sales/google-sheets");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function call(key: string, init: RequestInit, after?: () => void) {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch("/api/sales/google-sheets", { ...init, headers: { "Content-Type": "application/json" } });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "Request failed.");
      after?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(null);
      sheets.reload();
    }
  }

  const themes = sheets.data?.themes ?? [];
  return (
    <section className="flex flex-col gap-3">
      <SectionTitle
        title="Google Sheets"
        description="Paste each theme's sales sheet address. The app reads it with the Google account connected in Settings > Service Chat (the sheet must be shared with that account), imports every tab that is a sales table, and skips rows it already has. It checks again once a day, so the monthly update arrives by itself."
      />
      {error && (
        <p role="alert" className="text-sm text-status-fail-text">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface p-4">
        {sheets.loading && !sheets.data && <p className="text-sm text-zinc-500">Loading…</p>}
        {themes.map((t) => {
          const value = drafts[t.id] ?? t.url;
          const changed = value.trim() !== t.url;
          return (
            <div key={t.id} className="flex flex-col gap-1 border-b border-border-subtle pb-2 last:border-b-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-24 shrink-0 text-sm font-medium">{t.name}</span>
                <input
                  type="url"
                  value={value}
                  placeholder="https://docs.google.com/spreadsheets/d/…"
                  onChange={(e) => setDrafts((d) => ({ ...d, [t.id]: e.target.value }))}
                  aria-label={`${t.name} sales sheet address`}
                  className="min-w-0 flex-1 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!changed}
                  loading={busy === `save:${t.id}`}
                  onClick={() =>
                    call(`save:${t.id}`, { method: "PUT", body: JSON.stringify({ themeId: t.id, url: value }) }, () =>
                      setDrafts((d) => {
                        const next = { ...d };
                        delete next[t.id];
                        return next;
                      })
                    )
                  }
                >
                  Save
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!t.url || changed}
                  loading={busy === `read:${t.id}`}
                  onClick={() => call(`read:${t.id}`, { method: "POST", body: JSON.stringify({ themeId: t.id }) }, onImported)}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  Read now
                </Button>
              </div>
              {t.result && (
                <p className={`pl-[6.5rem] text-xs ${t.ok === false ? "text-status-fail-text" : "text-zinc-500"}`}>
                  {t.syncedAt ? `${formatDateTime(t.syncedAt)}: ` : ""}
                  {t.result}
                </p>
              )}
            </div>
          );
        })}
        {themes.some((t) => t.url) && (
          <div className="pt-1">
            <Button size="sm" loading={busy === "all"} onClick={() => call("all", { method: "POST", body: JSON.stringify({}) }, onImported)}>
              Read all sheets now
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
