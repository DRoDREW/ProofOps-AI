import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { getDemoRuntimeStore } from "@/lib/demo-data";
import { loadIntegrationConfigs, loadOrganizationSettings } from "@/lib/database/ops-store";
import { updateSettingsSchema } from "@/lib/validations/ops";

export async function GET() {
  const session = await getAppSession();
  const [{ settings, live }, integrations] = await Promise.all([
    loadOrganizationSettings(session.organizationId),
    loadIntegrationConfigs(session.organizationId),
  ]);

  return NextResponse.json({
    session,
    settings,
    integrations: integrations.configs,
    live,
  });
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAppSession();
    const parsed = updateSettingsSchema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid settings payload", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const canEditOrgPolicy = canApproveWorkOrder(session.role);
    const admin = createAdminClient();
    const demo = getDemoRuntimeStore();

    if (!canEditOrgPolicy && parsed.data.full_name && admin && session.userId) {
      await admin
        .from("profiles")
        .update({ full_name: parsed.data.full_name })
        .eq("id", session.userId);
      return NextResponse.json({
        updated_profile_only: true,
        message: "Personal profile name updated. Organization policy changes require supervisor or manager role.",
      });
    }

    if (!canEditOrgPolicy) {
      return NextResponse.json(
        { error: "Supervisor or manager role required to update organization settings" },
        { status: 403 },
      );
    }

    const nextSettings = {
      organization_id: session.organizationId,
      organization_name: parsed.data.organization_name ?? demo.settings.organization_name,
      recurring_threshold_count: parsed.data.recurring_threshold_count,
      recurring_window_days: parsed.data.recurring_window_days,
      auto_schedule_enabled: parsed.data.auto_schedule_enabled,
      require_gps_checkin: parsed.data.require_gps_checkin,
      geofence_radius_meters: parsed.data.geofence_radius_meters,
      require_before_photo: parsed.data.require_before_photo,
      require_after_photo: parsed.data.require_after_photo,
      updated_at: new Date().toISOString(),
    };

    if (admin) {
      try {
        if (parsed.data.full_name && session.userId) {
          await admin
            .from("profiles")
            .update({ full_name: parsed.data.full_name })
            .eq("id", session.userId);
        }

        if (parsed.data.organization_name) {
          await admin
            .from("organizations")
            .update({ name: parsed.data.organization_name })
            .eq("id", session.organizationId);
        }

        const { data, error } = await admin
          .from("organization_settings")
          .upsert(nextSettings, { onConflict: "organization_id" })
          .select("*")
          .single();

        if (!error && data) {
          await admin.from("activity_logs").insert({
            organization_id: session.organizationId,
            actor_id: session.userId,
            entity_type: "organization_settings",
            entity_id: session.organizationId,
            action: "updated",
            metadata: {
              actor_name: session.fullName,
              actor_role: session.role,
              recurring_threshold_count: parsed.data.recurring_threshold_count,
              auto_schedule_enabled: parsed.data.auto_schedule_enabled,
              geofence_radius_meters: parsed.data.geofence_radius_meters,
            },
          });

          return NextResponse.json({ settings: data, live: true });
        }
      } catch {
        // Fallback to demo store if Phase 2 table is not migrated yet
      }
    }

    demo.settings = nextSettings;
    return NextResponse.json({ settings: demo.settings, live: false });
  } catch (error) {
    console.error("PATCH /api/settings failed", error);
    return NextResponse.json({ error: "Unable to save settings" }, { status: 500 });
  }
}
