import { z } from "zod";

export const evidenceVerificationSchema = z.object({
  evidence_completeness: z.enum(["complete", "partial", "insufficient"]),
  before_image_relevant: z.boolean(),
  after_image_relevant: z.boolean(),
  visible_change: z.enum(["observed", "unclear", "not_observed"]),
  missing_evidence: z.array(z.string()),
  requires_human_review: z.boolean(),
  recommendation: z.enum([
    "Approve for review",
    "Request additional evidence",
    "Inspect manually",
  ]),
});

export type EvidenceVerification = z.infer<typeof evidenceVerificationSchema>;
