import { describe, expect, it } from 'vitest';
import { centralSynthesisBatchSchema } from './intelligence.schemas.js';
import { getIstDateString } from '../performance/performance.service.js';

describe('intelligence & performance helpers', () => {
  it('validates central synthesis batch recommendations', () => {
    const batch = centralSynthesisBatchSchema.parse({
      recommendations: [
        {
          dedupe_key: 'fde-langgraph-agent',
          title: 'Build a production-style AI agent using LangGraph',
          why_this_matters: 'Combines DevIntel release with FDE job demand and missing portfolio project.',
          career_requirement: 'Forward Deployed Engineer agent orchestration',
          what_to_learn: ['LangGraph', 'Checkpointing'],
          what_to_implement: 'Stateful TypeScript agent with PostgreSQL persistence.',
          estimated_effort_hours: 4,
          expected_outcome: 'Portfolio-ready agent project',
          priority_score: 94,
          evidence_sources: ['DevIntel: LangGraph', 'SkillGap: AI Agents'],
        },
      ],
    });
    expect(batch.recommendations).toHaveLength(1);
    expect(batch.recommendations[0].priority_score).toBe(94);
  });

  it('formats IST date strings as YYYY-MM-DD', () => {
    const d = new Date('2026-12-17T20:00:00.000Z'); // 2026-12-18 01:30 IST
    expect(getIstDateString(d)).toBe('2026-12-18');
  });
});
