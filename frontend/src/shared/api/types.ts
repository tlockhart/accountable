import type { ContactStatus, Stage } from "../lib/stages";

export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  page_size: number;
};

export type Organization = {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  contacts_count: number;
  open_deals_count: number;
  open_value_cents: number;
};

export type OrganizationDetail = Organization & {
  contacts: Pick<Contact, "id" | "name" | "email" | "job_title" | "status">[];
  deals: Deal[];
};

export type Contact = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number;
  organization_name: string;
  status: ContactStatus;
};

export type ContactDetail = Contact & { deals: Deal[]; deals_count: number };

export type Deal = {
  id: number;
  name: string;
  organization_id: number | null;
  organization_name: string | null;
  contact_id: number | null;
  contact_name: string | null;
  stage: Stage;
  value_cents: number;
  probability: number;
  close_date: string | null;
  won_at: string | null;
  position: number;
  late: boolean;
  expected_revenue_cents: number;
};

export type ActivityKind = "note" | "call" | "email" | "stage_change";

export type Activity = {
  id: number;
  kind: ActivityKind;
  deal_id: number | null;
  deal_name: string | null;
  contact_id: number | null;
  contact_name: string | null;
  description: string;
  occurred_at: string;
  follow_up_on: string | null;
  follow_up_done: boolean;
  follow_up_overdue: boolean;
  from_stage: Stage | null;
  to_stage: Stage | null;
};

export type Option = { id: number; name: string };

export type BoardColumnTotals = {
  stage: Stage;
  count: number;
  total_value: number;
  expected_revenue: number;
};

export type BoardTotals = {
  columns: BoardColumnTotals[];
  open_count: number;
  open_total_value: number;
  open_expected_revenue: number;
};

export type Board = {
  columns: (BoardColumnTotals & {
    cards: Deal[];
    page: number;
    page_size: number;
  })[];
} & Omit<BoardTotals, "columns">;

export type DashboardPeriod =
  "this_month" | "this_quarter" | "this_year" | "last_12_months" | "last_year";

export type Dashboard = {
  period: DashboardPeriod;
  range: { start: string; end: string };
  revenue_won_by_month: {
    month: string;
    revenue_cents: number;
    deals_won: number;
  }[];
  deals_won: number;
  revenue_won_cents: number;
  open_pipeline_value_cents: number;
  expected_revenue_cents: number;
  open_pipeline_by_stage: {
    stage: Stage;
    count: number;
    value_cents: number;
  }[];
  value_reaching_stage: { stage: Stage; count: number; value_cents: number }[];
  follow_ups: { overdue: Activity[]; coming_up: Activity[] };
  recent_activity: Activity[];
};

export type DeleteImpact = {
  organization: {
    name: string;
    blocked: boolean;
    contacts: Option[];
    contacts_count: number;
    deals_count: number;
  };
  contact: {
    name: string;
    deals_count: number;
    activities_cleared_count: number;
    activities_deleted_count: number;
  };
  deal: { name: string; activities_count: number };
};
