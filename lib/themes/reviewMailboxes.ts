// Which author mailbox sends a theme's review requests (owner 2026-12-02). Only the two mailboxes the owner manages are connected;
// Fresco Solutions (Noble, Zeal) and Vowel Web (Adorn, Flaunt, Dynamic, Renovate, Voltix) are managed by someone else, so their themes keep the
// ready-written email draft instead of a Send button that sends.

export type ReviewMailbox = { key: string; label: string; address: string; themes: string[] };

export const REVIEW_MAILBOXES: readonly ReviewMailbox[] = [
  { key: "themeshopy", label: "Themeshopy", address: "help@themeshopy.com", themes: ["Gravity", "Rare", "Soft"] },
  { key: "sams", label: "SAMS", address: "support@samsitservices.com", themes: ["Nexus"] },
];

export function mailboxForTheme(themeName: string): ReviewMailbox | null {
  const n = themeName.trim().toLowerCase();
  return REVIEW_MAILBOXES.find((m) => m.themes.some((t) => t.toLowerCase() === n)) ?? null;
}

export const mailboxByKey = (key: string): ReviewMailbox | null => REVIEW_MAILBOXES.find((m) => m.key === key) ?? null;
