import { incidentAnalysisSchema, type IncidentAnalysis } from "@/lib/validations/incident";

type IncidentInput = {
  title: string;
  description: string;
  location: string;
  assetCode?: string;
  imageBase64?: string;
  imageMimeType?: string;
};

export async function analyzeIncident(input: IncidentInput): Promise<IncidentAnalysis> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    const parts: Array<Record<string, unknown>> = [
      {
        text: `Analyze this facility incident. Return only JSON matching this shape:
{"category":"string","issue":"string","urgency":"low|medium|high|critical","asset_type":"string","missing_information":["string"],"recommended_checks":["string"],"uncertainties":["string"]}
Description: ${input.description}
Location: ${input.location}
Title: ${input.title}
Asset: ${input.assetCode ?? "unknown"}
Do not claim a repair is safe or successful.`,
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

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`,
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
        signal: AbortSignal.timeout(30_000),
      },
    );

    if (!response.ok) {
      throw new Error("Gemini request failed");
    }

    const payload = await response.json();
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string") {
      throw new Error("Gemini returned no text");
    }

    try {
      return incidentAnalysisSchema.parse(JSON.parse(text));
    } catch (error) {
      console.warn("Gemini incident analysis returned an invalid schema", error);
    }
  }

  const text = `${input.title} ${input.description}`.toLowerCase();
  const hvac = text.includes("ac") || text.includes("air") || text.includes("water");

  return incidentAnalysisSchema.parse({
    category: hvac ? "HVAC" : "General",
    issue: hvac ? "Possible water leakage or condensate issue" : "Preliminary maintenance issue",
    urgency: text.includes("leak") ? "medium" : "low",
    asset_type: hvac ? "Air conditioner" : "Unknown asset",
    missing_information: input.assetCode
      ? ["Leakage source", "Before maintenance photo"]
      : ["Exact asset identification", "Leakage source", "Before maintenance photo"],
    recommended_checks: hvac
      ? ["Inspect drain line", "Check condensate pan", "Confirm drainage path"]
      : ["Inspect affected area", "Identify required qualification"],
    uncertainties: [
      "Demo mode analysis is deterministic and requires qualified human review.",
      "An image alone cannot confirm the cause or safety of equipment.",
    ],
  });
}
