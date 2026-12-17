import { describe, expect, it } from 'vitest';
import { classifyScoreTier, devIntelAiEvalSchema } from './devintel.schemas.js';

describe('devintel schemas', () => {
  it('classifies score tiers accurately', () => {
    expect(classifyScoreTier(92)).toBe('critical');
    expect(classifyScoreTier(85)).toBe('critical');
    expect(classifyScoreTier(75)).toBe('high_value');
    expect(classifyScoreTier(55)).toBe('monitor');
    expect(classifyScoreTier(40)).toBe('ignore');
  });

  it('validates structured AI evaluation output', () => {
    const parsed = devIntelAiEvalSchema.parse({
      relevance_score: 88,
      category: 'agent_framework',
      why_it_matters: 'Introduces durable graph state for multi-agent workflows.',
      technical_prerequisites: ['TypeScript', 'LLM APIs'],
      career_relevance: 'Directly relevant to FDE agent orchestration roles.',
      suggested_implementation: 'Build a stateful research agent using LangGraph.',
      recommended_action: 'Prototype this weekend',
    });
    expect(parsed.relevance_score).toBe(88);
  });
});
