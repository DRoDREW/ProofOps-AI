import { z } from "zod";

export const updateSettingsSchema = z.object({
  organization_name: z.string().trim().min(2).max(120).optional(),
  full_name: z.string().trim().min(2).max(120).optional(),
  recurring_threshold_count: z.number().int().min(2).max(20),
  recurring_window_days: z.number().int().min(7).max(365),
  auto_schedule_enabled: z.boolean(),
  require_gps_checkin: z.boolean(),
  geofence_radius_meters: z.number().int().min(25).max(5000),
  require_before_photo: z.boolean(),
  require_after_photo: z.boolean(),
});

export const updateIntegrationConfigSchema = z.object({
  provider: z.enum(["whatsapp", "iot", "erp", "cmms"]),
  status: z.enum(["connected", "sandbox", "disconnected"]),
  endpoint_url: z.string().trim().max(300).nullable().optional(),
  webhook_secret: z.string().trim().max(120).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

export const whatsappWebhookSchema = z.object({
  from: z.string().trim().min(3).max(40),
  sender_name: z.string().trim().min(1).max(80).default("WhatsApp Reporter"),
  message: z.string().trim().min(5).max(3000),
  location: z.string().trim().max(120).optional(),
  asset_code: z.string().trim().max(32).optional(),
  has_photo: z.boolean().optional(),
  external_ref: z.string().trim().max(100).optional(),
});

export const iotTelemetrySchema = z.object({
  sensor_id: z.string().trim().min(2).max(64),
  asset_code: z.string().trim().min(2).max(32),
  metric: z.string().trim().min(2).max(64),
  value: z.number(),
  unit: z.string().trim().min(1).max(20),
  threshold: z.number(),
  location: z.string().trim().max(120).optional(),
  auto_schedule: z.boolean().optional(),
});

export const erpCmmsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("sync_work_order"),
    provider: z.enum(["erp", "cmms"]),
    work_order_id: z.string().min(1),
    cost_center: z.string().trim().max(40).optional(),
  }),
  z.object({
    action: z.literal("import_assets"),
    provider: z.enum(["erp", "cmms"]),
    assets: z
      .array(
        z.object({
          asset_code: z.string().trim().min(2).max(32),
          name: z.string().trim().min(2).max(120),
          category: z.string().trim().min(2).max(60),
          location: z.string().trim().min(2).max(120),
          external_cmms_id: z.string().trim().max(64).optional(),
          latitude: z.number().min(-90).max(90).optional(),
          longitude: z.number().min(-180).max(180).optional(),
        }),
      )
      .min(1)
      .max(20),
  }),
  z.object({
    action: z.literal("pull_status"),
    provider: z.enum(["erp", "cmms"]),
    external_ref: z.string().trim().min(2).max(80),
    remote_status: z.string().trim().min(2).max(40),
  }),
]);

export const gpsPingSchema = z.object({
  technician_id: z.string().min(1),
  work_order_id: z.string().nullable().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy_meters: z.number().min(0).max(5000).optional(),
  speed_kmh: z.number().min(0).max(250).optional(),
  event_type: z.enum(["ping", "check_in", "check_out"]).default("ping"),
  status_note: z.string().trim().max(240).optional(),
  location_label: z.string().trim().max(120).optional(),
});

export const autoScheduleSchema = z.object({
  work_order_id: z.string().optional(),
  category: z.string().trim().min(1).max(60).default("General"),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  target_lat: z.number().min(-90).max(90).nullable().optional(),
  target_lng: z.number().min(-180).max(180).nullable().optional(),
  location: z.string().trim().max(120).optional(),
  preview: z.boolean().default(false),
  preferred_technician_id: z.string().optional(),
});

export const updateScenarioMeasurementSchema = z.object({
  scenario_code: z.string().trim().min(2).max(20),
  manual_time_seconds: z.number().int().min(1).max(86400).nullable().optional(),
  ai_assisted_time_seconds: z.number().int().min(1).max(86400).nullable().optional(),
  verification_turnaround_seconds: z.number().int().min(1).max(86400).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});
