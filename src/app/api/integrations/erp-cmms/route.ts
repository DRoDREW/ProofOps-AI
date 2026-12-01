import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canApproveWorkOrder, getAppSession } from "@/lib/auth/session";
import { loadIntegrationConfigs, recordIntegrationEvent } from "@/lib/database/ops-store";
import { erpCmmsActionSchema } from "@/lib/validations/ops";

export async function GET() {
  const session = await getAppSession();
  const { events, live } = await loadIntegrationConfigs(session.organizationId);
  return NextResponse.json({
    events: events.filter((e) => e.provider === "erp" || e.provider === "cmms"),
    live,
  });
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAppSession();
    if (!canApproveWorkOrder(session.role)) {
      return NextResponse.json(
        { error: "Supervisor or manager role required for ERP/CMMS sync" },
        { status: 403 },
      );
    }

    const parsed = erpCmmsActionSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid ERP/CMMS payload", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const data = parsed.data;

    if (data.action === "sync_work_order") {
      const externalRef = `${data.provider.toUpperCase()}-WO-${data.work_order_id.slice(0, 6).toUpperCase()}`;
      let woTitle = "Demo Work Order";
      let woStatus = "assigned";
      let woPersisted = false;

      if (admin && !data.work_order_id.startsWith("demo-")) {
        const { data: wo } = await admin
          .from("work_orders")
          .select("id, title, status, priority")
          .eq("id", data.work_order_id)
          .eq("organization_id", session.organizationId)
          .maybeSingle();

        if (wo) {
          woTitle = wo.title;
          woStatus = wo.status;
          woPersisted = true;
          try {
            await admin
              .from("work_orders")
              .update({ external_sync_ref: externalRef })
              .eq("id", wo.id);
          } catch {
            // Ignore if Phase 2 column is not yet added
          }
        }
      }

      const event = await recordIntegrationEvent({
        organizationId: session.organizationId,
        provider: data.provider,
        direction: "outbound",
        eventType: "work_order_synced",
        status: "processed",
        externalRef,
        payload: {
          work_order_id: data.work_order_id,
          work_order_title: woTitle,
          status: woStatus,
          cost_center: data.cost_center ?? "FAC-OPS-01",
          schema_format: data.provider === "erp" ? "SAP-PM / Odoo" : "CMMS-REST-v2",
        },
        linkedWorkOrderId: woPersisted ? data.work_order_id : null,
      });

      return NextResponse.json({ external_ref: externalRef, event });
    }

    if (data.action === "import_assets") {
      let importedCount = data.assets.length;

      if (admin) {
        const rows = data.assets.map((asset) => ({
          organization_id: session.organizationId,
          asset_code: asset.asset_code,
          name: asset.name,
          category: asset.category,
          location: asset.location,
        }));

        const { error } = await admin
          .from("assets")
          .upsert(rows, { onConflict: "organization_id,asset_code" });

        if (!error) {
          // Best-effort update of Phase 2 optional coordinates/external IDs
          for (const asset of data.assets) {
            if (asset.external_cmms_id || asset.latitude !== undefined) {
              try {
                await admin
                  .from("assets")
                  .update({
                    external_cmms_id: asset.external_cmms_id ?? null,
                    latitude: asset.latitude ?? null,
                    longitude: asset.longitude ?? null,
                  })
                  .eq("organization_id", session.organizationId)
                  .eq("asset_code", asset.asset_code);
              } catch {
                // Ignore if Phase 2 columns are not yet migrated
              }
            }
          }
        } else {
          importedCount = 0;
        }
      }

      const event = await recordIntegrationEvent({
        organizationId: session.organizationId,
        provider: data.provider,
        direction: "inbound",
        eventType: "assets_imported",
        status: "processed",
        externalRef: `IMPORT-${Date.now()}`,
        payload: {
          imported_count: importedCount,
          asset_codes: data.assets.map((a) => a.asset_code),
        },
      });

      return NextResponse.json({ imported_count: importedCount, event }, { status: 201 });
    }

    // pull_status
    const event = await recordIntegrationEvent({
      organizationId: session.organizationId,
      provider: data.provider,
      direction: "inbound",
      eventType: "remote_status_acknowledged",
      status: "processed",
      externalRef: data.external_ref,
      payload: {
        external_ref: data.external_ref,
        remote_status: data.remote_status,
      },
    });

    return NextResponse.json({ event });
  } catch (error) {
    console.error("POST /api/integrations/erp-cmms failed", error);
    return NextResponse.json({ error: "Unable to process ERP/CMMS action" }, { status: 500 });
  }
}
