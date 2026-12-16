import "server-only";
import { ServiceClient } from "@/models/service-client";
import { recordServiceAudit } from "../audit/record";
import { bool, notFound, str } from "./http";

/** Approach again page: mark a client as one we must not contact for new work (or lift the mark). */
export async function setDoNotApproach(clientId: string, body: Record<string, unknown>) {
  const doNotApproach = bool(body.doNotApproach, "doNotApproach");
  const note = str(body.note, "note", { max: 300, optional: true }) ?? "";
  if (!(await ServiceClient.exists({ _id: clientId }))) throw notFound("Client not found");
  await ServiceClient.updateOne({ _id: clientId }, { $set: { doNotApproach, doNotApproachNote: doNotApproach ? note : "" } });
  await recordServiceAudit("client.do_not_approach_set", { clientId, doNotApproach });
  return { doNotApproach };
}
