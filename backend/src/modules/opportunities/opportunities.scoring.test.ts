import { describe, expect, it } from 'vitest';
import {
  classifyOpportunityRecommendation,
  computeWeightedOpportunityScore,
} from './opportunities.schemas.js';

describe('opportunity scoring', () => {
  it('computes weighted score using 35/25/20/10/10 formula', () => {
    const score = computeWeightedOpportunityScore({
      technicalSkillMatch: 80, // 28
      careerAlignment: 90, // 22.5
      experienceCompatibility: 75, // 15
      learningPotential: 90, // 9
      locationCompatibility: 100, // 10
    });
    expect(score).toBe(85);
    expect(classifyOpportunityRecommendation(score)).toBe('strong_pursue');
  });

  it('classifies stretch vs skip', () => {
    expect(classifyOpportunityRecommendation(55)).toBe('stretch');
    expect(classifyOpportunityRecommendation(30)).toBe('skip');
  });
});
