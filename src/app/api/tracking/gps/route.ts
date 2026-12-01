import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAppSession } from "@/lib/auth/session";
import { DEFAULT_DEMO_ASSETS, getDemoRuntimeStore } from "@/lib/demo-data";
import { loadOrganizationSettings, loadTechniciansAndGps } from "@/lib/database/ops-store";
import { inferSiteCoordinates, isWithinGeofence } from "@/lib/tracking/geo";
import { gpsPingSchema } from "@/lib/validations/ops";

export async function GET() {
  const session = await getAppSession();
  const [{ technicians, gpsLogs, live }, { settings }] = await Promise.all([
    loadTechniciansAndGps(session.organizationId),
    loadOrganizationSettings(session.organizationId),
  ]);

  return NextResponse.json({
    technicians,
    gps_logs: gpsLogs,
    geofence_radius_meters: settings.geofence_radius_meters,
    live,
  });
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAppSession();
    const parsed = gpsPingSchema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid GPS payload", issues: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const admin = createAdminClient();
    const demo = getDemoRuntimeStore();
    const { settings } = await loadOrganizationSettings(session.organizationId);

    // Resolve site coordinates from linked work order asset if provided
    let siteCoords = inferSiteCoordinates(parsed.data.location_label);
    if (admin && parsed.data.work_order_id && !parsed.data.work_order_id.startsWith("demo-")) {
      try {
        const { data: wo } = await admin
          .from("work_orders")
          .select("id, incidents(assets(latitude, longitude, location))")
          .eq("id", parsed.data.work_order_id)
          .maybeSingle();

        const inc = Array.isArray(wo?.incidents) ? wo.incidents[0] : wo?.incidents;
        const asset = inc?.assets
          ? Array.isArray(inc.assets)
            ? inc.assets[0]
            : inc.assets
          : null;

        if (typeof asset?.latitude === "number" && typeof asset?.longitude === "number") {
          siteCoords = { lat: asset.latitude, lng: asset.longitude };
        } else if (asset?.location) {
          siteCoords = inferSiteCoordinates(asset.location);
        }
      } catch {
        // Use inferred coordinates
      }
    } else if (parsed.data.work_order_id === "demo-wo-1") {
      const ac = DEFAULT_DEMO_ASSETS[0];
      if (typeof ac.latitude === "number" && typeof ac.longitude === "number") {
        siteCoords = { lat: ac.latitude, lng: ac.longitude };
      }
    }

    const geofence = isWithinGeofence(
      parsed.data.latitude,
      parsed.data.longitude,
      siteCoords.lat,
      siteCoords.lng,
      settings.geofence_radius_meters,
    );

    const nowIso = new Date().toISOString();
    const locationLabel =
      parsed.data.location_label ||
      `${parsed.data.latitude.toFixed(4)}, ${parsed.data.longitude.toFixed(4)} (${Math.round(geofence.distanceMeters)}m from site)`;

    let persisted = false;
    let savedLog = {
      id: crypto.randomUUID(),
      organization_id: session.organizationId,
      technician_id: parsed.data.technician_id,
      work_order_id: parsed.data.work_order_id ?? null,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      accuracy_meters: parsed.data.accuracy_meters ?? 10,
      speed_kmh: parsed.data.speed_kmh ?? 0,
      distance_to_site_meters: geofence.distanceMeters,
      within_geofence: geofence.withinGeofence,
      event_type: parsed.data.event_type,
      status_note: parsed.data.status_note ?? null,
      recorded_at: nowIso,
    };

    if (admin) {
      try {
        const { data: logRow, error: logErr } = await admin
          .from("technician_gps_logs")
          .insert({
            organization_id: session.organizationId,
            technician_id: parsed.data.technician_id,
            work_order_id:
              parsed.data.work_order_id && !parsed.data.work_order_id.startsWith("demo-")
                ? parsed.data.work_order_id
                : null,
            latitude: parsed.data.latitude,
            longitude: parsed.data.longitude,
            accuracy_meters: parsed.data.accuracy_meters ?? 10,
            speed_kmh: parsed.data.speed_kmh ?? 0,
            distance_to_site_meters: geofence.distanceMeters,
            within_geofence: geofence.withinGeofence,
            event_type: parsed.data.event_type,
            status_note: parsed.data.status_note ?? null,
          })
          .select("*")
          .single();

        if (!logErr && logRow) {
          savedLog = logRow;
          await admin
            .from("technicians")
            .update({
              current_lat: parsed.data.latitude,
              current_lng: parsed.data.longitude,
              accuracy_meters: parsed.data.accuracy_meters ?? 10,
              location_label: locationLabel,
              last_ping_at: nowIso,
            })
            .eq("id", parsed.data.technician_id);

          if (
            parsed.data.event_type === "check_in" &&
            parsed.data.work_order_id &&
            !parsed.data.work_order_id.startsWith("demo-")
          ) {
            await admin
              .from("work_orders")
              .update({
                gps_checkin_lat: parsed.data.latitude,
                gps_checkin_lng: parsed.data.longitude,
                gps_checkin_at: nowIso,
                gps_distance_meters: geofence.distanceMeters,
              })
              .eq("id", parsed.data.work_order_id);

            await admin.from("activity_logs").insert({
              organization_id: session.organizationId,
              actor_id: session.userId,
              entity_type: "work_order",
              entity_id: parsed.data.work_order_id,
              action: "gps_checkin_recorded",
              metadata: {
                technician_id: parsed.data.technician_id,
                distance_meters: geofence.distanceMeters,
                within_geofence: geofence.withinGeofence,
              },
            });
          }

          persisted = true;
        }
      } catch {
        // Fallback cleanly to demo store
      }
    }

    if (!persisted) {
      const tech = demo.technicians.find((t) => t.id === parsed.data.technician_id);
      if (tech) {
        tech.current_lat = parsed.data.latitude;
        tech.current_lng = parsed.data.longitude;
        tech.accuracy_meters = parsed.data.accuracy_meters ?? 10;
        tech.location_label = locationLabel;
        tech.last_ping_at = nowIso;
      }
      demo.gpsLogs.unshift(savedLog);
      demo.gpsLogs = demo.gpsLogs.slice(0, 40);
    }

    return NextResponse.json(
      {
        log: savedLog,
        distance_to_site_meters: geofence.distanceMeters,
        within_geofence: geofence.withinGeofence,
        geofence_radius_meters: settings.geofence_radius_meters,
        persisted,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/tracking/gps failed", error);
    return NextResponse.json({ error: "Unable to record GPS telemetry" }, { status: 500 });
  }
}
