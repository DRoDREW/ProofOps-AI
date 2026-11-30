import { z } from "zod";

export const incidentAnalysisSchema = z.object({
  category: z.string().min(1),
  issue: z.string().min(1),
  urgency: z.enum(["low", "medium", "high", "critical"]),
  asset_type: z.string().min(1),
  missing_information: z.array(z.string()),
  recommended_checks: z.array(z.string()),
  uncertainties: z.array(z.string()),
});

export type IncidentAnalysis = z.infer<typeof incidentAnalysisSchema>;

export const createIncidentSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(3000),
  location: z.string().trim().min(2).max(120),
  asset_id: z.string().optional().nullable(),
});
