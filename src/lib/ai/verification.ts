import {
  evidenceVerificationSchema,
  type EvidenceVerification,
} from "@/lib/validations/verification";

export type VerifyEvidenceInput = {
  completedItems: number;
  requiredItems: number;
  hasAfterImage: boolean;
  notes: string;
  checklistDescriptions?: Array<{ description: string; is_completed: boolean }>;
  beforeImage?: { base64: string; mimeType: string } | null;
  afterImage?: { base64: string; mimeType: string } | null;
};

function deterministicFallback(input: VerifyEvidenceInput, reason?: string): EvidenceVerification {
  const completeChecklist = input.completedItems >= input.requiredItems;
  const hasAfter = input.hasAfterImage || Boolean(input.afterImage);
  const complete = completeChecklist && hasAfter;

  const missing: string[] = [];
  if (!hasAfter) missing.push("After-maintenance completion photo");
  if (!completeChecklist) {
    missing.push(
      `Remaining checklist items (${input.requiredItems - input.completedItems} incomplete)`,
    );
  }
  if (!input.notes.trim()) missing.push("Technician completion notes");

  return evidenceVerificationSchema.parse({
    summary: complete
      ? "Checklist items and completion photo are present; awaiting supervisor verification."
      : "Submitted evidence is incomplete for full supervisor verification.",
    evidence_completeness: complete
      ? "complete"
      : input.completedItems > 0 || hasAfter
        ? "partial"
        : "insufficient",
    before_image_relevant: Boolean(input.beforeImage),
    after_image_relevant: hasAfter,
    visible_change: hasAfter && input.beforeImage ? "unclear" : "not_observed",
    missing_evidence: missing,
    uncertainties: [
      reason ?? "Deterministic verification summary used.",
      "Photographs alone cannot confirm equipment safety or technical repair success.",
    ],
    requires_human_review: true,
    recommendation: complete ? "Approve for review" : "Request additional evidence",
    analysis_mode: "deterministic_fallback",
  });
}

export async function verifyEvidence(
  inputOrCompleted: VerifyEvidenceInput | number,
  requiredItemsArg?: number,
  hasAfterImageArg?: boolean,
  notesArg?: string,
): Promise<EvidenceVerification> {
  const input: VerifyEvidenceInput =
    typeof inputOrCompleted === "number"
      ? {
          completedItems: inputOrCompleted,
          requiredItems: requiredItemsArg ?? 1,
          hasAfterImage: Boolean(hasAfterImageArg),
          notes: notesArg ?? "",
        }
      : inputOrCompleted;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return deterministicFallback(input);
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const checklistText = input.checklistDescriptions?.length
    ? input.checklistDescriptions
        .map((c) => `- [${c.is_completed ? "x" : " "}] ${c.description}`)
        .join("\n")
    : `${input.completedItems}/${input.requiredItems} items completed`;

  const parts: Array<Record<string, unknown>> = [
    {
      text: `You are an evidence-verification assistant for facility maintenance supervisors.
Evaluate the submitted maintenance completion evidence and return ONLY valid JSON matching this schema:
{
  "summary": "concise 1-2 sentence assessment",
  "evidence_completeness": "complete | partial | insufficient",
  "before_image_relevant": true,
  "after_image_relevant": true,
  "visible_change": "observed | unclear | not_observed",
  "missing_evidence": ["string"],
  "uncertainties": ["string"],
  "requires_human_review": true,
  "recommendation": "Approve for review | Request additional evidence | Inspect manually"
}
Critical safety rules:
- A photograph CANNOT prove equipment is safe, functional, or technically repaired.
- Never approve a work order autonomously; always set requires_human_review to true.
- Be honest about missing photos, incomplete checklists, or unclear visual differences.

Checklist (${input.completedItems}/${input.requiredItems} completed):
${checklistText}

Before-maintenance image provided: ${Boolean(input.beforeImage)}
After-maintenance image provided: ${input.hasAfterImage || Boolean(input.afterImage)}
Technician notes: ${input.notes || "None"}`,
    },
  ];

  if (input.beforeImage) {
    parts.push({ text: "BEFORE-MAINTENANCE IMAGE:" });
    parts.push({
      inline_data: {
        mime_type: input.beforeImage.mimeType,
        data: input.beforeImage.base64,
      },
    });
  }

  if (input.afterImage) {
    parts.push({ text: "AFTER-MAINTENANCE IMAGE:" });
    parts.push({
      inline_data: {
        mime_type: input.afterImage.mimeType,
        data: input.afterImage.base64,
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
      return deterministicFallback(
        input,
        `AI provider returned HTTP ${response.status}; deterministic fallback applied.`,
      );
    }

    const payload = await response.json();
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof text !== "string") {
      return deterministicFallback(input, "AI provider returned empty text; fallback applied.");
    }

    const parsed = evidenceVerificationSchema.parse(JSON.parse(text));
    return {
      ...parsed,
      requires_human_review: true,
      analysis_mode: "ai",
    };
  } catch (error) {
    console.warn("Gemini verification failed, falling back deterministically", error);
    return deterministicFallback(
      input,
      "AI service was unreachable or timed out; deterministic fallback applied.",
    );
  }
}
