// Which preset of a theme a sale is counted under (owner 2026-12-01, after "Soft" showed as a preset inside Dynamic because the same store
// had since bought the Soft theme):
//  1. A store whose preset, or live theme, is one of OUR OTHER themes is counted under THIS theme's main preset (the sale belongs to the
//     sheet it came from; the later purchase has its own sale in the other theme's sheet).
//  2. A sale with no preset whose store now runs a theme that is not ours (it switched away) is counted as "Dropped".
//  3. Anything else without a preset (closed store, password page, could not be read) stays "Unknown", shown as Unallocated.

export const DROPPED = "Dropped";
export const UNKNOWN = "Unknown";

export type StoreForAllocation = {
  status?: string | null;
  detectedPreset?: string | null;
  manualPreset?: string | null;
  liveThemeName?: string | null;
  liveSchemaName?: string | null;
};

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** `ourThemeNames`: the names of every theme we sell (this one included). `themeName`: the theme whose sheet the sale is in. */
export function allocatePreset(store: StoreForAllocation | undefined, themeName: string, ourThemeNames: readonly string[]): string {
  if (!store) return UNKNOWN;
  const ours = new Set(ourThemeNames.map(norm));
  const own = norm(themeName);
  const otherOurs = (name: string | null | undefined) => {
    const n = norm(name);
    return n !== "" && n !== own && ours.has(n);
  };

  const chosen = store.manualPreset ?? store.detectedPreset ?? null;
  if (chosen) return otherOurs(chosen) ? themeName : chosen;

  if (store.status === "dropped") {
    return otherOurs(store.liveSchemaName) || otherOurs(store.liveThemeName) ? themeName : DROPPED;
  }
  return UNKNOWN;
}
