import { haversineDistanceMeters, inferSiteCoordinates } from "@/lib/tracking/geo";
import type { Technician } from "../../../types/database";

export type AutoScheduleCandidate = {
  technician_id: string;
  full_name: string;
  shift_status: Technician["shift_status"];
  skills: string[];
  home_zone: string;
  active_work_orders: number;
  max_active_orders: number;
  distance_meters: number | null;
  skill_score: number;
  proximity_score: number;
  workload_score: number;
  total_score: number;
  eligible: boolean;
  reason: string;
};

export type AutoScheduleResult = {
  recommended: AutoScheduleCandidate | null;
  candidates: AutoScheduleCandidate[];
  sla_hours: number;
  scheduled_start: string;
  due_at: string;
};

const SLA_HOURS_BY_PRIORITY: Record<string, number> = {
  critical: 4,
  high: 12,
  medium: 24,
  low: 72,
};

function computeSkillScore(skills: string[], category: string): { score: number; matched: string } {
  const normalizedCat = category.trim().toLowerCase();
  const normalizedSkills = skills.map((s) => s.trim().toLowerCase());

  if (normalizedSkills.includes(normalizedCat)) {
    return { score: 45, matched: `Exact ${category} skill match` };
  }
  if (normalizedSkills.includes("general")) {
    return { score: 20, matched: "General maintenance capability" };
  }
  return { score: 5, matched: "Cross-domain backup only" };
}

function computeProximityScore(distanceMeters: number | null): number {
  if (distanceMeters === null) return 15;
  if (distanceMeters <= 100) return 30;
  if (distanceMeters <= 500) return 24;
  if (distanceMeters <= 2000) return 16;
  if (distanceMeters <= 10000) return 8;
  return 2;
}

export function autoScheduleTechnician(params: {
  technicians: Technician[];
  category: string;
  priority: "low" | "medium" | "high" | "critical";
  targetLat?: number | null;
  targetLng?: number | null;
  location?: string | null;
}): AutoScheduleResult {
  const siteCoords =
    typeof params.targetLat === "number" && typeof params.targetLng === "number"
      ? { lat: params.targetLat, lng: params.targetLng }
      : inferSiteCoordinates(params.location);

  const candidates: AutoScheduleCandidate[] = params.technicians.map((tech) => {
    const hasCapacity = tech.active_work_orders < tech.max_active_orders;
    const eligible = tech.shift_status !== "off_duty" && hasCapacity;

    const { score: skillScore, matched } = computeSkillScore(tech.skills, params.category);

    const distanceMeters =
      typeof tech.current_lat === "number" && typeof tech.current_lng === "number"
        ? haversineDistanceMeters(tech.current_lat, tech.current_lng, siteCoords.lat, siteCoords.lng)
        : null;

    const proximityScore = computeProximityScore(distanceMeters);
    const maxOrders = Math.max(1, tech.max_active_orders);
    const loadRatio = Math.min(1, tech.active_work_orders / maxOrders);
    const workloadScore = Math.round(25 * (1 - loadRatio));
    const availabilityPenalty = tech.shift_status === "busy" ? -8 : 0;

    const totalScore = eligible
      ? Math.max(0, skillScore + proximityScore + workloadScore + availabilityPenalty)
      : 0;

    const reasonParts = [
      matched,
      distanceMeters !== null ? `${Math.round(distanceMeters)}m from site` : "GPS distance unknown",
      `load ${tech.active_work_orders}/${tech.max_active_orders}`,
      tech.shift_status === "busy" ? "currently busy" : tech.shift_status,
    ];

    return {
      technician_id: tech.id,
      full_name: tech.full_name,
      shift_status: tech.shift_status,
      skills: tech.skills,
      home_zone: tech.home_zone,
      active_work_orders: tech.active_work_orders,
      max_active_orders: tech.max_active_orders,
      distance_meters: distanceMeters,
      skill_score: skillScore,
      proximity_score: proximityScore,
      workload_score: workloadScore,
      total_score: totalScore,
      eligible,
      reason: eligible ? reasonParts.join(" • ") : `Ineligible (${tech.shift_status}, load ${tech.active_work_orders}/${tech.max_active_orders})`,
    };
  });

  candidates.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (b.total_score !== a.total_score) return b.total_score - a.total_score;
    return (a.distance_meters ?? Infinity) - (b.distance_meters ?? Infinity);
  });

  const recommended = candidates.find((c) => c.eligible) ?? candidates[0] ?? null;
  const slaHours = SLA_HOURS_BY_PRIORITY[params.priority] ?? 24;
  const scheduledStart = new Date();
  const dueAt = new Date(scheduledStart.getTime() + slaHours * 60 * 60 * 1000);

  return {
    recommended,
    candidates,
    sla_hours: slaHours,
    scheduled_start: scheduledStart.toISOString(),
    due_at: dueAt.toISOString(),
  };
}
