import "server-only";
import { decryptSecret, encryptSecret } from "@/lib/analytics/crypto";
import { connectToDatabase } from "@/lib/db/connect";
import { ReviewMailConnection } from "@/models/review-mail";

// Zoho Mail through Zoho's own sign-in (OAuth), so the app sends a review request from the author's mailbox and stores nothing but a refresh
// token (encrypted like the Google ones). Env: ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET (a "Server-based" client made once in api-console.zoho.com),
// ZOHO_DATA_CENTER (com by default; in, eu, com.au, jp ...), APP_URL, ANALYTICS_TOKEN_ENCRYPTION_KEY.
export const ZOHO_CALLBACK_PATH = "/api/theme-reviews/mail/callback";
const SCOPES = "ZohoMail.accounts.READ,ZohoMail.messages.CREATE";

const dc = () => (process.env.ZOHO_DATA_CENTER || "com").trim().replace(/^\./, "");
const accountsHost = (d = dc()) => `https://accounts.zoho.${d}`;
const mailHost = (d = dc()) => `https://mail.zoho.${d}`;

export function isZohoConfigured(): boolean {
  return Boolean(process.env.ZOHO_CLIENT_ID && process.env.ZOHO_CLIENT_SECRET && process.env.ANALYTICS_TOKEN_ENCRYPTION_KEY && process.env.APP_URL);
}

const redirectUri = () => `${(process.env.APP_URL ?? "").replace(/\/+$/, "")}${ZOHO_CALLBACK_PATH}`;

export function zohoAuthUrl(state: string, loginHint?: string): string {
  const u = new URL(`${accountsHost()}/oauth/v2/auth`);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", process.env.ZOHO_CLIENT_ID ?? "");
  u.searchParams.set("scope", SCOPES);
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent"); // Zoho only issues a refresh token on consent
  u.searchParams.set("state", state);
  if (loginHint) u.searchParams.set("login_hint", loginHint);
  return u.toString();
}

async function tokenCall(params: Record<string, string>, host = accountsHost()) {
  const res = await fetch(`${host}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.ZOHO_CLIENT_ID ?? "", client_secret: process.env.ZOHO_CLIENT_SECRET ?? "", ...params }),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string };
  if (!res.ok || data.error || !data.access_token) {
    throw new Error(
      `Zoho refused the sign-in (${String(data.error ?? res.status)
        .replace(/[^\w .:-]/g, "")
        .slice(0, 60)}).`
    );
  }
  return data as { access_token: string; refresh_token?: string };
}

async function mailApi<T>(path: string, token: string, host: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${host}${path}`, {
    ...init,
    headers: { Authorization: `Zoho-oauthtoken ${token}`, "Content-Type": "application/json", Accept: "application/json", ...init?.headers },
  });
  const data = (await res.json().catch(() => ({}))) as { data?: T; status?: { description?: string } };
  if (!res.ok)
    throw new Error(
      `Zoho Mail: ${String(data.status?.description ?? res.status)
        .replace(/[^\w .:,'()-]/g, "")
        .slice(0, 120)}`
    );
  return data.data as T;
}

type ZohoAccount = { accountId: string; primaryEmailAddress?: string; mailboxAddress?: string; sendMailDetails?: Array<{ fromAddress?: string }> };

/** Finishes the sign-in: swaps the code, reads the mailbox, stores the encrypted refresh token under the mailbox key. */
export async function connectMailbox(key: string, code: string, expectedAddress: string): Promise<{ email: string }> {
  const t = await tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });
  if (!t.refresh_token) throw new Error("Zoho did not return a refresh token. Remove the app in Zoho (Connected Apps) and connect again.");
  const accounts = await mailApi<ZohoAccount[]>("/api/accounts", t.access_token, mailHost());
  const acc = accounts?.[0];
  if (!acc) throw new Error("This Zoho login has no mail account.");
  const addresses = [acc.primaryEmailAddress, acc.mailboxAddress, ...(acc.sendMailDetails ?? []).map((s) => s.fromAddress)].filter(Boolean) as string[];
  const email = addresses.find((a) => a.toLowerCase() === expectedAddress.toLowerCase()) ?? acc.primaryEmailAddress ?? acc.mailboxAddress ?? expectedAddress;
  await connectToDatabase();
  await ReviewMailConnection.updateOne(
    { key },
    { $set: { email, accountId: acc.accountId, dataCenter: dc(), encryptedRefreshToken: encryptSecret(t.refresh_token), status: "active", lastError: null } },
    { upsert: true }
  );
  return { email };
}

/** Sends one plain-text mail from a connected mailbox. Throws a readable message when it is not connected or Zoho refuses. */
export async function sendFromMailbox(key: string, to: string, subject: string, content: string): Promise<void> {
  await connectToDatabase();
  const c = await ReviewMailConnection.findOne({ key })
    .select("+encryptedRefreshToken")
    .lean<{ email: string; accountId: string; dataCenter: string; encryptedRefreshToken: string; status: string } | null>();
  if (!c || c.status !== "active") throw new Error("This mailbox is not connected.");
  try {
    const t = await tokenCall({ grant_type: "refresh_token", refresh_token: decryptSecret(c.encryptedRefreshToken) }, accountsHost(c.dataCenter));
    await mailApi(`/api/accounts/${encodeURIComponent(c.accountId)}/messages`, t.access_token, mailHost(c.dataCenter), {
      method: "POST",
      body: JSON.stringify({ fromAddress: c.email, toAddress: to, subject, content, mailFormat: "plaintext" }),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not send.";
    if (/invalid_code|invalid_token|access_denied/.test(msg)) await ReviewMailConnection.updateOne({ key }, { $set: { status: "revoked", lastError: msg } });
    throw e;
  }
}

export async function mailboxStatuses(): Promise<Record<string, { email: string; status: string }>> {
  await connectToDatabase();
  const docs = await ReviewMailConnection.find({}).select("key email status").lean<Array<{ key: string; email: string; status: string }>>();
  return Object.fromEntries(docs.map((d) => [d.key, { email: d.email, status: d.status }]));
}
