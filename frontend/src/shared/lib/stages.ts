export const STAGES = [
  "new",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
] as const;
export type Stage = (typeof STAGES)[number];
export const OPEN_STAGES: Stage[] = [
  "new",
  "qualified",
  "proposal",
  "negotiation",
];

export const STAGE_LABEL: Record<Stage, string> = {
  new: "New",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

export const STAGE_COLOR: Record<Stage, string> = {
  new: "var(--cerulean)",
  qualified: "var(--marigold)",
  proposal: "var(--coral)",
  negotiation: "var(--sea-green)",
  won: "var(--sea-green-dark)",
  lost: "var(--lost)",
};

/** Same colors as hex, for chart libraries that can't read CSS variables. */
export const STAGE_HEX: Record<Stage, string> = {
  new: "#118AB2",
  qualified: "#FFC145",
  proposal: "#F78C6B",
  negotiation: "#06D6A0",
  won: "#04785B",
  lost: "#8CA3AB",
};

export const STAGE_PROBABILITY: Record<Stage, number> = {
  new: 5,
  qualified: 20,
  proposal: 40,
  negotiation: 70,
  won: 100,
  lost: 0,
};

export const CONTACT_STATUSES = ["lead", "qualified", "customer"] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];
export const STATUS_LABEL: Record<ContactStatus, string> = {
  lead: "Lead",
  qualified: "Qualified",
  customer: "Customer",
};
