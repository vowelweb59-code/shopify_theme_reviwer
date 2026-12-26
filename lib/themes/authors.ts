// Which Theme Store author publishes each theme (the same split as lib/themes/reviewMailboxes.ts). The order here is the order on
// the Themes page. A theme not listed is grouped under "Other", last: add it here.

export const OTHER_AUTHOR = "Other";

const AUTHOR_THEMES: readonly { author: string; themes: readonly string[] }[] = [
  { author: "Vowel Web", themes: ["Adorn", "Flaunt", "Dynamic", "Renovate", "Voltix"] },
  { author: "Themeshopy", themes: ["Gravity", "Rare", "Soft"] },
  { author: "Fresco Solutions", themes: ["Noble", "Zeal"] },
  { author: "SAMS", themes: ["Nexus"] },
];

// "Flex" is a portal a project can have that publishes no live theme of ours yet.
export const AUTHOR_ORDER: readonly string[] = [...AUTHOR_THEMES.map((a) => a.author), "Flex", OTHER_AUTHOR];

/** `portal` is the theme's project portal (the Theme Store account), which wins over the list: themes not live yet are not listed. */
export function authorForTheme(themeName: string, portal?: string | null): string {
  if (portal && AUTHOR_ORDER.includes(portal)) return portal;
  const n = themeName.trim().toLowerCase();
  return AUTHOR_THEMES.find((a) => a.themes.some((t) => t.toLowerCase() === n))?.author ?? OTHER_AUTHOR;
}
