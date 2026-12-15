# Move the app from Render Oregon to Render Singapore

Why: the team is in Nagpur, the service is in Oregon (about 250 to 300 ms per round trip). The login page alone took 1.2 s to first byte and 3.5 s to
load; the database work is fast. Singapore is about 60 to 90 ms from Nagpur. Render cannot change the region of an existing service, so a new service is
created and the old one is retired after the new one is confirmed. Everything below is done by the owner in the Render, Atlas and Google dashboards.
**Never paste secret values into a chat, a ticket or this file.**

## 0. Before you start

- [ ] Open the old (Oregon) service > Environment and keep it open: it is the authoritative list of variables.
- [ ] Atlas > Network Access: if the list is restricted to IPs, the new service's outbound IPs must be added (Render shows them under the service's
      Connect > Outbound). If it allows 0.0.0.0/0 nothing is needed.
- [ ] Atlas is in **Mumbai (ap-south-1) on M10** (confirmed by the owner 2026-12-15): leave it where it is. A Singapore app reaches it in about 50 to 70 ms per
      query, against about 230 ms from Oregon today. Only if that ever changes: the app and the database should be in the same area.
- [ ] Pick a quiet time (the Chat sync runs every 15 minutes; a short overlap with the old service is safe because the jobs use database leases).

## 1. Create the new service

- [ ] Render > New > Web Service > the same GitHub repo (`vowelweb59-code/shopify_theme_reviwer`), branch `master`.
- [ ] Runtime **Docker** (the repo `Dockerfile`, standalone build). Name it differently, e.g. `shopify-theme-auditor-sg`.
- [ ] **Region: Singapore.**
- [ ] Instance type: a **paid** one that does not sleep (the free instance sleeps after about 15 minutes and has little CPU).
- [ ] Advanced > Health Check Path: `/api/health`.
- [ ] Add the environment variables (section 2) **before** the first deploy.

## 2. Environment variables (names only)

Copy every variable from the old service's Environment tab with the same value. This list is only a cross-check, built from what the code reads:

| Name                                                                                          | What it is for / note                                                                                         |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`                                                                                 | Atlas connection. Same value unless Atlas also moves.                                                         |
| `SESSION_SECRET`                                                                              | Signs the login session. **Same value, or everyone is signed out.** Must be long.                             |
| `ANALYTICS_TOKEN_ENCRYPTION_KEY`                                                              | Encrypts stored Google tokens, demo-store passwords, Zoho tokens. **Same value, or those become unreadable.** |
| `APP_URL`                                                                                     | The public address of the app (OAuth callbacks, cookies). Set last, to the final address.                     |
| `BASIC_AUTH_USER`, `BASIC_AUTH_PASSWORD`                                                      | Shared login (if used on the server).                                                                         |
| `SPACE_EXPORT_TOKEN`                                                                          | Token for the PC job's read-only paths. Same string as in the PC's `.env.production.local`.                   |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`                             | GA4 and Theme Chat Google connection.                                                                         |
| `SERVICE_GOOGLE_CLIENT_ID`, `SERVICE_GOOGLE_CLIENT_SECRET`, `SERVICE_CHAT_OAUTH_REDIRECT_URI` | Service Chat connection (ops-web client).                                                                     |
| `SERVICE_CHAT_SPACE`, `SERVICE_NEW_PROJECT_SPACE`, `SERVICE_SPACE_SCAN_SPACE`                 | Chat space ids, if set.                                                                                       |
| `SERVICE_CHAT_SYNC_MINUTES`                                                                   | Sync cadence, if set.                                                                                         |
| `GIT_ACCESS_TOKEN`                                                                            | Reads the theme repos for audits.                                                                             |
| `PAGESPEED_API_KEY`                                                                           | Core Web Vitals in audits.                                                                                    |
| `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_ADS_API_VERSION`, `ADS_OAUTH_REDIRECT_URI`              | Google Ads connection, if used.                                                                               |
| `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_DATA_CENTER`                                    | Review mail sending, if set up.                                                                               |
| `TRUSTED_PROXY_HOPS`                                                                          | Login rate limit: how many proxies sit in front. Keep the old value.                                          |
| `ANALYTICS_SYNC_DISABLED`, `ANALYTICS_HISTORY_START_DATE`, `THEME_AUTO_AUDIT_CHECK_MINUTES`   | Optional switches, if set.                                                                                    |
| `NODE_ENV`                                                                                    | `production` (Render sets it from the Dockerfile; check it is not missing).                                   |

If the old service has a variable that is not in this table, copy it too: the old service is right, this table can be incomplete.

## 3. Test on the new address (before switching anyone)

- [ ] Deploy. Open `https://<new-name>.onrender.com/api/health` (200, fast).
- [ ] Sign in (your session from the old address will not carry over unless the domain is the same).
- [ ] Open `/service`, `/themes`, `/projects`, `/sales`: pages load with real data and are clearly faster.
- [ ] Settings: the Service Chat and GA4 connections are not red.
- [ ] While both services run, both start the background jobs. They use database leases, so this is safe for a short time, but do not leave both on.

## 4. Switch over

- [ ] **Custom domain:** remove it from the old service, add it to the new one, update the DNS record Render shows. `APP_URL` = that domain.
- [ ] **Only the onrender.com address:** `APP_URL` = the new address; tell the team the new address.
- [ ] Google Cloud > the OAuth clients (Service Chat, Theme Chat / GA4, Google Ads): add the new callback URLs if the address changed
      (`/api/service/chat/...`, the GA4 callback, `/api/ads/google/callback`). Reconnect in Settings anything that shows red.
- [ ] UptimeRobot: point the monitor at the new `/api/health` (keeps a free instance awake; harmless on a paid one).
- [ ] The PC job: set `LIVE_URL` in `C:\dev\shopify-theme-auditor\.env.production.local` to the new address, then run
      `npx tsx --env-file=.env.production.local scripts/space-daily.ts --sizes` once to confirm it reads.
- [ ] Google Ads script / sheet and any bookmarks that hold the old address.

## 5. Retire Oregon

- [ ] After a day on the new service (Chat sync ran, hours appear, the PC job finished): **Suspend** the Oregon service.
- [ ] After a week with nothing needing it: delete it.

## 6. After the move

- [ ] `/api/health` should answer in about 0.1 to 0.2 s from India; the login page should reach first byte in under 0.3 s.
- [ ] If Atlas is not near Singapore, move it (Atlas > the cluster > Edit configuration > region) or expect database-heavy pages to stay slow.
- [ ] Update DECISIONS.md (live URL, region, instance type).

## Later option: host the app in Mumbai

Render has no Mumbai region, so Singapore is the closest. A host with a Mumbai region (for example Northflank) would put the app next to Atlas and cut each
database query to a few milliseconds. Do the Singapore move first and measure (section 6); if pages are still slow, move the whole app (not a frontend /
backend split) with the same steps: new service from this repo and `Dockerfile`, same variables, test, switch, retire the old one.
