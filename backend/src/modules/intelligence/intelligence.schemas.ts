import { z } from 'zod';

export const synthesizedRecommendationSchema = z.object({
  dedupe_key: z.string().min(3).max(120),
  title: z.string().min(5).max(200),
  why_this_matters: z.string().min(10),
  career_requirement: z.string().min(5),
  what_to_learn: z.array(z.string()).min(1),
  what_to_implement: z.string().min(10),
  estimated_effort_hours: z.number().min(0.5).max(40),
  expected_outcome: z.string().min(5),
  priority_score: z.number().int().min(1).max(100),
  evidence_sources: z.array(z.string()).min(1),
});

export const centralSynthesisBatchSchema = z.object({
  recommendations: z.array(synthesizedRecommendationSchema).max(5),
});

export type SynthesizedRecommendation = z.infer<typeof synthesizedRecommendationSchema>;

export interface MorningReportPayload {
  generatedAtIst: string;
  dashboardUrl: string;
  section1TechDevelopments: Array<{
    title: string;
    score: number;
    category: string;
    url: string;
    whyItMatters: string;
  }>;
  section2CareerOpportunities: Array<{
    title: string;
    company: string;
    matchScore: number;
    location: string;
    url: string;
    skillGaps: string[];
  }>;
  section3SkillIntelligence: Array<{
    skill: string;
    mentions: number;
    userStatus: string;
  }>;
  section4ActionableRecommendations: Array<{
    title: string;
    effortHours: number;
    whatToImplement: string;
    priorityScore: number;
  }>;
  section5ImportantAlerts: string[];
}

export interface EveningReportPayload {
  generatedAtIst: string;
  dashboardUrl: string;
  section1DailyIntelligence: {
    discoveriesCount: number;
    opportunitiesCount: number;
    topHighlight: string;
  };
  section2ProgressEvaluation: {
    hasEvidence: boolean;
    tasksCompletedToday: number;
    githubContributionsToday: number;
    learningMinutesToday: number;
    completedTitles: string[];
    outstandingTasks: string[];
    evidenceNote: string;
  };
  section3PerformanceObservations: {
    wentWell: string;
    needsImprovement: string;
    incompletePlannedTasks: string[];
  };
  section4TomorrowsPriorities: string[];
  section5StrategicObservation: string;
}
