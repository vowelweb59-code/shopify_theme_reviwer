// A report for a theme the app doesn't have yet ("Summer | Clothing | Frescosolutions"): is it safe to add that theme by itself
// (owner 2026-12-26)? Only when the line says it is a new theme, either by ending in one of our portals after a category, or by
// saying "Theme Design / Development" ("Furnora | Theme Development", portal then unknown), and the name can't be a slip of the
// pen for a theme we already have. Anything less stays flagged for review, as before.
import { PORTALS, type Portal } from "@/lib/projects/constants";
import { findTheme, isIgnoredThemeLine, MERGED_THEMES, type ThemeRef } from "./resolve";

/** A part that says the work is building a new theme. */
const BUILD_PART_RE = /^theme[\s-]*(design(ing)?|development)$/i;

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** True when one letter added, dropped, changed or two swapped turns one name into the other ("Sumer" / "Summer"). */
function oneSlipApart(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

export function newThemeFromReport(themeParts: string[], themes: ThemeRef[]): { name: string; portal: Portal | null } | null {
  if (themeParts.length < 2 || isIgnoredThemeLine(themeParts)) return null;
  const rest = themeParts.slice(1).map((p) => p.trim());
  const portal = PORTALS.find((p) => rest.some((part) => letters(p) === letters(part))) ?? null;
  const saysBuild = rest.some((part) => BUILD_PART_RE.test(part));
  // Without those words, only the full "<Name> | <category> | <portal>" line counts.
  const fullLine = rest.length >= 2 && PORTALS.some((p) => letters(p) === letters(rest[rest.length - 1]));
  const name = themeParts[0].trim().replace(/\s+theme$/i, "");
  // One or two plain words; a line talking about presets, updates or several things is not a theme's name.
  if (!(saysBuild || fullLine) || !/^\p{L}[\p{L}\p{N}]{2,19}( \p{L}[\p{L}\p{N}]{1,19})?$/u.test(name)) return null;
  if (/\b(preset|theme|update|support|work|task|client|page|design|development)\b/i.test(name)) return null;
  if (findTheme(themeParts, themes).ok) return null;
  const known = [...themes.map((t) => t.name), ...themes.flatMap((t) => t.presets), ...Object.keys(MERGED_THEMES)];
  if (known.some((k) => oneSlipApart(letters(k), letters(name)))) return null;
  return { name: name.replace(/^\p{L}/u, (c) => c.toUpperCase()), portal };
}
