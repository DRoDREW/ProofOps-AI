export type UserRole = "manager" | "supervisor" | "technician";
export type IncidentStatus =
  | "reported"
  | "analyzing"
  | "needs_information"
  | "assigned"
  | "in_progress"
  | "pending_verification"
  | "needs_rework"
  | "verified";

export interface Organization {
  id: string;
  name: string;
  created_at: string;
}

export interface Profile {
  id: string;
  organization_id: string | null;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface Asset {
  id: string;
  organization_id: string;
  asset_code: string;
  name: string;
  category: string | null;
  location: string;
  created_at: string;
}

export interface Incident {
  id: string;
  organization_id: string;
  asset_id: string | null;
  reported_by: string | null;
  title: string;
  description: string | null;
  category: string | null;
  urgency: string | null;
  status: IncidentStatus;
  ai_analysis: unknown | null;
  blind_spots: unknown | null;
  created_at: string;
  updated_at: string;
}
