// Whether a team member is part of the Shopify theme team on a given day (owner 2026-12-03: one member moved to the WordPress department,
// two others left on a known date). The directory had only an Inactive checkbox; now a member also has a department and a "left on" day.
//   - Inactive (checkbox): out, whatever the day.
//   - Department "WordPress": out of the Shopify team's pages (Current Work, project pickers, automatic assignment, the stage names on Deadlines);
//     the person stays on the Team page and their past reports and projects are untouched.
//   - Left on <day>: in up to and including that day (the day of their last report), out from the next day.

export const DEPARTMENTS = ["Shopify", "WordPress"] as const;
export type Department = (typeof DEPARTMENTS)[number];

type MemberLike = { department?: string | null; inactive?: boolean | null; leftOn?: Date | string | null };

const dayOf = (d: Date | string) => (typeof d === "string" ? d : d.toISOString()).slice(0, 10);

export function hasLeft(m: MemberLike, today: string): boolean {
  return !!m.inactive || (!!m.leftOn && today > dayOf(m.leftOn));
}

export function inOtherDepartment(m: MemberLike): boolean {
  return !!m.department && m.department !== "Shopify";
}

/** In the Shopify theme team on `today`: not inactive, not left yet, and not in another department. */
export function isInShopifyTeam(m: MemberLike, today: string): boolean {
  return !hasLeft(m, today) && !inOtherDepartment(m);
}
