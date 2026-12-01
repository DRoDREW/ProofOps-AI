import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasSupabaseEnv } from "@/lib/supabase/admin";
import type { UserRole } from "../../../types/database";

export const DEMO_ORG_ID = "11111111-1111-4111-8111-111111111111";
export const DEMO_ROLE_COOKIE = "proofops_demo_role";

export interface AppSession {
  mode: "authenticated" | "demo";
  userId: string | null;
  organizationId: string;
  fullName: string;
  role: UserRole;
  email: string | null;
}

const VALID_ROLES = new Set<UserRole>(["manager", "supervisor", "technician"]);

function normalizeRole(value: string | undefined): UserRole {
  if (value && VALID_ROLES.has(value as UserRole)) {
    return value as UserRole;
  }
  return "supervisor";
}

function demoDisplayName(role: UserRole): string {
  switch (role) {
    case "manager":
      return "Demo Manager";
    case "technician":
      return "Demo Technician";
    default:
      return "Demo Supervisor";
  }
}

export async function getAppSession(): Promise<AppSession> {
  const cookieStore = await cookies();

  if (hasSupabaseEnv()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const db = createAdminClient() ?? supabase;
        const { data: profile } = await db
          .from("profiles")
          .select("organization_id, full_name, role")
          .eq("id", user.id)
          .single();

        if (profile?.organization_id) {
          return {
            mode: "authenticated",
            userId: user.id,
            organizationId: profile.organization_id,
            fullName: profile.full_name,
            role: normalizeRole(profile.role),
            email: user.email ?? null,
          };
        }
      }
    } catch (error) {
      console.warn("Unable to resolve Supabase Auth session, using demo session", error);
    }
  }

  const role = normalizeRole(cookieStore.get(DEMO_ROLE_COOKIE)?.value);

  return {
    mode: "demo",
    userId: null,
    organizationId: DEMO_ORG_ID,
    fullName: demoDisplayName(role),
    role,
    email: null,
  };
}

export function canApproveWorkOrder(role: UserRole): boolean {
  return role === "supervisor" || role === "manager";
}
