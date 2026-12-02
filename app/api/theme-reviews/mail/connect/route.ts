import { NextResponse } from "next/server";
import { createOAuthState } from "@/lib/analytics/oauthState";
import { REVIEW_MAIL_COOKIE, reviewMailCookieOptions, reviewsReturnUrl } from "@/lib/themes/reviewMailCookie";
import { mailboxByKey } from "@/lib/themes/reviewMailboxes";
import { isZohoConfigured, zohoAuthUrl } from "@/lib/themes/zohoMail";

// GET /api/theme-reviews/mail/connect?mailbox=themeshopy|sams&theme=<id>: starts Zoho's sign-in for that mailbox (navigated to, not fetched).
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const box = mailboxByKey(searchParams.get("mailbox") ?? "");
  const theme = searchParams.get("theme") ?? "";
  if (!box) return NextResponse.redirect(reviewsReturnUrl(request.url, { mailError: "Unknown mailbox." }));
  if (!isZohoConfigured()) {
    return NextResponse.redirect(
      reviewsReturnUrl(request.url, {
        theme,
        mailError: "Zoho is not set up on this server yet (ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_DATA_CENTER, APP_URL).",
      })
    );
  }
  const state = createOAuthState();
  const response = NextResponse.redirect(zohoAuthUrl(state, box.address));
  response.cookies.set(REVIEW_MAIL_COOKIE, JSON.stringify({ state, mailbox: box.key, theme }), reviewMailCookieOptions);
  return response;
}
