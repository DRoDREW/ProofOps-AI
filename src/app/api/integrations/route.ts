import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { getDemoRuntimeStore } from "@/lib/demo-data";
import { loadIntegrationConfigs } from "@/lib/database/ops-store";
import { updateIntegrationConfigSchema } from "@/lib/validations/ops";

export async function GET() {
  const session = await getAppSession();
  const data = await loadIntegrationConfigs(session.organizationId);
  return NextResponse.json(data);
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getAppSession();
    if (!canApproveWorkOrder(session.role)) {
      return NextResponse.json(
        { error: "Supervisor or manager role required to modify integrations" },
        { status: 403 },
      );
    }

    const parsed = updateIntegrationConfigSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid integration payload", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const demo = getDemoRuntimeStore();
    const maskedHint = parsed.data.webhook_secret
      ? `${parsed.data.webhook_secret.slice(0, 4)}***${parsed.data.webhook_secret.slice(-2)}`
      : undefined;

    if (admin) {
      try {
        const updateFields: Record<string, unknown> = {
          status: parsed.data.status,
          updated_at: new Date().toISOString(),
        };
        if (parsed.data.endpoint_url !== undefined) {
          updateFields.endpoint_url = parsed.data.endpoint_url;
        }
        if (maskedHint) {
          updateFields.webhook_secret_hint = maskedHint;
        }
        if (parsed.data.config) {
          updateFields.config = parsed.data.config;
        }

        const { data, error } = await admin
          .from("integration_configs")
          .update(updateFields)
          .eq("organization_id", session.organizationId)
          .eq("provider", parsed.data.provider)
          .select("*")
          .maybeSingle();

        if (!error && data) {
          return NextResponse.json({ config: data, live: true });
        }
      } catch {
        // Fallback to demo runtime store
      }
    }

    const target = demo.integrations.find((i) => i.provider === parsed.data.provider);
    if (target) {
      target.status = parsed.data.status;
      if (parsed.data.endpoint_url !== undefined) target.endpoint_url = parsed.data.endpoint_url;
      if (maskedHint) target.webhook_secret_hint = maskedHint;
      if (parsed.data.config) target.config = parsed.data.config;
      target.updated_at = new Date().toISOString();
    }

    return NextResponse.json({ config: target ?? null, live: false });
  } catch (error) {
    console.error("PATCH /api/integrations failed", error);
    return NextResponse.json({ error: "Unable to update integration config" }, { status: 500 });
  }
}
