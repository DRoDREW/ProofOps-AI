import { incidentAnalysisSchema, type IncidentAnalysis } from "@/lib/validations/incident";

type IncidentInput = {
  title: string;
  description: string;
  location: string;
  assetCode?: string;
  imageBase64?: string;
  imageMimeType?: string;
};

function deterministicFallback(input: IncidentInput, reason?: string): IncidentAnalysis {
  const text = `${input.title} ${input.description}`.toLowerCase();
  const hvac =
    text.includes("ac") ||
    text.includes("air") ||
    text.includes("hvac") ||
    text.includes("condensate") ||
    text.includes("leak");
  const lift = text.includes("lift") || text.includes("elevator");
  const plumbing = text.includes("pump") || text.includes("pipe") || text.includes("water");

  const category = hvac ? "HVAC" : lift ? "Lift" : plumbing ? "Plumbing" : "General";
  const assetType = hvac
    ? "Air conditioner"
    : lift
      ? "Passenger lift"
      : plumbing
        ? "Water pump / plumbing"
        : "Facility equipment";

  const missingInfo = [
    ...(input.assetCode ? [] : ["Exact asset identification"]),
    ...(input.imageBase64 ? [] : ["Before-maintenance photo of affected area"]),
    hvac ? "Leakage source and drain line status" : "Root cause inspection details",
  ];

  const checks = hvac
    ? [
        "Inspect condensate pan for overflow or cracks",
        "Inspect and clear condensate drain line",
        "Test drainage path during operation",
        "Capture after-maintenance completion photo",
      ]
    : [
        "Inspect affected equipment and surrounding area",
        "Verify safety isolation before maintenance",
        "Document completion with after-maintenance photo",
      ];

  return incidentAnalysisSchema.parse({
    summary: `${category} incident reported at ${input.location}: ${input.title}.`,
    category,
    issue: hvac
      ? "Possible water leakage or condensate drainage blockage"
      : "Preliminary facility maintenance issue requiring inspection",
    urgency: text.includes("smoke") || text.includes("spark") || text.includes("flood")
      ? "high"
      : text.includes("leak") || text.includes("overflow")
        ? "medium"
        : "low",
    asset_type: assetType,
    missing_information: missingInfo,
    recommended_checks: checks,
    uncertainties: [
      reason ?? "Deterministic fallback analysis used; qualified human inspection is required.",
      "An image or short report alone cannot confirm technical root cause or equipment safety.",
    ],
    analysis_mode: "deterministic_fallback",
  });
}

export async function analyzeIncident(input: IncidentInput): Promise<IncidentAnalysis> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return deterministicFallback(input);
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const parts: Array<Record<string, unknown>> = [
    {
      text: `You are an evidence-first facility maintenance intake analyst.
Analyze this facility incident and return ONLY valid JSON matching this schema:
{
  "summary": "concise 1-2 sentence summary",
  "category": "HVAC | Plumbing | Electrical | Lift | Civil | General",
  "issue": "short probable issue description",
  "urgency": "low | medium | high | critical",
  "asset_type": "equipment type",
  "missing_information": ["string"],
  "recommended_checks": ["string"],
  "uncertainties": ["string"]
}
Rules:
- Urgency is preliminary and must be reviewed by a human supervisor.
- Do not claim equipment is safe or provide unsafe repair steps.
- Clearly note uncertainties when image/context is incomplete.

Title: ${input.title}
Location: ${input.location}
Asset: ${input.assetCode ?? "Unknown / not specified"}
Description: ${input.description}
Photo attached: ${Boolean(input.imageBase64)}`,
    },
  ];

  if (input.imageBase64 && input.imageMimeType) {
    parts.push({
      inline_data: {
        mime_type: input.imageMimeType,
        data: input.imageBase64,
      },
    });
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(25_000),
      },
    );

    if (!response.ok) {
      console.warn(`Gemini incident analysis returned HTTP ${response.status}`);
      return deterministicFallback(
        input,
        `AI provider returned HTTP ${response.status}; deterministic fallback applied.`,
      );
    }

    const payload = await response.json();
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string") {
      return deterministicFallback(input, "AI provider returned empty output; fallback applied.");
    }

    const parsed = incidentAnalysisSchema.parse(JSON.parse(text));
    return {
      ...parsed,
      summary: parsed.summary ?? `${parsed.category}: ${parsed.issue}`,
      analysis_mode: "ai",
    };
  } catch (error) {
    console.warn("Gemini incident analysis failed, falling back deterministically", error);
    return deterministicFallback(
      input,
      "AI service was unreachable or timed out; deterministic fallback applied.",
    );
  }
}
