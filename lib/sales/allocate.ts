// Which preset of a theme a sale is counted under (owner 2026-12-01, after "Soft" showed as a preset inside Dynamic because the same store
// had since bought the Soft theme):
//  1. A store whose preset, or live theme, is one of OUR OTHER themes is counted under THIS theme's main preset (the sale belongs to the
//     sheet it came from; the later purchase has its own sale in the other theme's sheet).
//  2. A sale with no preset whose store now runs a theme that is not ours (it switched away) is counted as "Dropped".
//  3. A sale with no preset whose store sits behind a Shopify password page (its storefront cannot be read) is **Password protected**
//     (owner 2026-12-01: a classification of its own, like Dropped).
//  4. A sale with no preset whose store is closed, or whose preset was set by hand to "Closed", is **Store closed**.
//  5. Anything else without a preset (live store whose preset could not be determined, not readable, not checked yet) is counted under the
//     theme's main preset (owner 2026-12-02: the "Unallocated sales" row is gone). UNKNOWN is no longer produced here.

export const DROPPED = "Dropped";
export const PASSWORD = "Password protected";
/** A closed store: Shopify answers "store unavailable" (status), or someone set the preset by hand to "Closed" (owner 2026-12-01: the same thing, one row). */
export const STORE_CLOSED = "Store closed";
/** Refunds are never counted inside a preset: every refund of a theme is its own "Refund" row (owner 2026-12-01). */
export const REFUND = "Refund";
export const UNKNOWN = "Unknown";

export type StoreForAllocation = {
  status?: string | null;
  detectedPreset?: string | null;
  manualPreset?: string | null;
  liveThemeName?: string | null;
  liveSchemaName?: string | null;
};

/** Presets set by hand that are really a state of the store ("Closed", "Switched", "Password"). */
const STATE_PRESETS: Record<string, string> = {
  closed: STORE_CLOSED,
  "store closed": STORE_CLOSED,
  switched: DROPPED,
  dropped: DROPPED,
  password: PASSWORD,
  "password protected": PASSWORD,
};

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** `ourThemeNames`: the names of every theme we sell (this one included). `themeName`: the theme whose sheet the sale is in. */
export function allocatePreset(store: StoreForAllocation | undefined, themeName: string, ourThemeNames: readonly string[]): string {
  if (!store) return themeName;
  const ours = new Set(ourThemeNames.map(norm));
  const own = norm(themeName);
  const otherOurs = (name: string | null | undefined) => {
    const n = norm(name);
    return n !== "" && n !== own && ours.has(n);
  };

  const chosen = store.manualPreset ?? store.detectedPreset ?? null;
  // A preset typed by hand as one of these states is the same classification as the detected state.
  const asState = chosen ? STATE_PRESETS[norm(chosen)] : undefined;
  if (asState) return asState;
  if (chosen) return otherOurs(chosen) ? themeName : chosen;

  if (store.status === "dropped") {
    return otherOurs(store.liveSchemaName) || otherOurs(store.liveThemeName) ? themeName : DROPPED;
  }
  if (store.status === "password") return PASSWORD;
  if (store.status === "unavailable") return STORE_CLOSED;
  // Live (or not readable / not checked yet) but no preset could be determined: the theme's main preset (owner 2026-12-02).
  return themeName;
}

export type UnallocatedStore = { themeId: string; shopDomain: string; status: string; sales: number; gross: number };

/**
 * The stores behind a theme's "Unallocated sales" (preset Unknown), each with its storefront status (password, unavailable, error, pending ...)
 * and its net sales and revenue, biggest revenue first. The Presets tab uses it to say why the sales are unallocated, password pages first.
 */
export function unallocatedStores(
  sales: readonly { themeId: string; shopDomain: string; chargeType: string; amount: number; preset: string }[],
  statusOf: (themeId: string, shopDomain: string) => string | undefined
): UnallocatedStore[] {
  const out = new Map<string, UnallocatedStore>();
  for (const s of sales) {
    if (s.preset !== UNKNOWN) continue;
    const key = `${s.themeId}|${s.shopDomain}`;
    const row = out.get(key) ?? { themeId: s.themeId, shopDomain: s.shopDomain, status: statusOf(s.themeId, s.shopDomain) ?? "pending", sales: 0, gross: 0 };
    if (s.chargeType === "refund") row.sales -= 1;
    else if (s.chargeType === "sale") row.sales += 1;
    row.gross = Math.round((row.gross + s.amount) * 100) / 100;
    out.set(key, row);
  }
  return [...out.values()].sort((a, b) => b.gross - a.gross || a.shopDomain.localeCompare(b.shopDomain));
}
