import mongoose from "mongoose";
import { DEPARTMENTS, type Department } from "./teamStatus";
import {
  MAX_DESCRIPTION,
  MAX_DURATION_DAYS,
  MAX_HOURS_PER_ENTRY,
  MAX_NAME,
  MAX_NOTE,
  MAX_PROJECT_MEMBERS,
  MAX_ROUNDS,
  MAX_TEXT,
  PORTALS,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  REJECTION_STAGES,
  REJECTION_TYPES,
  type Portal,
  type RejectionStage,
  type RejectionType,
  type ProjectStatus,
  type ProjectType,
} from "./constants";
import type { Round } from "./rounds";

// Untrusted-payload normalizers for the team and project routes. Each returns
// either the cleaned value or an error message, so a route can answer 400
// with a reason.
type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function text(raw: unknown, label: string, max: number, required: boolean): Result<string> {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (required && !value) return { ok: false, error: `${label} is required.` };
  if (value.length > max) return { ok: false, error: `${label} must be ${max} characters or fewer.` };
  return { ok: true, value };
}

type Pay = {
  inactive?: boolean;
  department?: Department;
  leftOn?: Date | null;
  monthlySalary?: number | null;
  payModel?: "salary" | "per_live";
  perLiveTheme?: number | null;
  perLivePreset?: number | null;
};

export function parseTeamMemberInput(
  body: Record<string, unknown>
): Result<{ name: string; email: string | null; designation: string; updatesAndPresetsOnly?: boolean } & Pay> {
  const name = text(body.name, "Name", MAX_NAME, true);
  if (!name.ok) return name;
  const designation = text(body.designation, "Designation", MAX_TEXT, true);
  if (!designation.ok) return designation;
  const email = text(body.email, "Email", MAX_NAME * 2, false);
  if (!email.ok) return email;
  if (email.value && !EMAIL_RE.test(email.value)) return { ok: false, error: "Email is not a valid address." };
  // Only when sent, so an older client's save doesn't reset it.
  const flag = typeof body.updatesAndPresetsOnly === "boolean" ? { updatesAndPresetsOnly: body.updatesAndPresetsOnly } : {};
  // Pay (INR), each only when sent; blank / null clears an amount.
  const salary: Pay = {};
  for (const [key, label] of [
    ["monthlySalary", "Monthly salary"],
    ["perLiveTheme", "Amount per live theme"],
    ["perLivePreset", "Amount per live preset"],
  ] as const) {
    if (!(key in body)) continue;
    const raw = body[key];
    if (raw === null || raw === "" || raw === undefined) salary[key] = null;
    else {
      const n = typeof raw === "number" ? raw : Number(String(raw).replace(/,/g, ""));
      if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return { ok: false, error: `${label} must be a number between 0 and 10,000,000.` };
      salary[key] = Math.round(n);
    }
  }
  if (typeof body.inactive === "boolean") salary.inactive = body.inactive;
  if ("department" in body) {
    if (!DEPARTMENTS.includes(body.department as Department)) return { ok: false, error: "Department must be Shopify or WordPress." };
    salary.department = body.department as Department;
  }
  if ("leftOn" in body) {
    const left = parseDateOnly(body.leftOn, "Left on");
    if (!left.ok) return left;
    salary.leftOn = left.value;
  }
  if ("payModel" in body) {
    if (body.payModel !== "salary" && body.payModel !== "per_live") return { ok: false, error: "Pay type must be salary or per live." };
    salary.payModel = body.payModel;
  }
  return { ok: true, value: { name: name.value, email: email.value ? email.value.toLowerCase() : null, designation: designation.value, ...flag, ...salary } };
}

/** "YYYY-MM-DD" (or empty -> null) to a UTC-midnight Date, so a date picked in any time zone round-trips unchanged. */
export function parseDateOnly(raw: unknown, label: string): Result<Date | null> {
  if (raw === null || raw === undefined || raw === "") return { ok: true, value: null };
  if (typeof raw !== "string" || !DATE_RE.test(raw)) return { ok: false, error: `${label} must be a YYYY-MM-DD date.` };
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw) return { ok: false, error: `${label} is not a real date.` };
  return { ok: true, value: date };
}

export function parseStatus(raw: unknown): Result<ProjectStatus> {
  return PROJECT_STATUSES.includes(raw as ProjectStatus) ? { ok: true, value: raw as ProjectStatus } : { ok: false, error: "Status is not valid." };
}

/** Blank/null -> null (not recorded); otherwise one of REJECTION_STAGES. */
export function parseRejectionStage(raw: unknown): Result<RejectionStage | null> {
  if (raw === null || raw === undefined || raw === "") return { ok: true, value: null };
  return REJECTION_STAGES.includes(raw as RejectionStage) ? { ok: true, value: raw as RejectionStage } : { ok: false, error: "Rejection stage is not valid." };
}

/** Blank/null -> null (not recorded); otherwise one of REJECTION_TYPES. */
export function parseRejectionType(raw: unknown): Result<RejectionType | null> {
  if (raw === null || raw === undefined || raw === "") return { ok: true, value: null };
  return REJECTION_TYPES.includes(raw as RejectionType) ? { ok: true, value: raw as RejectionType } : { ok: false, error: "Rejection type is not valid." };
}

/** Blank/null -> null (no portal yet); otherwise one of PORTALS. */
export function parsePortal(raw: unknown): Result<Portal | null> {
  if (raw === null || raw === undefined || raw === "") return { ok: true, value: null };
  return PORTALS.includes(raw as Portal) ? { ok: true, value: raw as Portal } : { ok: false, error: "Portal is not valid." };
}

/** A missing type means Theme Design & Development, matching rows saved before types existed. */
export function parseProjectType(raw: unknown): Result<ProjectType> {
  if (raw === undefined || raw === null || raw === "") return { ok: true, value: "theme_development" };
  return PROJECT_TYPES.includes(raw as ProjectType) ? { ok: true, value: raw as ProjectType } : { ok: false, error: "Project type is not valid." };
}

export function parseTimeEntryInput(body: Record<string, unknown>): Result<{ memberId: string; date: Date; hours: number; note: string }> {
  const memberId = String(body.memberId ?? "");
  if (!mongoose.Types.ObjectId.isValid(memberId)) return { ok: false, error: "Choose a team member." };
  const date = parseDateOnly(body.date, "Date");
  if (!date.ok) return date;
  if (!date.value) return { ok: false, error: "Date is required." };
  const hours = typeof body.hours === "number" ? body.hours : Number(body.hours);
  if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_HOURS_PER_ENTRY) {
    return { ok: false, error: `Hours must be more than 0 and at most ${MAX_HOURS_PER_ENTRY}.` };
  }
  const note = text(body.note, "Note", MAX_NOTE, false);
  if (!note.ok) return note;
  return { ok: true, value: { memberId, date: date.value, hours: Math.round(hours * 100) / 100, note: note.value } };
}

/** Drops malformed entries and duplicate members (first wins); an empty role becomes null. */
export function parseProjectMembers(raw: unknown): Result<{ memberId: string; role: string | null }[]> {
  if (!Array.isArray(raw)) return { ok: false, error: "members must be an array." };
  const seen = new Set<string>();
  const members: { memberId: string; role: string | null }[] = [];
  for (const entry of raw) {
    const memberId = String((entry as { memberId?: unknown })?.memberId ?? "");
    if (!mongoose.Types.ObjectId.isValid(memberId) || seen.has(memberId)) continue;
    const role = text((entry as { role?: unknown })?.role, "Role", MAX_TEXT, false);
    if (!role.ok) return role;
    seen.add(memberId);
    members.push({ memberId, role: role.value || null });
  }
  if (members.length > MAX_PROJECT_MEMBERS) return { ok: false, error: `A project can have at most ${MAX_PROJECT_MEMBERS} members.` };
  return { ok: true, value: members };
}

/** The whole earlier-rounds list (status, days, team, note per round); a malformed round is an error rather than dropped, since each one is rejection history. */
export function parseRounds(raw: unknown): Result<Round[]> {
  if (!Array.isArray(raw)) return { ok: false, error: "rounds must be an array." };
  if (raw.length > MAX_ROUNDS) return { ok: false, error: `A project can have at most ${MAX_ROUNDS} earlier rounds.` };
  const rounds: Round[] = [];
  for (const entry of raw) {
    const r = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const status = parseStatus(r.status);
    if (!status.ok) return status;
    const designDays = parseDays(r.designDays, "Design duration");
    if (!designDays.ok) return designDays;
    const developmentDays = parseDays(r.developmentDays, "Development duration");
    if (!developmentDays.ok) return developmentDays;
    const rejectionStage = parseRejectionStage(r.rejectionStage);
    if (!rejectionStage.ok) return rejectionStage;
    const rejectionType = parseRejectionType(r.rejectionType);
    if (!rejectionType.ok) return rejectionType;
    const rejectedOn = parseDateOnly(r.rejectedOn, "Rejection date");
    if (!rejectedOn.ok) return rejectedOn;
    const members = parseProjectMembers(r.members ?? []);
    if (!members.ok) return members;
    const note = text(r.note, "Note", MAX_DESCRIPTION, false);
    if (!note.ok) return note;
    rounds.push({
      status: status.value,
      rejectionStage: rejectionStage.value,
      rejectionType: rejectionType.value,
      rejectedOn: rejectedOn.value,
      designDays: designDays.value,
      developmentDays: developmentDays.value,
      members: members.value,
      note: note.value,
    });
  }
  return { ok: true, value: rounds };
}

/** Blank/null -> null (not known); otherwise a number of days from 0 up to MAX_DURATION_DAYS, kept to 2 decimals. */
export function parseDays(raw: unknown, label: string): Result<number | null> {
  if (raw === null || raw === undefined || raw === "") return { ok: true, value: null };
  const days = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(days) || days < 0 || days > MAX_DURATION_DAYS) {
    return { ok: false, error: `${label} must be a number of days from 0 to ${MAX_DURATION_DAYS}.` };
  }
  return { ok: true, value: Math.round(days * 100) / 100 };
}

type ProjectFields = {
  deadline?: Date | null;
  designDeadline?: Date | null;
  developmentDeadline?: Date | null;
  rejectedOn?: Date | null;
  rejectionStage?: RejectionStage | null;
  rejectionType?: RejectionType | null;
  name?: string;
  portal?: Portal | null;
  description?: string;
  status?: ProjectStatus;
  designDays?: number | null;
  developmentDays?: number | null;
};

/** `partial` (PATCH) validates only the keys present; otherwise (POST) a name is required. */
export function parseProjectFields(body: Record<string, unknown>, partial: boolean): Result<ProjectFields> {
  const out: ProjectFields = {};
  if (!partial || "name" in body) {
    const name = text(body.name, "Name", MAX_NAME, true);
    if (!name.ok) return name;
    out.name = name.value;
  }
  if ("description" in body) {
    const description = text(body.description, "Description", MAX_DESCRIPTION, false);
    if (!description.ok) return description;
    out.description = description.value;
  }
  if ("portal" in body) {
    const portal = parsePortal(body.portal);
    if (!portal.ok) return portal;
    out.portal = portal.value;
  }
  if ("status" in body) {
    const status = parseStatus(body.status);
    if (!status.ok) return status;
    out.status = status.value;
  }
  if ("deadline" in body) {
    const deadline = parseDateOnly(body.deadline, "Deadline");
    if (!deadline.ok) return deadline;
    out.deadline = deadline.value;
  }
  if ("designDeadline" in body) {
    const d = parseDateOnly(body.designDeadline, "Design deadline");
    if (!d.ok) return d;
    out.designDeadline = d.value;
  }
  if ("developmentDeadline" in body) {
    const d = parseDateOnly(body.developmentDeadline, "Development deadline");
    if (!d.ok) return d;
    out.developmentDeadline = d.value;
  }
  if ("rejectedOn" in body) {
    const rejectedOn = parseDateOnly(body.rejectedOn, "Rejection date");
    if (!rejectedOn.ok) return rejectedOn;
    out.rejectedOn = rejectedOn.value;
  }
  if ("rejectionStage" in body) {
    const stage = parseRejectionStage(body.rejectionStage);
    if (!stage.ok) return stage;
    out.rejectionStage = stage.value;
  }
  if ("rejectionType" in body) {
    const type = parseRejectionType(body.rejectionType);
    if (!type.ok) return type;
    out.rejectionType = type.value;
  }
  for (const key of ["designDays", "developmentDays"] as const) {
    if (!(key in body)) continue;
    const days = parseDays(body[key], key === "designDays" ? "Design duration" : "Development duration");
    if (!days.ok) return days;
    out[key] = days.value;
  }
  return { ok: true, value: out };
}
