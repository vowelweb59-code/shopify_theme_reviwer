import "server-only";
import { connectToDatabase } from "@/lib/db/connect";
import { noteIfGoogleAccessLost, serviceRefreshToken } from "@/lib/service/chat/sync";
import { serviceChatGet, serviceChatToken } from "@/lib/service/chat/google";
import { Theme } from "@/models/theme";
import { startDetection } from "./detectionJob";
import { importSales } from "./importSales";
import { SalesFileError, salesFromRows } from "./parseSalesFile";
import { spreadsheetIdFromUrl } from "./sheetUrl";

// Each theme's sales live in its own Google Sheet (owner 2026-12-01, updated monthly). The app reads it with the Google account already
// connected for the Service team (Settings > Service Chat), read-only, through the Sheets API, and imports it like an uploaded file:
// every tab that is a sales table (Date / Shop Domain header) is read, rows already imported are skipped.

const API = "https://sheets.googleapis.com/v4/spreadsheets";

export type SheetSyncResult = {
  themeId: string;
  themeName: string;
  tabs: number;
  rowsRead: number;
  inserted: number;
  duplicates: number;
  newStores: number;
  skipped: number;
  error?: string;
};

type ThemeRow = { _id: unknown; name: string; salesSheetUrl?: string | null };

function explain(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (/403/.test(message) && /scope|PERMISSION_DENIED/i.test(message))
    return "Google has not allowed reading sheets yet: reconnect Google in Settings > Service Chat and accept the Sheets permission.";
  if (/404/.test(message)) return "Google can't find that sheet, or the connected Google account has no access to it. Share it with that account.";
  return message;
}

/** Reads one theme's sheet and imports it. Never throws: a problem comes back in `error` (and is stored on the theme). */
export async function syncThemeSalesSheet(themeId: string): Promise<SheetSyncResult> {
  await connectToDatabase();
  const theme = await Theme.findById(themeId).select("name salesSheetUrl").lean<ThemeRow | null>();
  const base: SheetSyncResult = { themeId, themeName: theme?.name ?? "", tabs: 0, rowsRead: 0, inserted: 0, duplicates: 0, newStores: 0, skipped: 0 };
  if (!theme) return { ...base, error: "Theme not found." };
  const id = theme.salesSheetUrl ? spreadsheetIdFromUrl(theme.salesSheetUrl) : null;
  if (!id) return finish(themeId, { ...base, error: "No Google Sheet address is saved for this theme." });

  try {
    const token = await serviceChatToken(await serviceRefreshToken());
    const meta = await serviceChatGet<{ sheets?: { properties?: { title?: string } }[] }>(token, `${API}/${id}?fields=sheets.properties.title`);
    const result = { ...base };
    for (const sheet of meta.sheets ?? []) {
      const title = sheet.properties?.title;
      if (!title) continue;
      const values = await serviceChatGet<{ values?: unknown[][] }>(token, `${API}/${id}/values/${encodeURIComponent(title)}?majorDimension=ROWS`);
      const rows = (values.values ?? []).map((r) => r.map((c) => String(c ?? "")));
      let parsed;
      try {
        parsed = salesFromRows(rows);
      } catch (err) {
        if (err instanceof SalesFileError) continue; // not a sales table (notes, a summary tab)
        throw err;
      }
      const saved = await importSales(String(theme._id), parsed.sales);
      result.tabs += 1;
      result.rowsRead += parsed.sales.length;
      result.skipped += parsed.skipped;
      result.inserted += saved.inserted;
      result.duplicates += saved.duplicates;
      result.newStores += saved.newStores;
    }
    if (result.tabs === 0) result.error = "No tab in the sheet looks like a sales table (it needs a Date and a Shop Domain column).";
    if (result.inserted > 0) startDetection();
    return finish(themeId, result);
  } catch (err) {
    const lost = await noteIfGoogleAccessLost(err);
    return finish(themeId, { ...base, error: lost ?? explain(err) });
  }
}

/** Every theme with a sheet saved, one after another. */
export async function syncAllSalesSheets(): Promise<SheetSyncResult[]> {
  await connectToDatabase();
  const themes = await Theme.find({ salesSheetUrl: { $nin: [null, ""] } })
    .select("_id")
    .sort({ name: 1 })
    .lean<{ _id: unknown }[]>();
  const out: SheetSyncResult[] = [];
  for (const t of themes) out.push(await syncThemeSalesSheet(String(t._id)));
  return out;
}

async function finish(themeId: string, result: SheetSyncResult): Promise<SheetSyncResult> {
  const summary = result.error
    ? `Problem: ${result.error}`
    : `Read ${result.rowsRead} rows from ${result.tabs} tab${result.tabs === 1 ? "" : "s"}: ${result.inserted} new, ${result.duplicates} already imported.`;
  await Theme.updateOne({ _id: themeId }, { $set: { salesSheetSyncAt: new Date(), salesSheetResult: summary, salesSheetOk: !result.error } });
  return result;
}
