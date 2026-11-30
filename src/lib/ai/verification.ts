import {
  evidenceVerificationSchema,
  type EvidenceVerification,
} from "@/lib/validations/verification";

export async function verifyEvidence(
  completedItems: number,
  requiredItems: number,
  hasAfterImage: boolean,
  notes: string,
): Promise<EvidenceVerification> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Assess completion evidence. Do not declare equipment safe or technically repaired.
Completed checklist items: ${completedItems}/${requiredItems}
After-maintenance image provided: ${hasAfterImage}
Technician notes: ${notes}
Return JSON with evidence_completeness, before_image_relevant, after_image_relevant,
visible_change, missing_evidence, requires_human_review, and recommendation.`,
            }],
          }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(30_000),
      },
    );

    if (response.ok) {
      const payload = await response.json();
      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text === "string") {
        try {
          return evidenceVerificationSchema.parse(JSON.parse(text));
        } catch (error) {
          console.warn("Gemini verification returned an invalid schema", error);
        }
      }
    }
  }

  const completeChecklist = completedItems === requiredItems;
  const complete = completeChecklist && hasAfterImage;
  return evidenceVerificationSchema.parse({
    evidence_completeness: complete ? "complete" : "partial",
    before_image_relevant: true,
    after_image_relevant: hasAfterImage,
    visible_change: hasAfterImage ? "unclear" : "not_observed",
    missing_evidence: [
      ...(!hasAfterImage ? ["After-maintenance photo"] : []),
      ...(!completeChecklist ? ["Required checklist evidence"] : []),
    ],
    requires_human_review: true,
    recommendation: complete
      ? "Approve for review"
      : "Request additional evidence",
  });
}
