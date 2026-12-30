// In-memory stand-ins for the Mongoose models the Google Chat import uses: enough of each for its queries, no database.
// Use: vi.mock("@/models/theme", () => import("@/test/fakeModels")) for each model the code under test loads.
type Doc = Record<string, unknown>;
type Query = { select: () => Query; sort: () => Query; lean: () => Promise<Doc[]> };

const same = (a: unknown, b: unknown) => (a == null || b == null ? a == b : String(a) === String(b));

/** The values at a path; a path through an array gives one per element, as in Mongo. */
const valuesAt = (doc: Doc, path: string) =>
  path.split(".").reduce<unknown[]>((found, key) => found.flat().map((v) => (v as Doc | null | undefined)?.[key]), [doc]);

function holds(found: unknown[], condition: unknown): boolean {
  if (condition === null || typeof condition !== "object" || condition instanceof Date) return found.some((v) => same(v, condition));
  return Object.entries(condition).every(([op, x]) => {
    if (op === "$in") return (x as unknown[]).some((y) => found.some((v) => same(v, y)));
    if (op === "$ne") return !found.some((v) => same(v, x));
    if (op === "$gte") return found.some((v) => (v as Date) >= (x as Date));
    throw new Error(`fakeModels: ${op} is not supported`);
  });
}

const matches = (doc: Doc, filter: Doc): boolean =>
  Object.entries(filter).every(([key, c]) => (key === "$or" ? (c as Doc[]).some((f) => matches(doc, f)) : holds(valuesAt(doc, key), c)));

let lastId = 0;

class FakeModel {
  rows: Doc[] = [];
  /** How many rows were changed by an update. */
  updates = 0;
  constructor(private defaults: Doc = {}) {}

  find(filter: Doc = {}): Query {
    const query: Query = {
      select: () => query,
      sort: () => query,
      lean: async () => structuredClone(this.rows.filter((row) => matches(row, filter))),
    };
    return query;
  }
  async create(doc: Doc): Promise<Doc> {
    const row = { _id: (++lastId).toString(16).padStart(24, "0"), ...structuredClone(this.defaults), ...doc };
    this.rows.push(row);
    return row;
  }
  async insertMany(docs: Doc[]) {
    for (const doc of docs) await this.create(doc);
  }
  async updateOne(filter: Doc, update: { $set?: Doc; $push?: Doc }) {
    const row = this.rows.find((r) => matches(r, filter));
    if (!row) return;
    this.updates++;
    Object.assign(row, update.$set);
    for (const [key, value] of Object.entries(update.$push ?? {})) (row[key] as unknown[]).push(value);
  }
  async bulkWrite(operations: { updateOne: { filter: Doc; update: { $set?: Doc; $push?: Doc } } }[]) {
    for (const { updateOne } of operations) await this.updateOne(updateOne.filter, updateOne.update);
  }
}

export const Theme = new FakeModel({ themeStorePresets: [], demoStorePresets: [] });
export const Project = new FakeModel({ members: [] });
export const TeamMember = new FakeModel({ aliases: [], updatesAndPresetsOnly: false, inactive: false, department: "Shopify", leftOn: null });
export const ChatReport = new FakeModel({ locked: false });
export const TimeEntry = new FakeModel();
export const DemoStoreThemeRecord = new FakeModel();

export function resetModels() {
  for (const model of [Theme, Project, TeamMember, ChatReport, TimeEntry, DemoStoreThemeRecord]) Object.assign(model, { rows: [], updates: 0 });
}
