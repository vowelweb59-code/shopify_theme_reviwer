// The short-lived cookie of the Zoho sign-in: the state (CSRF check), the mailbox and the theme to come back to.
export const REVIEW_MAIL_COOKIE = "review_mail_oauth";
export const reviewMailCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const, // survives Zoho's top-level redirect back
  secure: process.env.NODE_ENV === "production",
  path: "/api/theme-reviews/mail",
  maxAge: 10 * 60,
};

/** Back to Themes > Reviews with an outcome. Prefers APP_URL over the request origin (behind a proxy it can be internal). */
export function reviewsReturnUrl(requestUrl: string, params: Record<string, string>): URL {
  const base = process.env.APP_URL?.replace(/\/+$/, "") || new URL(requestUrl).origin;
  const url = new URL("/reviews", base);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  return url;
}
