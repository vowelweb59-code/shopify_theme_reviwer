// Audit logging is OFF (owner 2026-12-01: "don't keep the logs, just keep the results"). This used to be the theme side's record of
// destructive actions (collection admin_audit_log); nothing is stored any more. The stub keeps the many `AdminAudit.create(...)` calls in the
// scripts and routes working until they are tidied away; `create` accepts anything and does nothing.
export const AdminAudit = {
  create: async (...args: unknown[]): Promise<void> => void args,
};
