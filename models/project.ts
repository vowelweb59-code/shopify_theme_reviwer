import { Schema, model, models, type InferSchemaType } from "mongoose";
import { PORTALS, PROJECT_STATUSES, PROJECT_TYPES, REJECTION_STAGES, REJECTION_TYPES } from "@/lib/projects/constants";

// Work on one theme (a new build, a version update, a fix round). A theme can
// have several projects over time, so themeId is indexed but not unique.
// `role` is what the member does on *this* project and defaults, in the UI,
// to their designation; it's kept per assignment since the same person can
// lead one project and just review another.
const projectMemberSchema = new Schema(
  {
    memberId: { type: Schema.Types.ObjectId, ref: "TeamMember", required: true },
    role: { type: String, default: null, trim: true },
  },
  { _id: false }
);

// One earlier submission of the theme (see lib/projects/rounds.ts). The
// project's own status / members / days are the current round.
const roundSchema = new Schema(
  {
    status: { type: String, enum: PROJECT_STATUSES, default: "rejected" },
    rejectionStage: { type: String, enum: [...REJECTION_STAGES, null], default: null },
    rejectionType: { type: String, enum: [...REJECTION_TYPES, null], default: null },
    // The day this round was rejected, when its status is Rejected (entered by hand; the Theme Cost page uses the first one to split rework).
    rejectedOn: { type: Date, default: null },
    designDays: { type: Number, default: null, min: 0 },
    developmentDays: { type: Number, default: null, min: 0 },
    members: { type: [projectMemberSchema], default: () => [] },
    note: { type: String, default: "", trim: true },
  },
  { _id: false }
);

const projectSchema = new Schema(
  {
    themeId: { type: Schema.Types.ObjectId, ref: "Theme", required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    // Which portal (Theme Store account) it belongs to; null until set.
    portal: { type: String, enum: [...PORTALS, null], default: null },
    // Rows from before project types existed have no `type`; they are all
    // Theme Design & Development (lib/projects/constants.ts), which the API
    // fills in when reading. Immutable after creation so a project's data
    // (status vs. logged hours) never disagrees with its type.
    type: { type: String, enum: PROJECT_TYPES, required: true, default: "theme_development", immutable: true },
    // null for a Theme Update project, which has no status.
    status: { type: String, enum: [...PROJECT_STATUSES, null], default: null },
    // Where the current round was rejected, when its status is Rejected.
    rejectionStage: { type: String, enum: [...REJECTION_STAGES, null], default: null },
    // Who rejected it, when its status is Rejected: our own review (internal) or the Shopify Theme Store review.
    rejectionType: { type: String, enum: [...REJECTION_TYPES, null], default: null },
    // The day this round was rejected, when its status is Rejected (entered by hand; the Theme Cost page uses the first one to split rework).
    rejectedOn: { type: Date, default: null },
    // How long the design and the development phases took, in days. Entered
    // by hand for now (themes built before this existed); null = not known.
    designDays: { type: Number, default: null, min: 0 },
    developmentDays: { type: Number, default: null, min: 0 },
    // Who worked those fixed days, when it was one person (owner's manual sheet): prices them in the cost (lib/projects/fixedDayInputs.ts). null = not known.
    designDaysBy: { type: Schema.Types.ObjectId, ref: "TeamMember", default: null },
    developmentDaysBy: { type: Schema.Types.ObjectId, ref: "TeamMember", default: null },
    // When several people worked the fixed days: each one's share (0 to 1, adding up to 1). Takes the place of ...By when present.
    designDaysSplit: {
      type: [
        new Schema(
          { memberId: { type: Schema.Types.ObjectId, ref: "TeamMember", required: true }, share: { type: Number, required: true, min: 0, max: 1 } },
          { _id: false }
        ),
      ],
      default: () => [],
    },
    developmentDaysSplit: {
      type: [
        new Schema(
          { memberId: { type: Schema.Types.ObjectId, ref: "TeamMember", required: true }, share: { type: Number, required: true, min: 0, max: 1 } },
          { _id: false }
        ),
      ],
      default: () => [],
    },
    members: { type: [projectMemberSchema], default: () => [] },
    // When the project is due (UTC midnight of the picked day); null = not set. Once the project is
    // Live / Completed the Deadlines page shows its last report date instead (lib/projects/deadlines.ts).
    deadline: { type: Date, default: null },
    // Due dates of the two stages, set by hand on the Deadlines page (owner 2026-12-03); null = not set.
    designDeadline: { type: Date, default: null },
    developmentDeadline: { type: Date, default: null },
    // Earlier submissions, oldest first; kept so rejections stay countable per member.
    rounds: { type: [roundSchema], default: () => [] },
  },
  { timestamps: true }
);

projectSchema.index({ themeId: 1, createdAt: -1 });
projectSchema.index({ "members.memberId": 1 });
projectSchema.index({ "rounds.members.memberId": 1 });

export type ProjectDoc = InferSchemaType<typeof projectSchema>;

export const Project = models.Project ?? model("Project", projectSchema);
