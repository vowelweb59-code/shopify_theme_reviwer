/**
 * The id inside a Google Sheets address (https://docs.google.com/spreadsheets/d/<id>/edit#gid=0), or a bare id pasted on its own.
 * Null when the text is neither.
 */
export function spreadsheetIdFromUrl(text: string): string | null {
  const t = text.trim();
  const fromUrl = t.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/);
  if (fromUrl) return fromUrl[1];
  return /^[A-Za-z0-9_-]{30,}$/.test(t) ? t : null;
}
