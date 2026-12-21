// Loads the projects on this site (after the 2026-11-16 migration, the Digital Marketing team's) with what ties an entry to each, for
// filterPlanToDigitalMarketing. Used by the Chat sync and the November clean-up script.
import type { DmProject } from "./dm-filter";
import { ServiceChatSender } from "@/models/service-chat";
import { ServiceClient } from "@/models/service-client";
import { ServiceProject } from "@/models/service-project";
import { ServiceUpworkProfile } from "@/models/service-upwork";
import { ServiceUser } from "@/models/service-user";
import { normalizeName } from "./text";

export async function loadDmProjects(): Promise<DmProject[]> {
  const [projects, clients, users, senders, profiles] = await Promise.all([
    ServiceProject.find({ clientId: { $ne: null } })
      .select("clientId chatKeywords people assignments upworkProfileId")
      .lean<
        Array<{
          _id: string;
          clientId: string;
          chatKeywords: string[];
          upworkProfileId: string | null;
          people: Array<{ name: string; senderId: string | null }>;
          assignments: Array<{ userId: string }>;
        }>
      >(),
    ServiceClient.find().select("name aliases").lean<Array<{ _id: string; name: string; aliases: string[] }>>(),
    ServiceUser.find().select("displayName").lean<Array<{ _id: string; displayName: string }>>(),
    ServiceChatSender.find().select("displayName userId").lean<Array<{ _id: string; displayName: string; userId: string | null }>>(),
    ServiceUpworkProfile.find().select("name aliases").lean<Array<{ _id: string; name: string; aliases: string[] }>>(),
  ]);
  const profileById = new Map(profiles.map((x) => [x._id, [x.name, ...x.aliases]]));
  const clientNames = new Map(clients.map((c) => [c._id, [c.name, ...c.aliases]]));
  const userName = new Map(users.map((u) => [u._id, u.displayName]));
  const senderName = new Map(senders.map((s) => [s._id, s.displayName]));
  const sendersOfUser = new Map<string, string[]>();
  for (const s of senders) if (s.userId) sendersOfUser.set(s.userId, [...(sendersOfUser.get(s.userId) ?? []), s.displayName]);
  return projects.map((p) => ({
    id: p._id,
    clientId: p.clientId,
    clientNames: clientNames.get(p.clientId) ?? [],
    keywords: p.chatKeywords,
    profileNames: (p.upworkProfileId && profileById.get(p.upworkProfileId)) || [],
    teamNames: [
      ...p.people.flatMap((x) => [x.name, x.senderId ? senderName.get(x.senderId) : undefined]),
      ...p.assignments.flatMap((a) => [userName.get(a.userId), ...(sendersOfUser.get(a.userId) ?? [])]),
    ].filter((n): n is string => !!n),
  }));
}

/** Every known Upwork profile name and alias, normalised: lets the DM filter tell "another profile of this client" from unreadable text. */
export async function loadKnownProfileNames(): Promise<Set<string>> {
  const rows = await ServiceUpworkProfile.find().select("name aliases").lean<Array<{ name: string; aliases: string[] }>>();
  return new Set(
    rows
      .flatMap((r) => [r.name, ...r.aliases])
      .map(normalizeName)
      .filter(Boolean)
  );
}
