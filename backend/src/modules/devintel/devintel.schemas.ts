import { z } from 'zod';

export type ScoreTier = 'critical' | 'high_value' | 'monitor' | 'ignore';

export function classifyScoreTier(score: number): ScoreTier {
  if (score >= 85) return 'critical';
  if (score >= 70) return 'high_value';
  if (score >= 50) return 'monitor';
  return 'ignore';
}

export const rawDiscoverySchema = z.object({
  sourceKey: z.string(),
  externalId: z.string(),
  title: z.string(),
  description: z.string(),
  category: z.string(),
  originalUrl: z.string().url(),
  publishedAt: z.string().nullable(),
  verifiedFacts: z.array(z.string()),
});

export type RawDiscovery = z.infer<typeof rawDiscoverySchema>;

export const devIntelAiEvalSchema = z.object({
  relevance_score: z.number().int().min(0).max(100),
  category: z.string().min(2).max(80),
  why_it_matters: z.string().min(5),
  technical_prerequisites: z.array(z.string()),
  career_relevance: z.string().min(5),
  suggested_implementation: z.string().min(5),
  recommended_action: z.string().min(3),
});

export type DevIntelAiEval = z.infer<typeof devIntelAiEvalSchema>;

export const devIntelQuerySchema = z.object({
  minScore: z.coerce.number().int().min(0).max(100).default(0),
  tier: z.enum(['critical', 'high_value', 'monitor', 'ignore']).optional(),
  category: z.string().optional(),
  search: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});
