// Who designed / developed a project and when each stage started (owner 2026-12-03, Deadlines columns). A designer is a team member whose
// designation says designer or UI/UX, a developer one whose designation says developer; Product Managers count for neither (the same
// reading as lib/projects/buildStatus.ts). A stage starts at the first report of someone in that role; the names are everyone in that
// role who reported on the project or is assigned to it.

const DESIGNER_RE = /designer|ui\/ux/i;
const DEVELOPER_RE = /developer/i;
const MANAGER_RE = /manager/i;

export type RoleOf = "designer" | "developer" | null;

export function roleOf(designation: string | null | undefined): RoleOf {
  const d = designation ?? "";
  if (MANAGER_RE.test(d)) return null;
  if (DEVELOPER_RE.test(d)) return "developer";
  if (DESIGNER_RE.test(d)) return "designer";
  return null;
}

export type RoleStarts = {
  designStart: string | null;
  developmentStart: string | null;
  designers: string[];
  developers: string[];
};

/** `reporters`: each person who reported with the day of their first report (YYYY-MM-DD); `assigned`: people on the project's team. */
export function roleStarts(
  reporters: { name: string; designation: string | null; firstOn: string }[],
  assigned: { name: string; designation: string | null }[]
): RoleStarts {
  const out: RoleStarts = { designStart: null, developmentStart: null, designers: [], developers: [] };
  const add = (list: string[], name: string) => {
    if (!list.includes(name)) list.push(name);
  };
  for (const r of [...reporters].sort((a, b) => a.firstOn.localeCompare(b.firstOn))) {
    const role = roleOf(r.designation);
    if (role === "designer") {
      out.designStart ??= r.firstOn;
      add(out.designers, r.name);
    } else if (role === "developer") {
      out.developmentStart ??= r.firstOn;
      add(out.developers, r.name);
    }
  }
  for (const a of assigned) {
    const role = roleOf(a.designation);
    if (role === "designer") add(out.designers, a.name);
    else if (role === "developer") add(out.developers, a.name);
  }
  return out;
}
