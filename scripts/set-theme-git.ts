/**
 * Saves the Git repository of one or more themes (Themes > a theme > Code source), so the 48-hour audit and "Pull from Git and audit all"
 * can read their code. A theme is found by its exact name, case-insensitive. Addresses only: no token is stored here (private repos use
 * GIT_ACCESS_TOKEN on Render).
 *
 *   npx tsx --env-file=.env.production.local scripts/set-theme-git.ts "Nexus=https://github.com/owner/Nexus" "Noble=https://github.com/owner/Noble#main"
 *   (add --apply to write; a "#branch" after the URL sets the branch, otherwise the repo's default branch is used)
 */
import { connectToDatabase } from "../lib/db/connect";
import { AdminAudit } from "../models/admin-audit";
import { Theme } from "../models/theme";

const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const pairs = argv.filter((a) => !a.startsWith("--"));

async function main() {
  if (!pairs.length) throw new Error('Usage: set-theme-git.ts "Theme=https://github.com/owner/repo[#branch]" ... [--apply]');
  const mongoose = await connectToDatabase();
  console.log(`${apply ? "APPLYING to" : "Dry run against"} ${mongoose.connection.host} / ${mongoose.connection.name}\n`);
  for (const pair of pairs) {
    const eq = pair.indexOf("=");
    if (eq < 1) throw new Error(`"${pair}" is not Theme=URL`);
    const name = pair.slice(0, eq).trim();
    const [url, branch] = pair
      .slice(eq + 1)
      .trim()
      .split("#");
    if (!/^https:\/\/[^\s/]+\/\S+$/.test(url)) throw new Error(`"${url}" must be an https repository address`);
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const themes = await Theme.find({ name: new RegExp(`^${escaped}$`, "i") })
      .select("name gitRepoUrl gitBranch")
      .lean<{ _id: unknown; name: string; gitRepoUrl: string | null; gitBranch: string | null }[]>();
    if (themes.length !== 1) throw new Error(`${themes.length} themes are named "${name}"`);
    const t = themes[0];
    console.log(`${t.name}: ${t.gitRepoUrl ?? "none"} -> ${url}${branch ? ` (branch ${branch})` : ""}`);
    if (!apply) continue;
    await Theme.updateOne({ _id: t._id }, { $set: { gitRepoUrl: url, gitBranch: branch || null } });
    await AdminAudit.create({
      action: "themes.set_git",
      detail: { theme: t.name, was: t.gitRepoUrl, now: url, branch: branch || null },
    });
  }
  console.log(apply ? "\nDone." : "\nDry run: nothing written. Add --apply to save.");
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
);
