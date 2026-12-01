import { z } from "zod";

export const incidentAnalysisSchema = z.object({
  summary: z.string().min(1).optional(),
  category: z.string().min(1),
  issue: z.string().min(1),
  urgency: z.enum(["low", "medium", "high", "critical"]),
  asset_type: z.string().min(1),
  missing_information: z.array(z.string()),
  recommended_checks: z.array(z.string()),
  uncertainties: z.array(z.string()),
  analysis_mode: z.enum(["ai", "deterministic_fallback"]).optional(),
});

export type IncidentAnalysis = z.infer<typeof incidentAnalysisSchema>;

export const blindSpotsSchema = z.object({
  known: z.record(z.string(), z.string()),
  missing: z.array(z.string()),
  missing_information: z.array(z.string()).default([]),
  missing_evidence: z.array(z.string()).default([]),
  required_inspection: z.array(z.string()).default([]),
  human_clarification_required: z.array(z.string()).default([]),
  why_it_matters: z.string(),
  next_action: z.string(),
  completeness_score: z.number().min(0).max(100).optional(),
});

export type BlindSpots = z.infer<typeof blindSpotsSchema>;

export const createIncidentSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(3000),
  location: z.string().trim().min(2).max(120),
  asset_id: z.string().optional().nullable(),
});
