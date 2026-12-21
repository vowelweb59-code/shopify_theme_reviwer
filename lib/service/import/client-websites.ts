// Pure: pulls a client's website addresses out of Chat text. Owner 2026-12-18: show the client's site(s) as small links beside the client name.
// Links to our own tools and to common services (Upwork, Google, video calls, social) are not the client's website and are dropped.

const NOISE_HOSTS = [
  "upwork.com",
  "google.com",
  "goo.gl",
  "gstatic.com",
  "googleusercontent.com",
  "zoom.us",
  "loom.com",
  "slack.com",
  "calendly.com",
  "notion.so",
  "trello.com",
  "asana.com",
  "figma.com",
  "canva.com",
  "dropbox.com",
  "wetransfer.com",
  "bit.ly",
  "drive.google.com",
  "myshopify.com",
  "shopify.com",
  "facebook.com",
  "instagram.com",
  "linkedin.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "youtu.be",
  "tiktok.com",
  "pinterest.com",
  "wa.me",
  "whatsapp.com",
  "onrender.com",
  "vercel.app",
  "github.com",
];

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'()\[\]{}]+/gi;

/** One normalised address ("https://host/path" with no trailing punctuation or tracking query), or null when it is noise. */
export function normaliseWebsite(raw: string): string | null {
  let s = raw.trim().replace(/[.,;:!?'"*_)\]]+$/g, "");
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (!host.includes(".") || NOISE_HOSTS.some((n) => host === n || host.endsWith(`.${n}`))) return null;
  // The site itself, not a deep page: one address per host.
  return `${u.protocol === "http:" ? "http" : "https"}://${host}`;
}

/** Every distinct website in `text`, in order of first appearance. */
export function extractWebsites(text: string): string[] {
  const out: string[] = [];
  for (const m of text.match(URL_RE) ?? []) {
    const w = normaliseWebsite(m);
    if (w && !out.includes(w)) out.push(w);
  }
  return out;
}

/** The sites seen across many texts, the most often mentioned first (ties: first seen), at most `max`. */
export function topWebsites(texts: string[], max = 3): string[] {
  const count = new Map<string, number>();
  for (const t of texts) for (const w of extractWebsites(t)) count.set(w, (count.get(w) ?? 0) + 1);
  return [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([w]) => w);
}
