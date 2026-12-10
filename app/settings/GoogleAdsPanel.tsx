"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardHeader } from "@/app/_components/ui/Card";
import { Button } from "@/app/_components/ui/Button";
import { useApi } from "@/app/analytics/_components/useApi";

type Account = { id: string; name: string | null; manager: boolean; currency: string | null; error?: string };
type SyncResult = {
  at: string;
  sinceMonth: string;
  accounts: number;
  rowsWritten: number;
  totalUsd: number;
  unmapped: { campaign: string; usd: number; reason: string }[];
  problems: string[];
};
type Status = {
  configured: boolean;
  developerToken: boolean;
  connected: boolean;
  email?: string;
  error?: string;
  accounts?: Account[];
};
type AccountInfo = { account: string; currency: string; lifetime: number | null; balance: number | null; note: string; updated: string | null };
type Campaigns = {
  accountInfo: AccountInfo[];
  lastResult: SyncResult | null;
  lastSyncAt: string | null;
  lastSource: "api" | "sheet" | null;
  unmapped: SyncResult["unmapped"];
  maps: { id: string; text: string; themeId: string }[];
  themes: { themeId: string; name: string }[];
};

const when = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "never";
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const money = (n: number | null, currency: string) =>
  n === null
    ? "—"
    : new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency: currency || "USD", maximumFractionDigits: 0 }).format(n);
const select = "rounded-md border border-border-subtle bg-surface px-2 py-1 text-sm";
const send = (method: string, url: string, body?: unknown) =>
  fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async (r) => {
    const json = await r.json().catch(() => null);
    if (!r.ok) throw new Error(json?.error ?? `Request failed (${r.status}).`);
    return json;
  });

/** Google Ads connection and the daily spend read that fills the Google Ads column of Cost vs Earning (owner, 2026-12-10). */
export function GoogleAdsPanel() {
  const q = useSearchParams();
  const status = useApi<Status>("/api/ads");
  const campaigns = useApi<Campaigns>("/api/ads/campaigns");
  const sheet = useApi<{ sheetUrl: string | null; script: string }>("/api/ads/sheet");
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);
  const sheetValue = sheetUrl ?? sheet.data?.sheetUrl ?? "";
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const s = status.data;

  const reloadAll = () => {
    status.reload();
    campaigns.reload();
  };
  const sync = async (sinceMonth?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = (await send("POST", "/api/ads/sync", sinceMonth ? { sinceMonth } : {})) as { result: SyncResult };
      setMsg(`Read ${r.result.accounts} account(s): ${r.result.rowsWritten} theme-months, ${usd.format(r.result.totalUsd)}.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(false);
      reloadAll();
    }
  };
  const readSheet = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = (await send("POST", "/api/ads/sheet")) as { result: SyncResult };
      setMsg(`Read the sheet: ${r.result.accounts} account(s), ${r.result.rowsWritten} theme-months, ${usd.format(r.result.totalUsd)}.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(false);
      reloadAll();
    }
  };
  const place = async (campaign: string) => {
    const themeId = pick[campaign];
    if (!themeId) return;
    try {
      await send("POST", "/api/ads/campaigns", { text: campaign, themeId });
      setMsg("Placed. It counts from the next read.");
      reloadAll();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
    }
  };

  const outcome = q.get("ads");
  const last = campaigns.data?.lastResult ?? null;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-sm text-zinc-500">
        Fills the Google Ads column of Cost vs Earning. A campaign goes to the one theme whose name is in its name; the others are listed below to place by
        hand. Accounts billed in USD or INR are read (INR at each month&apos;s rate on the 7th).
      </p>
      {outcome === "connected" && (
        <p role="status" className="rounded-md bg-status-pass-bg p-3 text-sm text-status-pass-text">
          Google Ads connected as {q.get("adsAccount")}.
        </p>
      )}
      {outcome === "error" && (
        <p role="alert" className="rounded-md bg-status-fail-bg p-3 text-sm text-status-fail-text">
          {q.get("adsError")}
        </p>
      )}

      <Card>
        <CardHeader
          title="Spend sheet (no developer token needed)"
          description="A short script inside Google Ads writes campaign cost by month into a Google Sheet; the app reads that sheet every day. Works today, without waiting for Google's developer-token approval."
        />
        <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm text-zinc-600 dark:text-zinc-400">
          <li>
            Create an empty Google Sheet and share it with the Google account connected under Settings &gt; Service Chat (viewer is enough). Paste its address
            below and Save.
          </li>
          <li>
            In Google Ads open the <b>manager account</b> (to cover every account under it) &gt; Tools &gt; Bulk actions &gt; Scripts &gt; New script. Paste the
            script below, replace PASTE_THE_SHEET_ADDRESS_HERE with the same address, Authorize and Run once.
          </li>
          <li>Check the &quot;Spend&quot; tab filled, set the script&apos;s frequency to Daily, then press Read sheet now here.</li>
        </ol>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className={`${select} min-w-72 flex-1`}
            placeholder="https://docs.google.com/spreadsheets/d/…"
            value={sheetValue}
            onChange={(e) => setSheetUrl(e.target.value)}
            aria-label="Spend sheet address"
          />
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await send("PUT", "/api/ads/sheet", { url: sheetValue });
                setMsg("Sheet address saved.");
                setSheetUrl(null);
                sheet.reload();
              } catch (e) {
                setMsg(e instanceof Error ? e.message : "Failed.");
              }
            }}
          >
            Save
          </Button>
          <Button onClick={readSheet} loading={busy} disabled={!sheet.data?.sheetUrl}>
            Read sheet now
          </Button>
          {msg && <span className="text-xs text-zinc-500">{msg}</span>}
        </div>
        {sheet.data && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-primary">Google Ads script to paste</summary>
            <div className="mt-2 flex flex-col gap-2">
              <div>
                <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(sheet.data!.script).then(() => setMsg("Script copied."))}>
                  Copy script
                </Button>
              </div>
              <pre className="max-h-80 overflow-auto rounded-md bg-surface-muted p-3 text-xs">{sheet.data.script}</pre>
            </div>
          </details>
        )}
      </Card>

      <Card>
        <CardHeader title="Connection" />
        {status.error && <p className="text-sm text-status-fail-text">{status.error}</p>}
        {s && !s.configured && (
          <p className="text-sm text-status-warning-text">
            Not set up on the server: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ANALYTICS_TOKEN_ENCRYPTION_KEY and APP_URL must be set.
          </p>
        )}
        {s && s.configured && !s.developerToken && (
          <p className="text-sm text-status-warning-text">
            No Google Ads developer token on the server yet. Add GOOGLE_ADS_DEVELOPER_TOKEN (Google Ads &gt; Tools &gt; API Center of a manager account);
            without it Google refuses every read.
          </p>
        )}
        {s?.connected ? (
          <div className="mt-2 space-y-1 text-sm">
            <p>
              Connected as <span className="font-medium">{s.email}</span>.
            </p>
            <p className="text-zinc-500">Last read: {when(campaigns.data?.lastSyncAt)}</p>
            {s.error && <p className="text-status-fail-text">{s.error}</p>}
          </div>
        ) : s?.error ? (
          <p role="alert" className="mt-2 rounded-md bg-status-fail-bg p-3 text-sm text-status-fail-text">
            {s.error}
          </p>
        ) : s?.configured ? (
          <p className="mt-2 text-sm text-zinc-500">Not connected. Sign in with the Google account that has access to the Google Ads accounts.</p>
        ) : null}
        {s?.configured && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <a href="/api/ads/google/connect" className="rounded-md border border-border-subtle px-3 py-1.5 text-sm font-medium hover:bg-surface-muted">
              {s.connected || s.error ? "Reconnect" : "Connect Google Ads"}
            </a>
            {s.connected && (
              <>
                <Button onClick={() => sync()} loading={busy} disabled={!s.developerToken}>
                  Read now
                </Button>
                <Button variant="secondary" onClick={() => sync("2023-01")} loading={busy} disabled={!s.developerToken}>
                  Read all history
                </Button>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    await send("DELETE", "/api/ads");
                    reloadAll();
                  }}
                >
                  Disconnect
                </Button>
              </>
            )}
            {msg && <span className="text-xs text-zinc-500">{msg}</span>}
          </div>
        )}
      </Card>

      {s?.connected && s.accounts && s.accounts.length > 0 && (
        <Card>
          <CardHeader title="Accounts" />
          <ul className="divide-y divide-border-subtle text-sm">
            {s.accounts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <span>
                  {a.name ?? "Unnamed"} <span className="text-xs text-zinc-500">{a.id}</span>
                  {a.manager && (
                    <span className="ml-1.5 rounded-full bg-primary-tint px-1.5 py-0.5 text-[10px] font-medium uppercase text-primary-tint-text">Manager</span>
                  )}
                </span>
                <span className="text-xs text-zinc-500">{a.error ? <span className="text-status-fail-text">{a.error}</span> : (a.currency ?? "")}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {campaigns.data && campaigns.data.accountInfo.length > 0 && (
        <Card>
          <CardHeader
            title="Lifetime spend and balance"
            description="From the Accounts tab of the spend sheet, in each account's own currency. A balance exists only for accounts with an approved account budget (monthly invoicing or a prepaid budget); accounts on automatic payments have none."
          />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-zinc-500">
                  <th className="py-1.5 pr-4 font-medium">Account</th>
                  <th className="py-1.5 pr-4 text-right font-medium">Lifetime spend</th>
                  <th className="py-1.5 pr-4 text-right font-medium">Balance</th>
                  <th className="py-1.5 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {campaigns.data.accountInfo.map((a) => (
                  <tr key={`${a.account}|${a.currency}`}>
                    <td className="py-1.5 pr-4">{a.account}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{money(a.lifetime, a.currency)}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{money(a.balance, a.currency)}</td>
                    <td className="py-1.5 text-xs text-zinc-500">{a.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {last && (
        <Card>
          <CardHeader
            title="Last read"
            description={`${when(last.at)} · ${campaigns.data?.lastSource === "sheet" ? "from the spend sheet" : "from the API"} · from ${last.sinceMonth} · ${last.accounts} account(s) · ${last.rowsWritten} theme-months · ${usd.format(last.totalUsd)}`}
          />
          {last.problems.length > 0 && (
            <ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-status-warning-text">
              {last.problems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
          {last.unmapped.length > 0 && campaigns.data && (
            <div>
              <p className="mb-2 text-sm font-medium">Campaigns not placed on a theme ({last.unmapped.length})</p>
              <ul className="divide-y divide-border-subtle text-sm">
                {last.unmapped.map((u) => (
                  <li key={u.campaign} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span>
                      {u.campaign}{" "}
                      <span className="text-xs text-zinc-500">
                        · {usd.format(u.usd)} · {u.reason}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <select
                        className={select}
                        value={pick[u.campaign] ?? ""}
                        onChange={(e) => setPick({ ...pick, [u.campaign]: e.target.value })}
                        aria-label="Theme"
                      >
                        <option value="">Choose theme…</option>
                        {campaigns.data!.themes.map((t) => (
                          <option key={t.themeId} value={t.themeId}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                      <Button size="sm" variant="secondary" onClick={() => place(u.campaign)} disabled={!pick[u.campaign]}>
                        Place
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {campaigns.data && campaigns.data.maps.length > 0 && (
        <Card>
          <CardHeader title="Placed by hand" />
          <ul className="divide-y divide-border-subtle text-sm">
            {campaigns.data.maps.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 py-1.5">
                <span>
                  {m.text} → <span className="font-medium">{campaigns.data!.themes.find((t) => t.themeId === m.themeId)?.name ?? "Theme"}</span>
                </span>
                <button
                  className="text-xs text-status-danger-text hover:underline"
                  onClick={async () => {
                    await send("DELETE", `/api/ads/campaigns?id=${m.id}`);
                    reloadAll();
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
