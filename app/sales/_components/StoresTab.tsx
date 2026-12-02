"use client";

import { ExternalLink, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/app/_components/ui/Button";
import { ResponsiveTable, type TableColumn } from "@/app/_components/ui/Table";
import { useApi } from "@/app/analytics/_components/useApi";
import { formatDateTime } from "@/app/_components/formatDate";
import { SectionTitle } from "./shared";

type Store = {
  id: string;
  themeId: string;
  themeName: string;
  presetOptions: string[];
  shopDomain: string;
  shopName: string;
  netSales: number;
  lastSaleAt: string | null;
  status: "pending" | "live" | "password" | "unavailable" | "dropped" | "error";
  liveUrl: string | null;
  liveThemeName: string | null;
  liveSchemaName: string | null;
  detectedPreset: string | null;
  detectedSource: "theme_name" | "sheet" | "manual" | "none";
  manualPreset: string | null;
  preset: string | null;
  checkedAt: string | null;
  error: string | null;
};
type ThemePresets = { themeId: string; themeName: string; presets: string[] };
export type DetectionProgress = { running: boolean; total: number; done: number };

/** Extra choices for a store whose preset can't be known, alongside the theme's presets. */
const STATUS_PRESETS = ["Password", "Switched", "Closed"];
const CUSTOM = "__custom__";

const SOURCE: Record<Store["detectedSource"], string> = {
  theme_name: "from live theme name",
  sheet: "from the sheet",
  manual: "set by hand",
  none: "",
};

export function StoresTab({
  themeId,
  detection,
  onChanged,
  onRecheck,
}: {
  themeId: string;
  detection: DetectionProgress | null;
  onChanged: () => void;
  onRecheck: () => void;
}) {
  const { data, loading, reload } = useApi<{ stores: Store[]; themePresets?: ThemePresets[] }>(
    `/api/sales/stores${themeId ? `?themeId=${themeId}` : ""}#${detection?.done ?? 0}`
  );
  const [error, setError] = useState<string | null>(null);
  const stores = data?.stores ?? [];
  const themePresets = data?.themePresets ?? [];
  // Only stores that switched to another theme (owner 2026-12-02; also one set by hand to Switched), biggest first.
  const shown = stores
    .filter((s) => s.status === "dropped")
    .sort((a, b) => b.netSales - a.netSales || (a.shopName || a.shopDomain).localeCompare(b.shopName || b.shopDomain));

  async function setPreset(store: Store, value: string) {
    setError(null);
    const res = await fetch("/api/sales/stores", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: store.id, manualPreset: value || null }),
    });
    if (!res.ok) setError("Couldn't save that preset.");
    reload();
    onChanged();
  }

  const columns: TableColumn<Store>[] = [
    {
      key: "store",
      header: "Store",
      render: (s) => (
        <div className="min-w-0">
          <p className="font-medium text-zinc-900 dark:text-zinc-100">{s.shopName || s.shopDomain}</p>
          <a
            href={s.liveUrl ?? `https://${s.shopDomain}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-primary"
          >
            {s.liveUrl ? new URL(s.liveUrl).host : s.shopDomain}
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        </div>
      ),
      sortValue: (s) => (s.shopName || s.shopDomain).toLowerCase(),
    },
    {
      key: "theme",
      header: "Switched from",
      render: (s) => <span className="font-medium text-zinc-900 dark:text-zinc-100">{s.themeName || "—"}</span>,
      sortValue: (s) => s.themeName.toLowerCase(),
    },
    { key: "sales", header: "Sales", render: (s) => <span className="tabular-nums">{s.netSales}</span>, sortValue: (s) => s.netSales, className: "text-right" },
    {
      key: "to",
      header: "Switched to",
      render: (s) => {
        const to = s.liveSchemaName ?? s.liveThemeName;
        return (
          <div>
            <span className="font-medium text-zinc-900 dark:text-zinc-100">{to ?? "—"}</span>
            {s.liveSchemaName && s.liveThemeName && s.liveThemeName !== s.liveSchemaName && <p className="text-xs text-zinc-500">named “{s.liveThemeName}”</p>}
          </div>
        );
      },
      sortValue: (s) => s.liveSchemaName ?? s.liveThemeName ?? "",
    },
    {
      key: "preset",
      header: "Preset",
      render: (s) => (
        <div>
          <PresetPicker store={s} themePresets={themePresets} onSave={(value) => setPreset(s, value)} />
          <p className="mt-0.5 text-xs text-zinc-500">{s.manualPreset ? SOURCE.manual : SOURCE[s.detectedSource]}</p>
        </div>
      ),
      sortValue: (s) => s.preset ?? "~",
    },
    {
      key: "checked",
      header: "Checked",
      render: (s) => <span className="text-xs text-zinc-500">{s.checkedAt ? formatDateTime(s.checkedAt) : "—"}</span>,
      sortValue: (s) => s.checkedAt ?? "",
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <SectionTitle
        title={`Switched stores (${shown.length})`}
        description="Stores that bought one of our themes and now run another theme: the theme they bought (Switched from) and the theme they run today (Switched to). Biggest sales first."
        action={
          <Button variant="secondary" size="sm" onClick={onRecheck} loading={detection?.running}>
            {!detection?.running && <RefreshCw className="h-3.5 w-3.5" aria-hidden />}
            {detection?.running ? `Checking stores ${detection.done}/${detection.total}` : "Re-check all stores"}
          </Button>
        }
      />
      {error && <p className="text-sm text-status-fail-text">{error}</p>}
      <ResponsiveTable columns={columns} rows={shown} rowKey={(s) => s.id} emptyMessage={loading ? "Loading…" : "No switched stores."} pageSize={30} />
    </section>
  );
}

/** Preset dropdown: the theme's presets, the status choices, or a name typed by hand. */
function PresetPicker({ store, themePresets, onSave }: { store: Store; themePresets: ThemePresets[]; onSave: (value: string) => Promise<void> }) {
  const otherThemes = themePresets.filter((t) => t.themeId !== store.themeId && t.presets.length > 0);
  const known = [...store.presetOptions, ...otherThemes.flatMap((t) => t.presets), ...STATUS_PRESETS];
  const isCustom = !!store.manualPreset && !known.some((p) => p.toLowerCase() === store.manualPreset!.toLowerCase());
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  // A choice from the dropdown waits here until Save is pressed, so a
  // misclick doesn't overwrite the saved preset.
  const [pending, setPending] = useState<string | null>(null);
  const saved = store.manualPreset ?? "";
  const dirty = pending !== null && pending !== saved;
  const label = store.shopName || store.shopDomain;

  async function save(value: string) {
    setSaving(true);
    try {
      await onSave(value);
      setTyping(false);
      setPending(null);
    } finally {
      setSaving(false);
    }
  }

  if (typing) {
    return (
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) void save(draft.trim());
        }}
      >
        <label className="sr-only" htmlFor={`preset-name-${store.id}`}>
          Preset name for {label}
        </label>
        <input
          id={`preset-name-${store.id}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={100}
          autoFocus
          placeholder="Preset name"
          className="w-32 rounded-md border border-border-strong bg-surface px-2 py-1 text-sm"
        />
        <Button type="submit" size="sm" loading={saving} disabled={!draft.trim()}>
          Save
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => setTyping(false)}>
          Cancel
        </Button>
      </form>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <label className="sr-only" htmlFor={`preset-${store.id}`}>
        Preset for {label}
      </label>
      <select
        id={`preset-${store.id}`}
        value={pending ?? saved}
        disabled={saving}
        onChange={(e) => {
          if (e.target.value === CUSTOM) {
            setDraft(isCustom ? store.manualPreset! : "");
            setTyping(true);
          } else setPending(e.target.value);
        }}
        className="rounded-md border border-border-strong bg-surface px-2 py-1 text-sm"
      >
        <option value="">{store.detectedPreset ? `${store.detectedPreset} (auto)` : "Unknown"}</option>
        {isCustom && <option value={store.manualPreset!}>{store.manualPreset}</option>}
        <optgroup label={store.themeName ? `${store.themeName} presets` : "Presets"}>
          {store.presetOptions.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </optgroup>
        {otherThemes.map((t) => (
          <optgroup key={t.themeId} label={`${t.themeName} presets`}>
            {t.presets.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </optgroup>
        ))}
        <optgroup label="Store status">
          {STATUS_PRESETS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </optgroup>
        <option value={CUSTOM}>Type a name…</option>
      </select>
      {dirty && (
        <>
          <Button type="button" size="sm" loading={saving} onClick={() => void save(pending!)}>
            Save
          </Button>
          <Button type="button" size="sm" variant="secondary" disabled={saving} onClick={() => setPending(null)}>
            Cancel
          </Button>
        </>
      )}
    </div>
  );
}
