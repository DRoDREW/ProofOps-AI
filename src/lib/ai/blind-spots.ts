import { blindSpotsSchema, type BlindSpots, type IncidentAnalysis } from "@/lib/validations/incident";

type BlindSpotInput = {
  title: string;
  description: string;
  location: string;
  assetId: string | null;
  assetLabel?: string | null;
  hasPhoto: boolean;
  analysis: IncidentAnalysis;
};

function unique(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const item = raw.trim();
    if (!item) continue;
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

export function detectBlindSpots(input: BlindSpotInput): BlindSpots {
  const missingInformation: string[] = [];
  const missingEvidence: string[] = [];
  const requiredInspection: string[] = [];
  const humanClarification: string[] = [];

  if (!input.assetId) {
    missingInformation.push("Exact asset identifier (Asset ID is unconfirmed)");
    humanClarification.push("Confirm which asset unit is affected before dispatching");
  }

  if (input.location.trim().length < 3) {
    missingInformation.push("Specific room or floor location");
  }

  if (input.description.trim().length < 25) {
    humanClarification.push("Clarify symptom onset, frequency, and observable impact");
  }

  if (!input.hasPhoto) {
    missingEvidence.push("Before-maintenance photo of the affected unit and area");
  }

  const category = input.analysis.category.toLowerCase();
  if (category.includes("hvac")) {
    requiredInspection.push("Inspect condensate pan and drain line blockage");
    requiredInspection.push("Verify water impact area and electrical clearance");
  } else if (category.includes("plumbing")) {
    requiredInspection.push("Inspect shut-off valve, joint seals, and pressure line");
  } else if (category.includes("lift")) {
    requiredInspection.push("Record controller fault code and verify safety interlocks");
  } else {
    requiredInspection.push("Verify physical site condition and isolation requirements");
  }

  for (const aiMissing of input.analysis.missing_information) {
    if (aiMissing.toLowerCase().includes("photo") || aiMissing.toLowerCase().includes("image")) {
      missingEvidence.push(aiMissing);
    } else {
      missingInformation.push(aiMissing);
    }
  }

  const dedupInfo = unique(missingInformation);
  const dedupEvidence = unique(missingEvidence);
  const dedupInspection = unique(requiredInspection);
  const dedupClarification = unique(humanClarification);

  const combinedMissing = unique([
    ...dedupInfo,
    ...dedupEvidence,
    ...dedupClarification,
  ]);

  let score = 100;
  if (!input.assetId) score -= 25;
  if (!input.hasPhoto) score -= 25;
  if (input.description.trim().length < 25) score -= 15;
  if (dedupInfo.length > 1) score -= 10;
  score = Math.max(15, score);

  const known: Record<string, string> = {
    title: input.title,
    location: input.location,
    description: input.description,
    asset: input.assetLabel ?? "Unknown / unconfirmed asset",
    photo: input.hasPhoto ? "Before-maintenance photo attached" : "No photo uploaded yet",
  };

  const nextSteps: string[] = [];
  if (!input.assetId) nextSteps.push("confirm the exact asset ID");
  if (!input.hasPhoto) nextSteps.push("upload a photo of the affected area");
  if (nextSteps.length === 0) {
    nextSteps.push("assign a technician with the required inspection checklist");
  }

  return blindSpotsSchema.parse({
    known,
    missing: combinedMissing,
    missing_information: dedupInfo,
    missing_evidence: dedupEvidence,
    required_inspection: dedupInspection,
    human_clarification_required: dedupClarification,
    why_it_matters:
      "Incomplete asset identification, missing photos, or uninspected causes prevent reliable work-order execution and verification.",
    next_action: `Recommended next step: ${nextSteps.join(" and ")}.`,
    completeness_score: score,
  });
}
