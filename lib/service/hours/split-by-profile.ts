// A client whose work runs on two Upwork profiles is two projects (owner, 2026-12-30: Tyler Wisdom, one on Hasan and one on Pranit). Decides
// which of them an hour entry belongs to from the profile written in the report. Pure; used by scripts/service-split-client.ts.
import { normalizeName } from "../import/text";

export interface ProfileSide {
  /** The Upwork profile's name and aliases. */
  names: readonly string[];
}

/** The index of the one side whose profile is written in the report's client line, or null when none or more than one is. */
export function sideByWrittenProfile(e: { clientRaw: string | null; profile: string | null }, sides: readonly ProfileSide[]): number | null {
  const written = ` ${normalizeName(`${e.clientRaw ?? ""} ${e.profile ?? ""}`)} `;
  const hits = sides.flatMap((s, i) => (s.names.some((n) => normalizeName(n) && written.includes(` ${normalizeName(n)} `)) ? [i] : []));
  return hits.length === 1 ? hits[0]! : null;
}
