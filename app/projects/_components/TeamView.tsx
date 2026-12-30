"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { Button } from "@/app/_components/ui/Button";
import { Modal } from "@/app/_components/ui/Modal";
import { EmptyState } from "@/app/_components/ui/EmptyState";
import { ResponsiveTable, type TableColumn } from "@/app/_components/ui/Table";
import { DESIGNATION_SUGGESTIONS } from "@/lib/projects/constants";
import { successRate, type OutcomeEntry } from "@/lib/projects/rounds";
import { Tabs } from "@/app/_components/ui/Tabs";

type Member = {
  _id: string;
  name: string;
  email: string | null;
  designation: string;
  updatesAndPresetsOnly?: boolean;
  inactive?: boolean;
  department?: "Shopify" | "WordPress";
  leftOn?: string | null;
  monthlySalary?: number | null;
  payModel?: "salary" | "per_live";
  perLiveTheme?: number | null;
  perLivePreset?: number | null;
  projectCount: number;
  rejectionCount: number;
  approvedCount: number;
  decidedRejectedCount: number;
  decidedRejectedWeight?: number;
  approvedIn: OutcomeEntry[];
  rejectedIn: OutcomeEntry[];
};

// Designations are free text ("Product Manager", "Sr Shopify Developer", ...), so a role is matched by keyword.
const ROLE_TABS = [
  { label: "Manager", match: (m: Member) => /manager/i.test(m.designation) },
  { label: "Shopify Developer", match: (m: Member) => /shopify developer/i.test(m.designation) },
  { label: "UI/UX Designer", match: (m: Member) => /ui\/ux/i.test(m.designation) },
] as const;

function OutcomeButton({ count, label, onClick }: { count: number; label: string; onClick: () => void }) {
  if (count === 0) return <span className="text-zinc-400">0</span>;
  return (
    <button type="button" aria-label={label} onClick={onClick} className="font-medium text-primary underline decoration-dotted underline-offset-2">
      {count}
    </button>
  );
}

const INPUT = "rounded-md border border-border-subtle bg-transparent px-3 py-2";

function MemberModal({
  member,
  open,
  onOpenChange,
  onSaved,
}: {
  member: Member | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(member?.name ?? "");
  const [email, setEmail] = useState(member?.email ?? "");
  const [designation, setDesignation] = useState(member?.designation ?? "");
  const [updatesOnly, setUpdatesOnly] = useState(member?.updatesAndPresetsOnly ?? false);
  const [inactive, setInactive] = useState(member?.inactive ?? false);
  const [department, setDepartment] = useState<"Shopify" | "WordPress">(member?.department ?? "Shopify");
  const [leftOn, setLeftOn] = useState(member?.leftOn ? member.leftOn.slice(0, 10) : "");
  const [salary, setSalary] = useState(member?.monthlySalary != null ? String(member.monthlySalary) : "");
  const [payModel, setPayModel] = useState<"salary" | "per_live">(member?.payModel ?? "salary");
  const [perTheme, setPerTheme] = useState(member?.perLiveTheme != null ? String(member.perLiveTheme) : "");
  const [perPreset, setPerPreset] = useState(member?.perLivePreset != null ? String(member.perLivePreset) : "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(member ? `/api/team/${member._id}` : "/api/team", {
        method: member ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          designation,
          updatesAndPresetsOnly: updatesOnly,
          inactive,
          department,
          leftOn: leftOn || null,
          monthlySalary: salary.trim() === "" ? null : salary,
          payModel,
          perLiveTheme: perTheme.trim() === "" ? null : perTheme,
          perLivePreset: perPreset.trim() === "" ? null : perPreset,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Failed to save the team member.");
        return;
      }
      onOpenChange(false);
      onSaved();
    } catch {
      setError("Lost connection to the server. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={member ? "Edit team member" : "Add team member"}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-zinc-700 dark:text-zinc-300">Name</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-zinc-700 dark:text-zinc-300">Designation</span>
          <input
            required
            list="designations"
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            className={INPUT}
            placeholder="e.g. Shopify Developer"
          />
          <datalist id="designations">
            {DESIGNATION_SUGGESTIONS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-zinc-700 dark:text-zinc-300">Email (optional)</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-zinc-700 dark:text-zinc-300">Paid by</span>
          <select value={payModel} onChange={(e) => setPayModel(e.target.value as "salary" | "per_live")} className={INPUT}>
            <option value="salary">Monthly salary</option>
            <option value="per_live">Commission per live theme / preset</option>
          </select>
        </label>
        {payModel === "salary" ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-zinc-700 dark:text-zinc-300">Monthly salary, INR (optional)</span>
            <input
              type="number"
              min={0}
              step="1"
              inputMode="numeric"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
              className={INPUT}
              placeholder="e.g. 45000"
            />
            <span className="text-xs text-zinc-500">
              Used only for project costs: an hour of this person&apos;s reported time costs salary / (26 days x 8.5 h). Shown to everyone signed in.
            </span>
          </label>
        ) : (
          <div className="flex flex-col gap-1 text-sm">
            <div className="flex gap-3">
              <label className="flex flex-1 flex-col gap-1">
                <span className="text-zinc-700 dark:text-zinc-300">Per live theme, INR</span>
                <input
                  type="number"
                  min={0}
                  step="1"
                  inputMode="numeric"
                  value={perTheme}
                  onChange={(e) => setPerTheme(e.target.value)}
                  className={INPUT}
                  placeholder="e.g. 10000"
                />
              </label>
              <label className="flex flex-1 flex-col gap-1">
                <span className="text-zinc-700 dark:text-zinc-300">Per live preset, INR</span>
                <input
                  type="number"
                  min={0}
                  step="1"
                  inputMode="numeric"
                  value={perPreset}
                  onChange={(e) => setPerPreset(e.target.value)}
                  className={INPUT}
                  placeholder="e.g. 5000"
                />
              </label>
            </div>
            <span className="text-xs text-zinc-500">
              Earned for each Theme / Preset Design &amp; Development project that goes Live and that this person is on (assigned or reported). Their hours are
              not priced by the hour.
            </span>
          </div>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={updatesOnly} onChange={(e) => setUpdatesOnly(e.target.checked)} className="mt-1" />
          <span className="text-zinc-700 dark:text-zinc-300">
            Only works on theme updates and presets
            <span className="block text-xs text-zinc-500">
              Their Google Chat time reports on live themes are logged as preset work or Theme Update hours. Work on a theme that isn&apos;t live yet still
              counts as building it.
            </span>
          </span>
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-700 dark:text-zinc-300">
          Department
          <select
            className="rounded-md border border-border-subtle bg-transparent px-2 py-1.5 text-sm"
            value={department}
            onChange={(e) => setDepartment(e.target.value as "Shopify" | "WordPress")}
          >
            <option value="Shopify">Shopify (theme team)</option>
            <option value="WordPress">WordPress</option>
          </select>
          <span className="text-xs text-zinc-500">
            A WordPress member leaves Current Work, the project pickers, automatic assignment and the designer / developer names on Deadlines. Past reports
            stay.
          </span>
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-700 dark:text-zinc-300">
          Left on
          <input
            type="date"
            className="w-44 rounded-md border border-border-subtle bg-transparent px-2 py-1.5 text-sm"
            value={leftOn}
            onChange={(e) => setLeftOn(e.target.value)}
          />
          <span className="text-xs text-zinc-500">
            Their last day (the day of their last report): they stay on the team through it and drop out from the next day. Leave empty if they are still here.
          </span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={inactive} onChange={(e) => setInactive(e.target.checked)} className="mt-1" />
          <span className="text-zinc-700 dark:text-zinc-300">
            Inactive (no longer on the team)
            <span className="block text-xs text-zinc-500">
              Kept instead of deleted so their projects and rounds stay on record. Hidden from this list, the project pickers, Current Work and automatic
              project assignment.
            </span>
          </span>
        </label>
        {error && (
          <div className="rounded-md border border-red-300 bg-status-fail-bg px-3 py-2 text-xs text-status-fail-text dark:border-red-900/50">{error}</div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {member ? "Save" : "Add member"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function TeamView() {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Member | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function load() {
    fetch("/api/team")
      .then((res) => res.json())
      .then((data) => setMembers(data.members ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  function openModal(member: Member | null) {
    setEditing(member);
    setModalOpen(true);
  }

  async function handleDelete(member: Member) {
    const note = member.projectCount > 0 ? ` They'll also be removed from ${member.projectCount} project${member.projectCount === 1 ? "" : "s"}.` : "";
    if (!window.confirm(`Delete ${member.name}?${note}`)) return;
    setError(null);
    const res = await fetch(`/api/team/${member._id}`, { method: "DELETE" });
    if (!res.ok) {
      setError((await res.json().catch(() => ({}))).error ?? "Failed to delete the team member.");
      return;
    }
    load();
  }

  const columns: TableColumn<Member>[] = [
    {
      key: "name",
      header: "Name",
      sortValue: (m) => m.name.toLowerCase(),
      render: (m) => (
        <span className="font-medium text-zinc-900 dark:text-zinc-100">
          {m.name}
          {m.inactive && <span className="ml-2 text-xs font-normal text-zinc-500">inactive</span>}
          {m.department === "WordPress" && <span className="ml-2 text-xs font-normal text-zinc-500">WordPress</span>}
          {m.leftOn && <span className="ml-2 text-xs font-normal text-zinc-500">left {m.leftOn.slice(0, 10)}</span>}
        </span>
      ),
    },
    { key: "designation", header: "Designation", sortValue: (m) => m.designation.toLowerCase(), render: (m) => m.designation },
    { key: "email", header: "Email", render: (m) => m.email ?? <span className="text-zinc-400">—</span> },
    { key: "projects", header: "Projects", sortValue: (m) => m.projectCount, render: (m) => m.projectCount },
    { key: "rejections", header: "Rejections", sortValue: (m) => m.rejectionCount, render: (m) => m.rejectionCount },
    {
      key: "actions",
      header: "",
      render: (m) => (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={() => openModal(m)}>
            Edit
          </Button>
          <Button size="sm" variant="destructive" onClick={() => handleDelete(m)}>
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const [outcomeView, setOutcomeView] = useState<{ title: string; entries: OutcomeEntry[] } | null>(null);
  const [roleTab, setRoleTab] = useState<(typeof ROLE_TABS)[number]["label"]>(ROLE_TABS[0].label);
  const activeTab = ROLE_TABS.find((t) => t.label === roleTab) ?? ROLE_TABS[0];
  const successRows = members.filter((m) => activeTab.match(m) && m.approvedCount + m.decidedRejectedCount > 0);
  const rate = (m: Member) => successRate({ approved: m.approvedCount, rejected: m.decidedRejectedCount, rejectedWeight: m.decidedRejectedWeight });
  const successColumns: TableColumn<Member>[] = [
    {
      key: "name",
      header: "Name",
      sortValue: (m) => m.name.toLowerCase(),
      render: (m) => <span className="font-medium text-zinc-900 dark:text-zinc-100">{m.name}</span>,
    },
    { key: "designation", header: "Designation", sortValue: (m) => m.designation.toLowerCase(), render: (m) => m.designation },
    {
      key: "approved",
      header: "Approved",
      sortValue: (m) => m.approvedCount,
      render: (m) => (
        <OutcomeButton
          count={m.approvedCount}
          label={`Approved projects of ${m.name}`}
          onClick={() => setOutcomeView({ title: `${m.name} — approved`, entries: m.approvedIn })}
        />
      ),
    },
    {
      key: "rejected",
      header: "Rejected",
      sortValue: (m) => m.decidedRejectedCount,
      render: (m) => (
        <span className="inline-flex items-baseline gap-1.5">
          <OutcomeButton
            count={m.decidedRejectedCount}
            label={`Rejected projects of ${m.name}`}
            onClick={() => setOutcomeView({ title: `${m.name} — rejected`, entries: m.rejectedIn })}
          />
          {m.decidedRejectedWeight !== undefined && m.decidedRejectedWeight !== m.decidedRejectedCount && (
            <span className="text-xs text-zinc-500" title="Internal rejections count half for a Team Lead, so this many rejections count in the success rate">
              counts as {m.decidedRejectedWeight}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "rate",
      header: "Success rate",
      sortValue: (m) => rate(m) ?? -1,
      render: (m) => (rate(m) === null ? <span className="text-zinc-400">—</span> : `${rate(m)}%`),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">Team</h2>
          <p className="mt-1 text-sm text-zinc-500">People and their designations. Assign them to theme projects from the Projects page.</p>
        </div>
        <Button onClick={() => openModal(null)}>
          <Plus className="h-4 w-4" aria-hidden />
          Add team member
        </Button>
      </div>

      {!loading && members.length > 0 && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-semibold text-zinc-950 dark:text-zinc-50">Success rate</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Approved (Live) rounds out of all decided rounds (Live or Rejected) each member worked on. Rounds still in progress aren&apos;t counted. A
              rejection by Shopify counts in full for everyone; an internal rejection counts half for a Team Lead and in full for the rest.
            </p>
          </div>
          <Tabs
            label="Success rate by role"
            items={ROLE_TABS.map((tab) => ({ id: tab.label, label: tab.label, count: members.filter(tab.match).length }))}
            activeId={roleTab}
            onSelect={(id) => setRoleTab(id as typeof roleTab)}
          />
          <ResponsiveTable columns={successColumns} rows={successRows} rowKey={(m) => m._id} emptyMessage="No decided rounds yet." />
        </section>
      )}

      {error && (
        <div className="rounded-md border border-red-300 bg-status-fail-bg px-3 py-2 text-sm text-status-fail-text dark:border-red-900/50">{error}</div>
      )}

      {loading ? (
        <p className="text-sm text-zinc-500">Loading…</p>
      ) : members.length === 0 ? (
        <EmptyState icon={Users} title="No team members yet" description="Add the people who work on your themes, with their designation." />
      ) : (
        <div className="flex flex-col gap-2">
          <ResponsiveTable columns={columns} rows={members.filter((m) => showInactive || !m.inactive)} rowKey={(m) => m._id} />
          {members.some((m) => m.inactive) && (
            <button
              type="button"
              onClick={() => setShowInactive((v) => !v)}
              className="w-fit text-xs text-zinc-500 underline hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              {showInactive ? "Hide inactive members" : `Show inactive members (${members.filter((m) => m.inactive).length})`}
            </button>
          )}
        </div>
      )}

      <Modal open={outcomeView !== null} onOpenChange={(o) => !o && setOutcomeView(null)} title={outcomeView?.title ?? ""}>
        <ul className="flex flex-col divide-y divide-border-subtle text-sm">
          {(outcomeView?.entries ?? []).map((e, i) => (
            <li key={`${e.projectId}-${e.round}-${i}`} className="py-2">
              <Link href={`/projects/${e.projectId}`} className="text-primary underline">
                {e.name}
              </Link>
              {e.round !== null && <span className="ml-2 text-xs text-zinc-500">round {e.round}</span>}
              {e.rejectionType && (
                <span className="ml-2 rounded-full bg-zinc-500/10 px-2 py-0.5 text-[11px] text-zinc-600 dark:text-zinc-300">
                  {e.rejectionType === "internal" ? "Internal" : "Rejected by Shopify"}
                  {e.weight !== undefined && e.weight !== 1 ? ` · counted ${e.weight}` : ""}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Modal>

      {/* key remounts the form so its fields re-seed from the member being edited */}
      <MemberModal key={editing?._id ?? "new"} member={editing} open={modalOpen} onOpenChange={setModalOpen} onSaved={load} />
    </div>
  );
}
