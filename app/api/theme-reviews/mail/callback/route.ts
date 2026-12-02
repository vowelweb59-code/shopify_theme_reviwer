import { NextResponse, type NextRequest } from "next/server";
import { isValidOAuthState } from "@/lib/analytics/oauthState";
import { REVIEW_MAIL_COOKIE, reviewMailCookieOptions, reviewsReturnUrl } from "@/lib/themes/reviewMailCookie";
import { mailboxByKey } from "@/lib/themes/reviewMailboxes";
import { connectMailbox } from "@/lib/themes/zohoMail";

// GET /api/theme-reviews/mail/callback: Zoho returns here with ?code=&state= or ?error=; always ends in a redirect back to Themes > Reviews.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  let saved: { state?: string; mailbox?: string; theme?: string } = {};
  try {
    saved = JSON.parse(request.cookies.get(REVIEW_MAIL_COOKIE)?.value ?? "{}");
  } catch {
    // no usable cookie: the state check below fails
  }
  const finish = (params: Record<string, string>) => {
    const response = NextResponse.redirect(reviewsReturnUrl(request.url, { theme: saved.theme ?? "", ...params }));
    response.cookies.set(REVIEW_MAIL_COOKIE, "", { ...reviewMailCookieOptions, maxAge: 0 });
    return response;
  };
  if (searchParams.get("error")) {
    return finish({ mailError: searchParams.get("error") === "access_denied" ? "Sign-in was cancelled." : "Zoho could not complete the sign-in." });
  }
  const box = mailboxByKey(saved.mailbox ?? "");
  if (!box || !isValidOAuthState(searchParams.get("state"), saved.state)) return finish({ mailError: "The sign-in link expired. Press Send request again." });
  const code = searchParams.get("code");
  if (!code) return finish({ mailError: "Zoho did not return an authorization code." });
  try {
    const { email } = await connectMailbox(box.key, code, box.address);
    return finish({ mailConnected: email });
  } catch (e) {
    console.error("[review-mail] connect failed:", e instanceof Error ? e.message : e);
    return finish({ mailError: e instanceof Error ? e.message.slice(0, 200) : "Could not connect the mailbox." });
  }
}
