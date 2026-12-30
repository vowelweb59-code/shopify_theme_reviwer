# Decisions

Read this first. It says **what the app is, where each part lives, the rules that matter, and what is still open**, so the next
step can be decided without re-reading the project. Update it in the same change whenever a decision, a rule, a file location or an
open item changes. Keep it short: a new decision is one or two lines here, not a paragraph.

- **Full history**: `docs/archive/DECISIONS-LOG.md` is the old chronological log (items 1 to 118, frozen 2026-12-07). This file quotes
  its item numbers ("log 79") so the reasoning, live numbers and commands can be looked up there. It is not imported into context.
- **Where the project lives (changed 2026-12-08)**: the working copy is **`C:\dev\shopify-theme-auditor`** on the owner's machine, outside OneDrive. Nothing depends on OneDrive:
  the owner pushes from this copy to GitHub (`master`) and Render deploys from there. The old OneDrive folder is abandoned (do not work in it). `.env.local`,
  `.env.production.local` and `backups/` are not in git: keep them in this folder (`.env.example` lists the names).
- **State at 2026-12-07**: origin/master at C630 plus the work in section 7.

## 1. What the app is

One Next.js 16 (Turbopack) + MongoDB app with two halves behind one shared login. **Read `node_modules/next/dist/docs/` before
writing Next.js code** (AGENTS.md: this Next.js differs from training data).

| Half                                 | What it does                                                                                                                                                    | Sidebar              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| **Themes** (the owner's theme team)  | Audits Shopify themes against Theme Store rules, tracks theme projects, reports, cost, sales, reviews, GA4 analytics, the Theme Store and ops demo stores        | Themes               |
| **Service Team** (Digital Marketing) | Upwork projects of the DM team: hours from Google Chat daily reports, project status, revenue vs sales sheet, team performance, Chat-space summaries            | Service Team         |
| Other                                | Settings (GA4 connections, Service Chat connection), Crawl Hunt (empty on purpose, owner will build it), public `/privacy` and `/terms` (needed for Google OAuth) | Settings, Crawl Hunt |

**The two halves never share code or data** (owner): separate models, collections (`service_*`), Chat connection, OAuth callback,
scheduler and folders. Theme `TeamMember`, `Project`, `TimeEntry`, `ChatConnection`, `lib/chat/*` are never used by Service, and the
reverse. Shared login, no roles, everything visible to anyone signed in (rates, prices and salaries included).

**Navigation design** (2026-12-26): three levels, all through `ui/Tabs.tsx`: `underline` for a section's or record's pages, `track` (segmented) for views and switches inside a page, `chips` for filters. Sidebar and phone drawer share `shell/NavLinks.tsx`; Settings is pinned at the bottom (`FOOTER_ITEMS`).

**Accordions** (owner 2026-12-30): every one starts closed, and opening one closes the other in the same table or list. In React keep one open id in the table (`ui/Table.tsx` groups, `VersionTime.tsx`, `findings.tsx`); for plain `<details>` rows give them all the same `name`, unique to that table. A `ResponsiveTable` with groups gives every column a `width` (rem), or its columns move as groups open.

**Colour and surfaces** (2026-12-26): each section has an accent. `shell/sections.ts` sets `data-section` on `<main>`; `app/globals.css` maps it to `--primary` and styles headings, tables, panels and metric tiles for every page, so use the `primary` classes, not a fixed hue (red / amber / green mean status). A new section needs a line in both.

### Route map

| Area                       | Routes (`app/`)                                                                                                                                                                                                                       | Logic                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Themes bar                 | `/themes` (+ `[themeId]`, `/ranking`; Audit Rules `/insights`), `/projects` (Product Team), `/reviews`, `/cost-vs-earning`, `/sales`, `/analytics/*`, `/demo-store` (Shopify Theme Store). Bar: `app/_components/shell/ThemesTabs.tsx` | `lib/themes`, `audit`, `analytics`, `sales`, `demoStore`, `themeStore` |
| Product Team (`/projects`) | views `?view=` Projects, Deadlines, Team, Current Work (a member's name opens `/projects/team/[memberId]`: their daily reports by month, `MemberReports.tsx`, `GET /api/team-activity/member/[memberId]`); `/deadlines`, `/team`, `/current-work` redirect here. Also `/costs` (redirects), `/reports`, `/rules`, `/available-features`, `/enhancements`, `/maintenance`, `/page-speed`    | `lib/projects`, `chat`, `rules`, `enhancements`                        |
| Service                    | `/service` (overview), `/service/projects/[id]`, `/performance` (+ `/members`, `/<slug>`), `/space-scan` (label "Live Project Chat Summary"). Hidden but open by URL: `projects`, `team`, `departments`, `review/*`, `chat`            | `lib/service/*` (see section 4)                                        |
| Settings                   | GA4 connections, Service Chat panel (`ServiceChatPanel.tsx`)                                                                                                                                                                          | `lib/google`, `lib/service/chat`                                       |
| API                        | `app/api/*` thin wrappers; Service logic is plain functions in `lib/service/api/*` used by pages and routes                                                                                                                           |                                                                        |
| Auth                       | `proxy.ts` gate; public paths only `/privacy`, `/terms`, `/api/health`, and one token path (`GET /api/service/space-scan/export`, plus `.../spaces` and `.../targets` for the PC job)                                                 | `lib/auth/*`                                                           |

Models: `models/*.ts` (Service ones are `service-*.ts`). **Editing a model needs a dev-server restart** or new fields silently no-op.
Tests: Vitest, pure rules beside their code (`*.test.ts`, ~1,300 tests); Mongo integration tests run only with `SERVICE_TEST_MONGODB_URI`. The Chat import is tested with in-memory models (`test/fakeModels.ts`).

## 2. Environments, deployment, working rules

|          | Local                                                                      | Live                                                                                                                                                  |
| -------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| URL      | http://localhost:3000 (`npm run dev` from a normal terminal)               | https://shopify-theme-reviwer.onrender.com                                                                                                            |
| Database | Docker Mongo `shopify-theme-auditor-mongo` (127.0.0.1:27017, `.env.local`) | Atlas Mongo with real data (`.env.production.local`, Render `MONGODB_URI`)                                                                            |
| Build    | Next dev                                                                   | Render builds the `Dockerfile` (standalone) from GitHub `vowelweb59-code/shopify_theme_reviwer`, branch `master`; may not auto-deploy: check Deploys |

**Working rules (owner)**

- **The owner runs every write to the live database and every Render change.** Scripts are dry run by default; the owner runs
  `npx tsx --env-file=.env.production.local scripts/<name>.ts --apply`. Claude cannot read Chat or the live DB from the dev machine
  (`ANALYTICS_TOKEN_ENCRYPTION_KEY` and the Chat connection exist only on Render).
- **Never print or quote secret values.** `.claude/settings.json` denies reading `.env*` and printing env. Scripts load env via `--env-file`.
- Amounts, salaries and per-person pay are never written into code or this file (kept in files outside the repo).
- Before pushing a change to a server page, **render it against live data** (temporary script, `server-only` stub, `renderToString`):
  a const used before its definition once crashed the overview and passed typecheck and lint.
- `npm run format` before committing (Prettier, 160 cols; `DECISIONS.md` is not formatted); typecheck + lint + `npm test` must pass.
  `tsc` reports `LayoutProps` not found in `app/layout.tsx` until Next has generated its types (run `next dev` or `next build` once): not a real error.
- **Commit messages start with a serial** `C<n> <message>` (next = `npm run commits -- --count` + 1; `npm run commits` lists all). Commits end with the attribution line given by the session.
- End every task with the updated, prioritised list of open items. Decide the next step from this file, not by re-reading the project.
- Dev-machine gotchas: a dev server started from Claude's shell crashes in the CSS step (start it yourself); Git Bash rewrites `/flags` and
  `/service` URLs (`MSYS_NO_PATHCONV=1`, `//PID`); a stopped dev server can leave `node.exe` on port 3000; `instrumentation.ts` needs a real restart.
- **Render sleeping**: all background jobs run only while the instance is awake (free instances sleep after ~15 min). An external monitor
  pinging public `GET /api/health` every 5 to 10 minutes keeps it awake (set up by the owner, UptimeRobot).
- Boot warnings, not fatal on purpose: `SESSION_SECRET` missing or short (making it fatal took the site down, log 89), `TRUSTED_PROXY_HOPS`.
- Speed: the Service overview's all-time per-project figures (hours, report days, team hours) are worked out once a minute in `lib/service/overview/aggregates.ts` (cleared with the other `service:` caches; copy a map before changing it). `lib/cache/memo.ts` (globalThis Map, 60 s for the Service reads and the themes list) caches the heavy Service reads; every audited write and `runFollowUps` drop them.
  Slowest uncached reads: `GET /api/themes` (~1 s), `/api/available-features`, `/api/projects`.

### Scheduled jobs (all start in `instrumentation.ts`, only while awake, Mongo lease where noted)

| Job                                                                                 | Cadence                                                                                          | Code                                                 |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| Service Chat hours sync (+ new-project posts, auto-create projects, activity rules) | every 15 min (this month), last month daily; `SERVICE_CHAT_SYNC_MINUTES`                         | `lib/service/chat/scheduler.ts`, `sync.ts` (lease)   |
| Theme Chat reports sync                                                             | every 5 min, last 3 days re-read for edits; then the flagged reports are re-checked              | `lib/chat/syncSpace.ts` (lease)                      |
| Theme audits from Git                                                               | every 48 h per theme, one at a time                                                              | `lib/themes/autoAudit*.ts`                           |
| GA4 sync, ranking, Theme Store catalog, ops demo stores (hourly)                    | various                                                                                          | `lib/analytics`, `themeStore`, `demoStore`           |
| Partner Directory                                                                   | listing every 30 days, details every 3 h tick                                                    | `lib/partners/scheduler.ts`                          |
| Sales Google Sheets                                                                 | daily                                                                                            | `lib/sales/scheduler.ts`                             |
| **Live Project Chat Summary job**                                                   | **on the owner's PC**, Windows task "Live Project Chat Summary", 8:00 then every 2 h until 22:00 | `scripts/space-daily.ts` (+ `.cmd`, `-schedule.ps1`) |

The PC job's paths (`~/space-scan/`, the scheduled task's script path) must point at `C:\dev\shopify-theme-auditor`: re-run `scripts/space-daily-schedule.ps1` from there if it still uses the old path.

## 3. Google connections

- **Service Chat** (`SERVICE_GOOGLE_CLIENT_ID/SECRET`, the ops-web client of Google project Upwork-Ops-Platform): reads TIMER STATUS
  (`spaces/AAAAZ1MQ5aQ`), New Project Update (`spaces/AAAAVIeFrm4`) and project spaces. Scopes in `SERVICE_CHAT_SCOPES`
  (`lib/service/chat/google.ts`): Chat messages/members/spaces readonly, Sheets readonly. The consent screen is **In production**
  (published 2026-11-23, so tokens no longer die every 7 days); a revoked connection shows red in Settings and in the Service header.
  Adding a scope needs it listed under Google Auth Platform > Data access **and** a reconnect in Settings > Service Chat.
- **Theme Chat** (`lib/chat/*`) and **GA4** (`lib/analytics`, `models/analytics-*`) have their own connections. GA4 installs on a property
  shared by several themes are counted from the install event's theme parameter when present, else estimated and shown "≈".
- **Zoho Mail** for review requests (`lib/themes/zohoMail.ts`): see section 5, not yet run.

## 4. Service Team (`/service`, `lib/service/*`)

Ported from the old NestJS/Postgres "Upwork Project-Management" app (2026-11-09); Postgres is gone (migrated 2026-11-16, script removed).
Models: `models/service-*.ts` (`_id` = UUID string; project embeds `contract`, `people`, `assignments`, `history`; time entries point at
`projectId` or carry `allocations`). Hours are **reported hours from Google Chat, not Upwork-verified**. **Digital Marketing only** (owner).

### Where things are

| Area                        | Files                                                                                                                                                                              |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Import rules (pure, tested) | `lib/service/import/*`: `plan.ts` planner, parsers (`manual-report.ts`, `client-field.ts`, `new-project-post.ts`), `dm-filter.ts`, `week.ts`, `auto-project-rules.ts`               |
| Import (database)           | `import/persist.ts` (idempotent write + `runFollowUps`), `rematch.ts`, `stale-timers.ts`, `hours/attribution.ts`, `auto-assign.ts`, `projects/activity-rules.ts`, `transitions.ts` |
| Google Chat                 | `lib/service/chat/`: `google.ts`, `sync.ts`, `scheduler.ts`, `new-projects.ts`, `auto-projects.ts`, `close-held.ts`, `fill-reviews.ts`, `space-scan.ts`, `space-fetch.ts`         |
| API (plain functions)       | `lib/service/api/*` (`projects`, `hours`, `review`, `team`, `manual-hours`, `live-projects`, `project-health`, ...)                                                                 |
| Members and people lists    | `lib/service/dm-members.ts` (`DM_MEMBERS`, `DM_LEFT`, availability), `ba-members.ts`, `bd-members.ts` (canonical spellings)                                                         |
| Performance                 | `lib/service/performance/{compute,score,load}.ts`, pages `app/service/performance/*`                                                                                               |
| Revenue rules               | `lib/service/revenue/{by-project,load,match}.ts`                                                                                                                                   |
| Pages                       | `app/service/page.tsx` (overview), `projects/[id]` (+ `_components/OverviewParts`, `TeamHoursTable`, `DayHours`), `performance/*`, `space-scan/*`                                   |

### Hours rules (current)

- **Hours come from the daily report only** (log 52). A report's hours = its OFF Timer line + its ON Timer figure; a bare "Timer: 3:00 hrs" counts as ON (log 78).
- **TIMER ON / OFF messages are a fallback** (log 79, 118): their pairs count only on a day the same person wrote no report for that client,
  and not when that person posted a report for that client later that IST day (even with a mistyped date). Open ON, OFF with no ON, or an
  interval over 8h30 count nothing. Messages are still stored (re-reads need them); `stale-timers.ts` deletes timer entries the plan does not contain.
- **Late second report (owner 2026-12-21, `plan.ts` step 1b)**: a report that repeats a client and day the same person already reported ON that day, and is posted 12 h or more after that day ended (IST), takes the day it was posted (note `DATE_MOVED_TO_POST_DAY_FROM_<date>`). A catch-up report for a day with no report of its own is never moved. Trishul's 19 Dec report dated 18/12 put 30 min extra on Ledty. Older months need `service-reread-stored.ts` (dry run first).
- **Outsider placement by profile (2026-12-21, `dm-filter.ts`)**: when exactly one of the client's projects uses an Upwork profile named in an outsider's report, the entry goes there, before the "poster is on the project" rule. Pramesh Baskota has TWO projects (COMPLETED on Ashfaque, ACTIVE on Sapana); Shumaila's 18 and 19 Dec reports (Sapana, 270 min each) had landed on the completed one. Existing entries keep their project: fix with `service-move-entries.ts --from-id <old> --to-id <new> --since 2026-12-18 --sender "Shumaila"` (dry run first). `scripts/service-show-project.ts "<name>" --from --to` is a read-only look at a project and its entries.
- **Report parser fix 2026-12-21** (`manual-report.ts`): "Client/project:" (and "Client or project:") is read as the client line, and a Client line arriving after a block that already has a timer but no client closes that block instead of adding its hours to the next client (Aditya's 18 Dec report put Crawlhunt's 8:30 on Richard Mintz, 12h30 instead of 4h). Not deployed; the 15-minute sync re-reads this and last month after deploy, older months need `service-reread-stored.ts --from=YYYY-MM`.
- Duplicates and resent reports stay rejected; entries a person approved or rejected survive re-imports. Week starts Monday, cutoff Monday 17:30 IST.
- **Digital Marketing filter** (`dm-filter.ts`): team members' reports count; an outsider's report counts when it names a client the team has a
  project with (placed on the one project, or by the placement rules); otherwise it is dropped and not stored. `NOT_DM_CLIENTS` lists clients
  declared not Digital Marketing (log 51). Under "Everyone" outsiders' hours count (marked `*`); "My team only" shows `DM_MEMBERS` only.
- **Placement** for a client with several projects: first keyword written, then Upwork profile, then the only project listing the poster, then
  (if the client is set to split) equal shares over projects active in the last 14 days. A client's closed projects are ignored when it has an open one.
- **One client, two Upwork profiles = two projects (owner 2026-12-30, Tyler Wisdom: Hasan and Pranit)**: `scripts/service-split-client.ts "<Client>" --existing <Profile> --new <Profile> [--rate N] [--create-profile] [--apply]` gives the one project its profile, creates the second, moves stored entries by the profile written in the report and sets each profile as the project's "Written in Chat as" word (rule `lib/service/hours/split-by-profile.ts`, tested). Needed because a New Project Update post never opens a second project for a client that has an open one.
- Re-reading older months: `scripts/service-reread-stored.ts [--apply] --from=YYYY-MM` (dry run first; it applies the DM filter). Last full re-read 2026-11-25
  (`--from=2023-06`); **log 118 (report supersedes timer) is not yet re-read for older months** (current + last month self-correct).
- An import is per IST month, idempotent, under a Mongo lease (one at a time). Entries re-read for a removed client land in Review with no client.

### Project rules

- **Statuses**: Not started, Active, Blocked, Waiting for client, Partial hold (a live project, never touched by the automatic rules), On hold,
  Completed, Cancelled, Archived. **Any status can be set to any other** (log 54); reopening Completed needs a reason.
  A manual Completed / On hold is **dated the project's last report** (`lib/service/projects/manual-date.ts`) with the real time in `history[].madeAt`;
  past-period views use `madeAt` / `statusOnDay` (log 29, 59).
- **Automatic rules** (`activity-rules.ts`, after every import): 30 working days (Sundays off) with no hours = Active -> On hold (lifted by new hours);
  DM project with no team report for 60 days = On hold until a team report (`HOLD_UNTIL_TEAM_REASON` variant resumes on the first team report);
  a Completed project reopens on DM hours dated after its completion (`REOPEN_EXEMPT`: Ranjith K). Pure rules are tested.
- **Projects from posts**: New Project Update "Accepted the project of ..." creates client + hourly project (rate, BD, BA, start date); "Contract ended"
  completes the client's one open project only if the post is not older than the project and names no other profile (log 81). A TIMER STATUS report naming a
  new client with a known Upwork profile creates the project automatically (`auto-projects.ts`, last 45 days); an unknown profile or old report stays manual
  (`scripts/add-service-project.ts`). BA/BD lists: `ba-members.ts` / `bd-members.ts`.
- **Contract**: hourly (rate, weekly limit with dated steps; changing it asks "correction or scope change"), fixed (price; workable hours = price / $15,
  flagged not blocked when over), fixed + hourly rate = billed by the hours. Direct-profile projects are Fixed. `deptOverride` STAY / MOVED sets the overview's placement by hand.
- **Manual hours** (log 56): a `MANUAL_ADDED` entry on the project page, allocated to nobody (counts under Everyone, in revenue; not under My team only) until
  allocated to a DM member; edit/delete audited.

### Overview and pages

- `/service`: BA filter chips (`?ba=Name` or `none`, owner 2026-12-15; counts and totals follow it); tabs Active (Active, Blocked, Partial hold) | On hold | Not started | Closed | All; type All | Timer | Fixed; Week | Month period with calendar
  picker; "My team only" switch; "DM team" column ("N members", click lists people with hours; inactive and left members included); BA / BD column;
  every table sorted by money for the selected period (hours x rate). **On hold groups**: No activity (30 calendar days), Waiting for client, Moved to
  another department (others reported in 30 days, no team report), Team reported. **Month view shows "Taken" from the sales sheet** next to what hours
  were worth (log 113); a week shows none. Closed view: all-time hours and Taken, closing review.
- **Client websites** (owner 2026-12-18): `ServiceClient.websites` (max 3) shown as small links beside the project name on the overview ("🔗 Link", or 🔗1 🔗2 🔗3 when several; no extra column). Filled by `scripts/fill-client-websites.ts` (dry run, then `--apply`; skips clients that already have sites, `--overwrite` to redo) from URLs in the stored TIMER STATUS messages, noise hosts dropped (`import/client-websites.ts`). Model changed: restart dev server. Not run on live data yet; project-space messages are not read.
- Project page: metric cards, hours card (Week | Month, day bars you can click to see who worked), one team-hours table, manual hours card, Settings tab
  (contract, status, where it sits). "← Projects" keeps the list's filters (`?back=`).
- Red flag "Going the wrong way" (`projects/health.ts`, thresholds confirmed): week > 10% over limit, fixed past workable hours, hours falling, no report
  for 10 days, no Chat space but real hours (5 h in two weeks), plus Chat judgement. Shown on the overview (Active, On hold) and the summary page.
- **Team performance** (`/service/performance`): active members only on the Overview (two tables: availability on current projects, hours + review score),
  Members and member pages list everyone (left ones marked). Availability 8h30 x 5 (part-timers in `DM_AVAILABILITY`; Hamza by the day);
  allocation = usual week on running projects (last 28 days / 4). Member page: value earned, hours by client and month (drill-down, CSV), review score.
- **Review score** (`performance/score.ts`): hours-weighted stars, 5 stars weigh 2, 2 stars 2, 1 star 3, unreviewed counts as 3 stars; Cancelled / Not started excluded.
  The 136 closed projects without a review stay unrated (no automatic source left: sheet and New Project Update both exhausted).
- **Revenue**: the Revenue tab is gone (log 113). Sales-sheet money is in `service_revenue_taken`, matched per project by profile
  (`by-project.ts`). New months: `scripts/import-revenue-sheet.ts "<xlsx>" --months=YYYY-MM --apply`; one row fix: `scripts/set-revenue-row.ts`; one row the sheet lacks: `scripts/add-revenue-row.ts` (a month re-import replaces it, re-add after). Newest month imported: Oct 2026.
- **Approach again** (`/service/re-approach`, `lib/service/reapproach/score.ts`, owner 2026-12-15): finished clients ranked for new work from review stars, worth, repeat business and recency (data only, no Chat reading; a Chat pass is the next step if wanted); BA filter; clients with a running project or a 1-2 star review left out. Shows the Upwork profile. A client is left out if any client record of the same (normalised) name has a running project, even on another profile, or if any running project's name starts with the client's name ("Andrew Johnson – Hasan" rules out client "Andrew Johnson"). **"Do not approach"** button per row (owner 2026-12-16): `ServiceClient.doNotApproach` + note, `PUT /api/service/clients/[id]/do-not-approach` (`lib/service/api/clients-approach.ts`); marked clients move to a list at the bottom with "Allow again". Model changed: restart dev server. Not yet seen on live data.
- **Live Project Chat Summary** (`/service/space-scan`, `lib/service/chat/space-scan.ts`, `import/space-insights.ts`): one tab per Active project, pending tasks +
  opportunities from the project's Chat space(s) (links in `service_project_spaces`; `set-space-project.ts` (`--project-id=<uuid>` when two projects share a name), `link-matched-spaces.ts`, `match-spaces.ts`).
  Judging is done by Claude Code (`claude -p`, owner's subscription) on the owner's PC by `space-daily.ts`: reads each connected space's last 90 days through the
  token-protected export, compares with a snapshot, calls Claude only when threads changed, validates and stores the list (backup first). New active projects
  are linked automatically when exactly one space matches strongly. A project that leaves the Active list drops out of tabs and job (list kept).
  Rule-based wording scan remains as a collapsed fallback. Logs in `~/space-scan/`.

## 5. Themes half

- **Themes page** (`/themes`): the top table is live themes (`themeStoreLive`); below it **Not live yet** (filter All | Under Designing | Under Development | Uploaded | Under Review | Rejected, which All leaves out: rejected build project, or Silver in `CLOSED_THEMES`; Aspire = Rare is not listed; no Status column, the filter says it (owner 2026-12-30): Uploaded and Rejected are set by hand on the theme's project in Product Team, designing / development also follow reports). Rule in `lib/themes/lifecycle.ts`: public store > rejected > ops demo store sighting (= Under Review) > project status (owner 2026-12-26). Author of a theme not live is its project's portal. The main table is **grouped by author** (owner 2026-12-26; map in `lib/themes/authors.ts`, unlisted themes fall under Other: add a new theme there), ordered by update priority inside each group. The groups are an accordion, all closed at load. **Columns (owner 2026-12-30)**: the live and Not live yet tables share one fixed grid (`GRID` in `app/themes/_components/themeCells.tsx`), so columns line up in both and do not move when a group opens or the filter changes; a new column there needs a `width`. No Compare Themes or Feature Availability table (owner 2026-12-26: removed, do not rebuild); only the "Suggested feature updates" card (`FeatureSuggestions`) is below the theme tables. A table that colours its own header carries `data-own-colours`.
  Code comes from one Git repo per theme (`gitRepoUrl`, optional `GIT_ACCESS_TOKEN`); audit every 48 h or "Pull from Git and audit (all)" with a progress column;
  demo-store passwords are stored AES-encrypted and used per audit (PageSpeed cannot log in). Audit includes live checks (demo realism, feature availability,
  Core Web Vitals per preset needing `PAGESPEED_API_KEY`). New theme: `npm run theme:add -- "<Name>" --apply`. Theme Update projects are created automatically after an audit.
- **A theme appears by itself from a report** (owner 2026-12-26): `<Name> | <category> | <portal>` or `<Name> | Theme Design/Development` (no portal: set it on the project) by a designer or developer, name not a slip of a known theme/preset, report under 45 days old → theme + build project (`lib/chat/newThemes.ts`, `addReportedThemes` in `importReports.ts`). Anything else stays flagged; `scripts/add-new-theme.ts` adds by hand.
- **Feature Availability** (`lib/audit/availableFeatures.ts`, `liveFeatures.ts`, `lib/themes/featureSuggestions.ts`, UI `app/themes/_components/FeatureSuggestions.tsx`): a feature's status
  comes from code detectors, the live demo store (not seen live never lowers a status) and the Theme Store listing. **Code and listing are compared both ways (owner 2026-12-10)**: `featureMismatch` flags "listing names it, code does not" (the old conflict) and "code has it, listing does not name it", as two lists in a theme's Features card. Gift wrapping and Lookbooks now have code detectors (`FEATURE-GIFT-WRAP`, `FEATURE-LOOKBOOK` in `enhancementDetectors.ts`): feature-only checks that run on every audit with no seeded point (`FEATURE_ONLY_POINT_IDS`); a stored audit has no result for them until it is re-run.
  The "Suggested feature updates" card derives from those
  statuses, so it is only as right as the last audit: re-audit every theme (Themes > Pull from Git and audit all) and check the Theme Store listing step after changing it.
- **Product Team** (`/projects`): projects (Theme Design & Development, Preset Design & Development, Theme Update) built from Chat reports (`lib/chat/*`, `resolve.ts`
  holds the aliases and theme merges). Statuses follow who reports (designers = Under Designing, developers = Under Development, also from Design Completed: owner 2026-12-30) and where the theme is seen
  (ops demo store = Under Review, public store = Live); later statuses are set by hand. **A member ticked "Only works on theme updates and presets" keeps that on live themes only (owner 2026-12-30)**: on a theme being built that is not on the Theme Store their report is new-theme work (`resolve.ts`, `unreleased`). **Deadlines** (Design | Development tables): average-based working-day
  deadlines (Sundays off) per type and per stage, hand-set dates win, Rejected projects have none; status editable in the row.
  **Team**: members have `department` (Shopify / WordPress) and `leftOn`; out-of-team people leave Current Work, pickers, auto-assignment and Deadlines names (history kept).
  **Cost by theme** (hours x salary / 221 h, or per-live-theme commission via `scripts/set-pay.ts`; rework split after the first rejection date) lives in a collapsed section on Projects.
  Success rate: internal rejections count 50% for a Team Lead.
- **Cost vs Earning** (`/cost-vs-earning`, `app/cost-vs-earning/*`, rules `lib/themes/costVsEarning.ts` + test; owner 2026-12-07): per theme, cost to make (from `GET /api/costs`, INR)
  against the net share earned in a chosen sales period (from `GET /api/sales/summary`, USD `net`), converted **per month at the USD to INR rate on the 7th of that month** (owner 2026-12-10, confirmed: salaries are paid on the 7th and a month uses the 7th of the SAME month; the last business day on or before it when the 7th is a weekend; table `fx_rates`, `lib/themes/fxRates.ts`, `GET /api/fx-rates`, loaded by `scripts/fetch-fx-rates.ts [--from=YYYY-MM] [--apply]` from the ECB daily rates via api.frankfurter.dev, `--set YYYY-MM=<rate>` for a hand rate that fetches never overwrite). The ads manager's pay and the commission use the same monthly rates. The editable box (default 86, remembered in the browser) is now only the **fallback** for a month with no stored rate and for undated hand-entered days. Rates are NOT stored until the owner runs the fetch.
  Cost basis toggle: all cost to make (default) or only cost worked inside the period. Shows earned minus cost and earned / cost (the Status column was removed, owner 2026-12-10). "N d unpriced" counts only hand-entered days with no person recorded (`unpricedFixedDays`); record who worked them to price them with `scripts/set-fixed-days-by.ts "<Theme>"` (lists first; then `--phase design|development --by|--split`, `--apply`).
  My choices, change on request: the default rate, "net" (not gross) as earning, all-time cost as the default. Not yet seen on live data.
- **Sales** (`/sales`): sheet import or one **Google Sheet per theme** read daily (`Theme.salesSheetUrl`, needs the Sheets scope). Presets tab: a table per theme,
  allocation rules in `lib/sales/allocate.ts` (a store that switched to another of our themes counts under this theme's main preset; Dropped, Password protected,
  Store closed and Refunds are their own rows; the rows add up to the theme total). Categories tab shares three heads (Dropped, Closed, Password Protected).
  Stores tab lists switched stores only.
- **Reviews** (`/reviews`, `lib/themes/*Reviews*`, `reviewTracker.ts`): customers from the sales data, reviews read live from each Theme Store page (cached 12 h) and matched
  by store name; suggested matches need a manual Confirm; stages Ready to ask / Reminder due / Asked / Reviewed / Not askable. The app sends no e-mail itself:
  Themeshopy (Gravity, Rare, Soft) and SAMS (Nexus) send through Zoho (`review_mail_connections`); other themes get a mailto draft.
- **Analytics** (`/analytics`): GA4 per theme, installs table with store links, Open all / Copy all URLs, one table per theme on a shared property.
- **Demo Store / Theme Store** (`/demo-store`): ops demo-store tracker (public storefront only, hourly), Theme Store catalog and ranking, **Partner Directory**
  (contact details parsed from profile pages, monthly refresh).

## 6. Removed (do not rebuild without being asked; history in git and the log)

Shopify App Store section, the old Google Ads tab on Demo Store (rebuilt 2026-12-10 as Settings > Google Ads), **Attendance tab and data**, Service **Analytics** tab, Service **Revenue** tab (merged into the overview), the Marketing tab experiment,
the Not started -> On hold rule, TIMER ON/OFF as primary hours, the Postgres migration and `pg`, the audit hash chain (audit logging is off; `AdminAudit` calls are no-ops),
graphify (and its git hooks), `scripts/archive/` one-offs, the Duplicate project button, "Time tracking" on the project overview.

## 7. Open items (prioritised)

**Owner to do**

1. ~~Env files and backups~~ **Done 2026-12-14**: `.env.local`, `.env.production.local` and `backups/` confirmed in `C:\dev\shopify-theme-auditor`. The old OneDrive folder can be deleted once nothing is needed from it.
2. ~~Re-read older months for log 118~~ **Done 2026-12-14** (Render checked by the owner, `--from=2023-06 --apply`): 15 entries removed, 17 created, parsed hours 27,734 h -> 28,029 h (+295 h). **Spot-checked 2026-12-14 against the 9 Dec backup** (entries before Dec: net +290 h): 71 entries REJECTED -> PARSED (+232 h; 52 were DUPLICATE_POST under the old OFF-only rule, 11 were INVALID_DURATION from the several-ON-lines / bracketed-note parser fix), 14 new HeadsetGallery x Shopify entries (+74 h), 14 raised (+30 h), 8 now rejected (-17 h), 16 removed (-29 h). The three biggest flips (Rui Vieira daily reports, siblings are 0-minute timer messages) are real single reports; the other 68 were not read one by one.
3. ~~Drop the attendance collections~~ **Done (checked 2026-12-14)**: `scripts/drop-unused-collections.ts` dry run reports all its collections (attendance, Shopify App Store, audit logs) already gone.
4. Team page (Product Team > Team) after the deploy: Ghanshyam = Department WordPress (owner 2026-12-14: he works on Shopify Portals, not part of the theme team, ignored unless he works on our tasks; "WordPress" is only the app's out-of-team switch, an "Other" department would be a code change); Payal Thakur = Left on 2026-11-01; Aaquib Iqbal = Left on 2026-12-12; Arti Mishra = Left on 2026-10-31 (her last report day, read 2026-12-14; Ghanshyam still posted reports on 11 and 12 Dec: check they are not on our projects before moving him).
5. Zoho Mail review sending (log 106): create the Zoho server-based app, set `ZOHO_CLIENT_ID/SECRET/DATA_CENTER` on Render, sign in once per mailbox. Not run against Zoho yet.
6. Sales Google Sheets (log 93): paste sheet addresses for themes still without one (Gravity, Nexus, Noble, Rare; Soft, Voltix, Zeal saved but not read), enable the Sheets API + scope, reconnect Service Chat.
7. GA4: change the Zeal / Noble property's reporting time zone to India, then re-map it in Settings > GA4 Analytics. Zeal "Transform" preset category -> Wellness (Sales > Categories).
8. Rupali's 3 Dec report was dated by mistake (should be 4 Dec): correct it in Chat; the app counts it on the date written.
9. Import Adorn sales from before 27 Oct 2025 (older buyers and reviewers are missing, log 105).

**In progress (2026-12-07)**: (a) Cost vs Earning tab built, tested, not committed or seen on live data; (b) the owner reported the "Suggested feature updates" card as wrong
(Combined listing 2/11 missing: Gravity, Adorn; Gift wrapping: Renovate; Lookbooks: Gravity). **Checked against the live public Theme Store listings of all 11 themes (2026-12-07)**: those exact gaps
match the listings (Combined listing is not listed for Adorn and Gravity, Gift wrapping not for Renovate, Lookbooks not for Gravity), so the card agrees with the Theme Store; the three features have no
code detector, so only the listing and the live demo store decide them. One real bug found and fixed: the catalog label "Quantity pricing (Shopify Plus)" never matched the listing's "Quantity pricing"
(`listingHasFeature`, `lib/audit/availableFeatures.ts`). Built 2026-12-10 (C641): detectors for Gift wrapping / Lookbooks and the two-way flag; Combined listing already had its detector. Still to do: re-run Themes > Pull from Git and audit all (stored audits have no result for the two new checks), then read the flags. Was: the owner says which of the three is wrong in reality (does Gravity have lookbooks in its code, Renovate gift wrapping?), and
re-runs Themes > Pull from Git and audit all so stored code / live results are fresh.

(c) Rupali's report of Thu 3 Dec ("Timer Report: 03/12/2026", Ledty LavishCo 1:20 ON, Janell Saverin 1:00 ON, Alex Lev 4:00 OFF, HeadsetGallery x Shopify 1:00 OFF) was reported as "not fetched in last
week's report". Replayed through the real parser and planner with stub clients: all four blocks parse; Ledty, Janell and Alex Lev become 80 / 60 / 240 min; **HeadsetGallery x Shopify has no client or Upwork profile
in the app, so its 60 min waits in Review (UNKNOWN_CLIENT)** (known: auto-create needs a known profile, log 23). Live state not checked (no database access from here): the owner runs the new read-only
`scripts/service-show-entries.ts "Rupali" --from 2026-11-30 --to 2026-12-06` to see what is stored; if a message is missing the sync did not fetch it, if entries show client NONE they need a client
(`scripts/add-service-project.ts "HeadsetGallery" --profile <profile> --apply` if it is a DM client).
**Found and fixed 2026-12-07 (not yet deployed)**: the duplicate rule in `planImport` step 3 compared only the OFF minutes, so two different ON-timer-only reports of one person, client and day (0 OFF minutes each) looked identical and the
second was rejected as DUPLICATE_POST; it now compares OFF + ON (test in `import-plan.test.ts`). The owner saw Janell Saverin's 1:00 not counted: this is the likely cause, confirmed only after the live read-out above and a re-read
(the 15-minute sync re-reads this and last month after deploy). HeadsetGallery x Shopify stays in Review until it has a client + project (needs the Upwork profile).
**Cost vs Earning, extra costs (owner 2026-12-07)**: two more cost columns for the chosen sales period (`lib/themes/costExtras.ts`, tests; worked out on the server in `GET /api/cost-extras`): **Google Ads** spend per theme and month (table `ad_spend`, typed in a collapsed card or imported from a Google Ads report by `scripts/import-google-ads.ts "<csv|xlsx>"` (owner 2026-12-10: Month, Campaign, Cost export; campaign goes to the one theme named in it, `--map` overrides, unmatched campaigns are listed not imported; dry run then `--apply`); two sources, both daily (`lib/ads/scheduler.ts`): the **spend sheet** (no developer token: a script `lib/ads/adsScript.ts` pasted into the Google Ads manager account writes Month/Account/Currency/Campaign/Cost to a "Spend" tab and each account's lifetime spend and balance to an "Accounts" tab (balance only for accounts with an approved account budget; card accounts have none) of a Google Sheet, address saved in Settings > Google Ads, read with the Service Chat Google account; `lib/ads/sheetSpend.ts`) and the live Google Ads connection (Settings > Google Ads, `lib/ads/*`, `models/ads-connection.ts`, daily `lib/ads/scheduler.ts`, last 3 months; "Read all history" reads from 2023-01) fills the same table with source `google_ads`, replacing its rows for the months read; campaigns go to the one theme named in them, others are placed by hand in that tab (`ads_campaign_map`); USD and INR accounts only, INR at each month's rate. **Needs on the server: `GOOGLE_ADS_DEVELOPER_TOKEN` (manager account API Center; optional `ADS_OAUTH_REDIRECT_URI`, `GOOGLE_ADS_API_VERSION`), Google Ads API enabled in the Google Cloud project, the adwords scope under Data access, the callback `${APP_URL}/api/ads/google/callback` in the OAuth client, then Connect in Settings. Built 2026-12-10, neither source run against Google yet; the sheet needs no token and is the quick route**) and **Service team**, one combined figure = the ads manager's monthly pay split each month by each theme's ad spend
over the Vowel Web themes sold before Voltix (equal split over themes that sold when no spend is recorded) + the owner's commission per net sale on every theme except the sales of its first month with sales (refunds subtract). **The pay amounts are not shown
or typed on the page** (owner: "don't show this on the front end"): they are set with `scripts/set-cost-pay.ts --ads-manager-inr <n> --commission-inr <n> [--ads-themes "A,B"] --apply` (stored in `cost_settings`, never in the code) and the browser only receives each
theme's total. **Google Ads tab** (`/google-ads`, Themes bar, `app/google-ads/*`, `GET /api/ads/overview`; owner 2026-12-11): per account Current balance, This month's spend and This month's budget (daily budgets of enabled campaigns x days in the month, shared budgets once) from the spend sheet's "Accounts" tab (script columns "This month spend" / "This month budget"), plus this month's spend by theme. A sheet from an older script shows those two as blank with a hint to re-paste the script. Visible only on Themes > Cost vs Earning. Interpretation: "add it in service team cost" = this combined column; say if it should also appear in the Service Team section. Not seen on live data.
**Cost vs Earning** now shows Theme build, Presets and Updates columns (all included in the total; `monthLines` added to `computeThemeCosts`) and flags unpriced hours / days.

(d) **Checked live 2026-12-07 (read-only `service-show-entries.ts`)**: the 3 Dec report with Ledty / Janell / Alex Lev / HeadsetGallery is **Trishul's**, not Rupali's (the Chat sender label sits above a message), and all four are stored and counted for 3 Dec;
HeadsetGallery was attached by `add-service-project.ts "HeadsetGallery" --profile Direct --apply` (client + "HeadsetGallery – Direct", 3 entries / 5.0 h; set its fixed price with `set-service-project.ts`). Found: Trishul's 30 Nov Ledty block had two ON-TIMER lines
("02:10" and "01:40 (last week's cover)"); the parser kept only the last, the bracketed note made it invalid and the entry counted 0 (INVALID_ON_TIMER). Fixed: several ON / OFF lines of one block add up and a trailing bracketed note after a duration is ignored
(test in `import-real-formats.test.ts`); the entry becomes 3 h 50 min after deploy and the 15-minute sync (this and last month). Not deployed yet.

**Verify (built, not seen on live data or in a browser)**: overview "Taken" in Month view (log 113), Team performance Overview tables (114), DM team count popout (116),
Update-project design/development days (117), Deadlines tables and stage deadlines (110), Reviews tab suggestions and Zoho send (96, 105, 106), Presets charts (97), Cost vs Earning.

**Summer's status (owner 2026-12-30)**: Pranay Fanidhare's 7 Summer reports since 21 Dec (53.5 h) were flagged, not counted, because they are ticked "Only works on theme updates and presets"; the tick now applies to live themes only (C688). Also fixed: a developer's
report moves a Design Completed project on. Reports already flagged stayed so until someone pressed Re-check, so **every import now re-checks the flagged reports itself** (C691, `recheckFlaggedQuietly` in `lib/chat/importReports.ts`; preset work not logged as hours is left to the button;
a re-check no longer blanks `postedAt`). Its first run, previewed on the live data (read-only, 2026-12-30): 12 reports start counting (Summer 7, Auto 3, Velocity 2), their posters join those projects' teams, and only Summer changes status.
**Owner to decide**: Noaman Ather's 19 Dec Summer report (8.5 h) is flagged as update work, because its memo mentions an update and Summer has no Theme Update project: is such a report on a theme not live yet build work? Others stay flagged for their own reasons (the Re-check dialog and `scripts/list-flagged-reports.ts` list them).

**Data to settle (Service)**: **Tyler Wisdom split on the live database 2026-12-30** (owner): "Tyler Wisdom – Hasan" and "Tyler Wisdom – Pranit", one 29 Dec entry each, 0 unplaced; still to set by hand: BD and BA on both, and a Chat space each. Angela Blunt has 6 entries / 14.9 h unplaced (two open projects); "Andrew Johnson – Hasan" reports were on no project because both of the client's projects (same Upwork profile, no `chatKeywords`, both COMPLETED) matched "Hasan" (found 2026-12-14; owner: all DM hours go to **Andrew Johnson – Hasan (AI Video Creation)**). Done: the 4 entries on the old project (9.5 h, Sapana Singh) moved to it. **Correction 2026-12-21 (owner)**: the **Ashfaque**-profile Andrew Johnson project (Prashik, Manthan) is NOT Digital Marketing and is not in the app; only the **Hasan**-profile one (Hamza) is. The keyword `Andrew Johnson` on the Hasan project made it take every report, and an outsider's report was kept because the client has a team project. Rule (`dm-filter.ts`, explicit list `OTHER_TEAM_PROFILES`, owner chose the narrow version 2026-12-21): an outsider's report for a listed client + Upwork profile (Andrew Johnson + Ashfaque) is dropped; no other client is touched. A first, broader version (any known profile the client's DM projects do not use) was deployed briefly and deleted hours of Sal Joya, Carol XO and Uzair Khan through the 15-minute sync: after deploying the narrow one run `service-reread-stored.ts --from=2026-11` (dry run shows them as CREATE) then `--apply`. To do (owner, after deploy): remove the `Andrew Johnson` keyword from the Hasan project (Settings > Written in Chat as), then `scripts/service-reread-stored.ts --from=2026-11 [--client="Andrew Johnson"]` dry run (now lists REMOVE / CREATE / CHANGE), then `--apply` (removes the 7 Ashfaque entries, restores the wrongly deleted ones). `service-move-entries.ts` got a `--sender` filter but is not needed for this. **Resolved 2026-12-14 (superseded)**: `Andrew Johnson` saved in the AI Video project's "Written in Chat as" (places all current and future reports; the old project's field stays empty), 0 entries unplaced, project Active;
69 completed projects still carry the plain BD "Aliasger" (`Downloads/Aliasger-projects-to-classify.csv`); Sam Taye - Ashfaque stays unpriced; four fixed-price projects with
"no price" (Touria Mohaiti, Arsalan Lakhani, Asadullah Grp, Luisa Rivera) need a price in the contract editor; the DM filter may still drop reports from people not on a
project's team (add them to its team in Settings, or press Import month).

**Ideas not done**: cache one shared ChatReport read for Product Team endpoints, cache `GET /api/themes` / `/api/partners`, pagination of long tables, phone layouts for hand-written
tables (move to `ResponsiveTable`), a "known client, sale not in our data" mark (declined), AI vision review of demo images (needs an Anthropic key; skipped), converting the Service
Google Chat clients to one shared client, one API helper for the 94 theme-side routes (`lib/service/api/http.ts` is the model).
