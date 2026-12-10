import { connectToDatabase } from "../lib/db/connect";
import { Project } from "../models/project";
import { TeamMember } from "../models/team-member";
import { Theme } from "../models/theme";

// Records WHO worked the hand-entered design / development days of a theme's Theme Design & Development project, so Cost vs Earning can price
// them (lib/projects/fixedDayInputs.ts). Days with no person are shown as "N d unpriced". Without --phase it only lists the theme's projects
// and what is recorded (read-only). Dry run unless --apply (the owner runs it). The names come from you: nothing is guessed.
//
//   list:      npx tsx --env-file=.env.production.local scripts/set-fixed-days-by.ts "Dynamic"
//   one person: ... "Dynamic" --phase design --by "Junaid Khan" [--apply]
//   several:    ... "Dynamic" --phase development --split "Ehtesham Deshmukh:0.6,Arti Mishra:0.4" [--apply]    (shares add up to 1)
//
// Names are matched as a part of the team member's name and must match exactly one person. Setting --by clears a split and the reverse.
const argv = process.argv.slice(2);
const apply = argv.includes("--apply");
const flag = (n: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const themeName = argv.find((a, i) => !a.startsWith("--") && (i === 0 || !argv[i - 1].startsWith("--")));

async function main() {
  if (!themeName)
    throw new Error('Usage: set-fixed-days-by.ts "<Theme>" [--phase design|development (--by "<Name>" | --split "<Name>:<share>,...")] [--apply]');
  await connectToDatabase();
  const themes = await Theme.find({ name: { $regex: `^${themeName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } })
    .select("name")
    .lean<{ _id: unknown; name: string }[]>();
  if (themes.length !== 1) throw new Error(`${themes.length} themes are named "${themeName}"; need exactly one.`);
  const members = await TeamMember.find().select("name").lean<{ _id: unknown; name: string }[]>();
  const nameOf = (id: unknown) => members.find((m) => String(m._id) === String(id))?.name ?? "(removed member)";
  const find = (part: string) => {
    const hit = members.filter((m) => m.name.toLowerCase().includes(part.trim().toLowerCase()));
    if (hit.length !== 1) throw new Error(`"${part}" matches ${hit.length} team members; need exactly one.`);
    return hit[0];
  };

  const projects = await Project.find({ themeId: themes[0]._id, $or: [{ type: "theme_development" }, { type: null }, { type: { $exists: false } }] }).lean<
    Array<{
      _id: unknown;
      designDays?: number | null;
      developmentDays?: number | null;
      designDaysBy?: unknown;
      developmentDaysBy?: unknown;
      designDaysSplit?: { memberId: unknown; share: number }[];
      developmentDaysSplit?: { memberId: unknown; share: number }[];
    }>
  >();
  if (projects.length === 0) throw new Error(`No Theme Design & Development project for ${themes[0].name}.`);

  const recorded = (by: unknown, split?: { memberId: unknown; share: number }[]) =>
    split && split.length > 0 ? split.map((s) => `${nameOf(s.memberId)} ${s.share}`).join(", ") : by ? nameOf(by) : "NO PERSON (unpriced)";
  for (const p of projects) {
    console.log(`Project ${String(p._id)}`);
    console.log(`  design: ${p.designDays ?? 0} d, ${recorded(p.designDaysBy, p.designDaysSplit)}`);
    console.log(`  development: ${p.developmentDays ?? 0} d, ${recorded(p.developmentDaysBy, p.developmentDaysSplit)}`);
  }

  const phase = flag("phase");
  if (!phase) return console.log("\nRead-only. Add --phase and --by or --split to record who worked a phase.");
  if (phase !== "design" && phase !== "development") throw new Error('--phase must be "design" or "development".');
  if (projects.length !== 1) throw new Error(`${projects.length} projects found; this script sets one. Nothing changed.`);
  const by = flag("by");
  const splitText = flag("split");
  if ((by ? 1 : 0) + (splitText ? 1 : 0) !== 1) throw new Error("Give exactly one of --by or --split.");

  let set: Record<string, unknown>;
  let shown: string;
  if (by) {
    const m = find(by);
    set = { [`${phase}DaysBy`]: m._id, [`${phase}DaysSplit`]: [] };
    shown = m.name;
  } else {
    const parts = (splitText as string).split(",").map((x) => {
      const [n, sh] = x.split(":");
      const share = Number(sh);
      if (!n || !Number.isFinite(share) || share <= 0 || share > 1) throw new Error(`Bad share in "${x}": use Name:0.6 (between 0 and 1).`);
      return { memberId: find(n)._id, name: find(n).name, share };
    });
    const sum = parts.reduce((t, x) => t + x.share, 0);
    if (Math.abs(sum - 1) > 0.001) throw new Error(`Shares add up to ${sum}, not 1.`);
    set = { [`${phase}DaysSplit`]: parts.map(({ memberId, share }) => ({ memberId, share })), [`${phase}DaysBy`]: null };
    shown = parts.map((x) => `${x.name} ${x.share}`).join(", ");
  }
  console.log(`\n${apply ? "APPLYING" : "Dry run"}: ${themes[0].name} ${phase} days -> ${shown}`);
  if (!apply) return console.log("Nothing written. Add --apply to save.");
  await Project.updateOne({ _id: projects[0]._id }, { $set: set });
  console.log("Done. Cost vs Earning prices them on the next load.");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
);
