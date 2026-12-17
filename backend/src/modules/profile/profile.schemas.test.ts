import { describe, expect, it } from 'vitest';
import { updateProfileSchema, upsertUserSkillSchema, createLearningGoalSchema } from './profile.schemas.js';

describe('profile schemas', () => {
  it('validates profile updates and rejects invalid hours', () => {
    const valid = updateProfileSchema.parse({
      career_objective: 'Become a Forward Deployed Engineer (FDE).',
      weekday_hours: 2.5,
      weekend_hours: 4,
    });
    expect(valid.weekday_hours).toBe(2.5);

    expect(() =>
      updateProfileSchema.parse({ weekday_hours: 24 }),
    ).toThrow();
  });

  it('defaults skill proficiency and status', () => {
    const skill = upsertUserSkillSchema.parse({ name: 'LangGraph' });
    expect(skill.proficiency).toBe('intermediate');
    expect(skill.status).toBe('current');
  });

  it('validates learning goal priority bounds', () => {
    const goal = createLearningGoalSchema.parse({ title: 'MCP', priority: 92 });
    expect(goal.status).toBe('active');
    expect(() => createLearningGoalSchema.parse({ title: 'MCP', priority: 150 })).toThrow();
  });
});
