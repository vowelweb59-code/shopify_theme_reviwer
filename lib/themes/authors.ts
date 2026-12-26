// Which Theme Store author publishes each theme (the same split as lib/themes/reviewMailboxes.ts). The order here is the order on
// the Themes page. A theme not listed is grouped under "Other", last: add it here.

export const OTHER_AUTHOR = "Other";

const AUTHOR_THEMES: readonly { author: string; themes: readonly string[] }[] = [
  { author: "Vowel Web", themes: ["Adorn", "Flaunt", "Dynamic", "Renovate", "Voltix"] },
  { author: "Themeshopy", themes: ["Gravity", "Rare", "Soft"] },
  { author: "Fresco Solutions", themes: ["Noble", "Zeal"] },
  { author: "SAMS", themes: ["Nexus"] },
];

export const AUTHOR_ORDER: readonly string[] = [...AUTHOR_THEMES.map((a) => a.author), OTHER_AUTHOR];

export function authorForTheme(themeName: string): string {
  const n = themeName.trim().toLowerCase();
  return AUTHOR_THEMES.find((a) => a.themes.some((t) => t.toLowerCase() === n))?.author ?? OTHER_AUTHOR;
}
