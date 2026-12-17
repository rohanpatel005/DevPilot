import { z } from 'zod';

export interface RawOpportunity {
  sourceKey: string;
  externalId: string;
  companyName: string;
  companyWebsite?: string;
  title: string;
  location: string;
  isRemote: boolean;
  originalUrl: string;
  description: string;
  postedAt: string | null;
}

export const opportunityAiAnalysisSchema = z.object({
  role_type: z.enum([
    'forward_deployed_engineer',
    'ai_engineer',
    'ai_application_developer',
    'backend_engineer',
    'ai_internship',
    'other',
  ]),
  required_skills: z.array(z.string()),
  preferred_skills: z.array(z.string()),
  experience_required: z.string(),
  career_alignment_score: z.number().int().min(0).max(100),
  experience_compatibility_score: z.number().int().min(0).max(100),
  learning_potential_score: z.number().int().min(0).max(100),
  company_problems_solved: z.string(),
  company_ai_capabilities: z.array(z.string()),
  rationale: z.string(),
});

export type OpportunityAiAnalysis = z.infer<typeof opportunityAiAnalysisSchema>;

export interface ScoreBreakdown {
  technicalSkillMatch: number; // 35%
  careerAlignment: number; // 25%
  experienceCompatibility: number; // 20%
  learningPotential: number; // 10%
  locationCompatibility: number; // 10%
}

export function computeWeightedOpportunityScore(b: ScoreBreakdown): number {
  const total =
    b.technicalSkillMatch * 0.35 +
    b.careerAlignment * 0.25 +
    b.experienceCompatibility * 0.2 +
    b.learningPotential * 0.1 +
    b.locationCompatibility * 0.1;
  return Math.max(0, Math.min(100, Math.round(total)));
}

export function classifyOpportunityRecommendation(
  score: number,
): 'strong_pursue' | 'pursue' | 'stretch' | 'skip' {
  if (score >= 80) return 'strong_pursue';
  if (score >= 65) return 'pursue';
  if (score >= 45) return 'stretch';
  return 'skip';
}

export const opportunityQuerySchema = z.object({
  minScore: z.coerce.number().int().min(0).max(100).default(0),
  status: z.enum(['discovered', 'saved', 'preparing', 'applied_by_user', 'archived']).optional(),
  remoteOnly: z.coerce.boolean().optional(),
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});
