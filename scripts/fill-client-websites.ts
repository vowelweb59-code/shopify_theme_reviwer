/**
 * Finds each client's website(s) in the stored Chat messages and saves up to 3 on the client (shown as links on the Service overview).
 * Reads the stored TIMER STATUS messages its hour entries came from (project-space messages are not read here).
 * Dry run by default (prints what it would save); a client that already has websites is skipped unless --overwrite.
 *
 *   npx tsx --env-file=.env.production.local scripts/fill-client-websites.ts
 *   npx tsx --env-file=.env.production.local scripts/fill-client-websites.ts --apply
 */
import { connectToDatabase } from "../lib/db/connect";
import { topWebsites } from "../lib/service/import/client-websites";
import { ServiceChatMessage } from "../models/service-chat";
import { ServiceClient } from "../models/service-client";
import { ServiceTimeEntry } from "../models/service-time-entry";

const flag = (n: string) => process.argv.includes(`--${n}`);

async function main() {
  const apply = flag("apply");
  const overwrite = flag("overwrite");
  const mongoose = await connectToDatabase();
  console.log(`${apply ? "APPLY" : "Dry run"} against ${mongoose.connection.host} / ${mongoose.connection.name}\n`);

  const clients = await ServiceClient.find().select("name websites").lean<Array<{ _id: string; name: string; websites?: string[] }>>();
  // client -> source message ids (only messages whose text could hold a link are fetched below)
  const pairs = await ServiceTimeEntry.aggregate<{ _id: string; msgs: string[] }>([
    { $match: { clientId: { $ne: null } } },
    { $group: { _id: "$clientId", msgs: { $addToSet: "$sourceMessageId" } } },
  ]);
  const msgsOf = new Map(pairs.map((p) => [p._id, p.msgs]));

  let changed = 0;
  for (const c of clients) {
    if (c.websites?.length && !overwrite) continue;
    const ids = msgsOf.get(c._id) ?? [];
    const texts: string[] = [];
    for (let i = 0; i < ids.length; i += 500) {
      const rows = await ServiceChatMessage.find({ _id: { $in: ids.slice(i, i + 500) }, text: /https?:\/\/|www\./i })
        .select("text")
        .lean<Array<{ text: string }>>();
      texts.push(...rows.map((r) => r.text));
    }
    const sites = topWebsites(texts, 3);
    if (!sites.length) continue;
    changed++;
    console.log(`${c.name}: ${sites.join("  ")}`);
    if (apply) await ServiceClient.updateOne({ _id: c._id }, { $set: { websites: sites } });
  }
  console.log(`\n${changed} client(s) ${apply ? "updated" : "would be updated"}. ${apply ? "" : "Run again with --apply to save."}`);
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
