import { connectToDatabase } from "@/lib/db/connect";
import { ServiceProject } from "@/models/service-project";

// Read-only: lists Service projects whose name contains the text (case ignored), with their exact name and status, so the name can be pasted
// into the scripts that need it exactly. Nothing is written.
//   npx tsx --env-file=.env.production.local scripts/service-find-project.ts "Gotya" "Cruz"
const needles = process.argv.slice(2).filter((a) => !a.startsWith("--"));

async function main() {
  if (needles.length === 0) throw new Error('Usage: service-find-project.ts "<part of name>" ["<another>" ...]');
  await connectToDatabase();
  for (const n of needles) {
    const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const found = await ServiceProject.find({ name: { $regex: escaped, $options: "i" } })
      .select("name status")
      .lean<Array<{ name: string; status: string }>>();
    console.log(`\n"${n}": ${found.length} project(s)`);
    for (const p of found) console.log(`  ${JSON.stringify(p.name)}  [${p.status}]`);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
);
