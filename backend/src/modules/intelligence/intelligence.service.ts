import { Type } from '@google/genai';
import { env } from '../../config/env.js';
import { generateStructured, getAiQuotaStatus } from '../../lib/ai/structured.js';
import { logger } from '../../lib/logger.js';
import * as devIntelRepo from '../devintel/devintel.repo.js';
import * as oppRepo from '../opportunities/opportunities.repo.js';
import * as perfRepo from '../performance/performance.repo.js';
import { getIstDateString } from '../performance/performance.service.js';
import { getFullProfileContext } from '../profile/profile.service.js';
import * as repo from './intelligence.repo.js';
import {
  centralSynthesisBatchSchema,
  type EveningReportPayload,
  type MorningReportPayload,
  type SynthesizedRecommendation,
} from './intelligence.schemas.js';

export async function runCentralSynthesis() {
  const profile = await getFullProfileContext();
  const [discoveries, opportunities, skillGaps, tasks, dailyMetrics] = await Promise.all([
    devIntelRepo.listDiscoveredItems({ userId: profile.userId, minScore: 70, limit: 8 }),
    oppRepo.listOpportunities({ userId: profile.userId, minScore: 60, limit: 8 }),
    oppRepo.getSkillGapReport(profile.userId, 10),
    perfRepo.listTasks(profile.userId),
    perfRepo.listDailyMetrics(profile.userId, 7),
  ]);

  const missingSkills = skillGaps.filter((s) => s.user_status !== 'current');
  const quota = getAiQuotaStatus();
  let recs: SynthesizedRecommendation[] = [];

  if (
    (quota.geminiConfigured || quota.openaiConfigured) &&
    quota.budgetRemaining > 0 &&
    (discoveries.length > 0 || opportunities.length > 0 || missingSkills.length > 0)
  ) {
    try {
      const batch = await generateStructured({
        systemInstruction: `You are DevPilot AI's Central Intelligence Engine.
Combine evidence across Developer Intelligence, Opportunity Radar, and Performance Intelligence.
Create 1 to 4 non-duplicate, high-priority, actionable recommendations bounded by the user's available time (${profile.weekdayHours}h/weekday, ${profile.weekendHours}h/weekend).`,
        contents: JSON.stringify({
          careerObjective: profile.careerObjective,
          topDiscoveries: discoveries.slice(0, 5).map((d) => ({
            title: d.title,
            score: d.relevance_score,
            suggestedImplementation: d.suggested_implementation,
            url: d.original_url,
          })),
          topOpportunities: opportunities.slice(0, 5).map((o) => ({
            title: o.title,
            company: o.company_name,
            matchScore: o.match_score,
            skillGaps: o.skill_gaps,
          })),
          topSkillGaps: missingSkills.slice(0, 6).map((s) => ({
            name: s.name,
            mentions: s.opportunity_mentions,
          })),
          recentCompletedTasks: tasks.filter((t) => t.status === 'completed').length,
          recentWeeklyMinutes: dailyMetrics.reduce((s, d) => s + Number(d.learning_minutes || 0), 0),
        }),
        responseJsonSchema: {
          type: Type.OBJECT,
          properties: {
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dedupe_key: { type: Type.STRING },
                  title: { type: Type.STRING },
                  why_this_matters: { type: Type.STRING },
                  career_requirement: { type: Type.STRING },
                  what_to_learn: { type: Type.ARRAY, items: { type: Type.STRING } },
                  what_to_implement: { type: Type.STRING },
                  estimated_effort_hours: { type: Type.NUMBER },
                  expected_outcome: { type: Type.STRING },
                  priority_score: { type: Type.INTEGER },
                  evidence_sources: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: [
                  'dedupe_key',
                  'title',
                  'why_this_matters',
                  'career_requirement',
                  'what_to_learn',
                  'what_to_implement',
                  'estimated_effort_hours',
                  'expected_outcome',
                  'priority_score',
                  'evidence_sources',
                ],
              },
            },
          },
          required: ['recommendations'],
        },
        zodSchema: centralSynthesisBatchSchema,
      });
      recs = batch.recommendations;
    } catch (err) {
      logger.warn({ err }, 'Central synthesis AI call failed; using deterministic correlation');
    }
  }

  if (recs.length === 0) {
    // Deterministic cross-module correlation
    const topGap = missingSkills[0];
    const topDiscovery = discoveries[0];
    const topOpp = opportunities[0];

    if (topDiscovery || topGap || topOpp) {
      const targetTopic = topGap?.name ?? topDiscovery?.title ?? 'AI Agent Orchestration';
      recs.push({
        dedupe_key: `core-fde:${String(targetTopic).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: topDiscovery
          ? `Build a production-style prototype using ${topDiscovery.title}`
          : `Close FDE skill gap: Build a practical ${targetTopic} project`,
        why_this_matters: `Combines ecosystem momentum with market demand for ${profile.careerObjective}.`,
        career_requirement: topOpp
          ? `Required in ${topOpp.title} at ${topOpp.company_name} (Match: ${topOpp.match_score}/100)`
          : `Core requirement for Forward Deployed Engineer & AI Engineer roles`,
        what_to_learn: [targetTopic, 'Production Error Handling', 'Structured Outputs'],
        what_to_implement:
          topDiscovery?.suggested_implementation ||
          `Implement an end-to-end TypeScript/Python service demonstrating ${targetTopic} with tests and README.`,
        estimated_effort_hours: Math.min(4, profile.weekendHours),
        expected_outcome: `Portfolio-ready implementation closing ${targetTopic} skill gap.`,
        priority_score: 90,
        evidence_sources: [
          ...(topDiscovery ? [`DevIntel: ${topDiscovery.title}`] : []),
          ...(topGap ? [`SkillGap: ${topGap.name} (${topGap.opportunity_mentions} mentions)`] : []),
          ...(topOpp ? [`Opportunity: ${topOpp.title} @ ${topOpp.company_name}`] : []),
        ],
      });
    }
  }

  const saved = [];
  for (const r of recs) {
    saved.push(await repo.upsertRecommendation(profile.userId, r));
  }

  return { synthesizedCount: saved.length, recommendations: saved };
}

export async function buildMorningReportPayload(): Promise<MorningReportPayload> {
  const profile = await getFullProfileContext();
  await runCentralSynthesis();

  const [discoveries, opportunities, skillGaps, recommendations] = await Promise.all([
    devIntelRepo.listRecentDiscoveriesSince(profile.userId, 24, 65),
    oppRepo.listOpportunities({ userId: profile.userId, minScore: 60, limit: 6 }),
    oppRepo.getSkillGapReport(profile.userId, 8),
    repo.listRecommendations(profile.userId, 'pending'),
  ]);

  const alerts: string[] = [];
  for (const d of discoveries.filter((x) => x.relevance_score >= 85).slice(0, 3)) {
    alerts.push(`CRITICAL TECH (${d.relevance_score}/100): ${d.title}`);
  }
  for (const o of opportunities.filter((x) => x.match_score >= 80).slice(0, 3)) {
    alerts.push(`HIGH-MATCH JOB (${o.match_score}/100): ${o.title} at ${o.company_name}`);
  }

  return {
    generatedAtIst: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
    dashboardUrl: env.APP_BASE_URL,
    section1TechDevelopments: discoveries.slice(0, 6).map((d) => ({
      title: d.title,
      score: d.relevance_score,
      category: d.category,
      url: d.original_url,
      whyItMatters: d.why_it_matters,
    })),
    section2CareerOpportunities: opportunities.slice(0, 6).map((o) => ({
      title: o.title,
      company: o.company_name,
      matchScore: o.match_score,
      location: o.location,
      url: o.original_url,
      skillGaps: Array.isArray(o.skill_gaps) ? o.skill_gaps : [],
    })),
    section3SkillIntelligence: skillGaps
      .filter((s) => s.user_status !== 'current')
      .slice(0, 6)
      .map((s) => ({
        skill: s.name,
        mentions: s.opportunity_mentions,
        userStatus: s.user_status,
      })),
    section4ActionableRecommendations: recommendations.slice(0, 4).map((r) => ({
      title: r.title,
      effortHours: Number(r.estimated_effort_hours),
      whatToImplement: r.what_to_implement,
      priorityScore: r.priority_score,
    })),
    section5ImportantAlerts: alerts.length > 0 ? alerts : ['No critical threshold alerts in the last 24h.'],
  };
}

export async function buildEveningReportPayload(): Promise<EveningReportPayload> {
  const profile = await getFullProfileContext();
  const todayIst = getIstDateString();
  const todayMetric = await perfRepo.upsertDailyMetric(profile.userId, todayIst);

  const [recentDiscoveries, recentOpps, activities, tasks, recommendations] = await Promise.all([
    devIntelRepo.listRecentDiscoveriesSince(profile.userId, 16, 65),
    oppRepo.listRecentHighMatchOpportunities(profile.userId, 16, 60),
    perfRepo.listRecentActivities(profile.userId, 1),
    perfRepo.listTasks(profile.userId),
    repo.listRecommendations(profile.userId, 'pending'),
  ]);

  const completedToday = activities.filter((a) => a.is_completed_evidence);
  const outstandingTasks = tasks
    .filter((t) => ['pending', 'in_progress', 'postponed'].includes(t.status))
    .slice(0, 5)
    .map((t) => t.title);

  const hasEvidence = completedToday.length > 0;

  return {
    generatedAtIst: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
    dashboardUrl: env.APP_BASE_URL,
    section1DailyIntelligence: {
      discoveriesCount: recentDiscoveries.length,
      opportunitiesCount: recentOpps.length,
      topHighlight:
        recentDiscoveries[0]?.title ||
        (recentOpps[0] ? `${recentOpps[0].title} @ ${recentOpps[0].company_name}` : 'No new high-signal items today.'),
    },
    section2ProgressEvaluation: {
      hasEvidence,
      tasksCompletedToday: Number(todayMetric.tasks_completed || 0),
      githubContributionsToday: Number(todayMetric.github_contributions || 0),
      learningMinutesToday: Number(todayMetric.learning_minutes || 0),
      completedTitles: completedToday.map((a) => a.title),
      outstandingTasks,
      evidenceNote: hasEvidence
        ? 'Verified from completed tasks and GitHub activity logs.'
        : 'Insufficient completed activity evidence recorded today. Log tasks or push commits to track actual progress.',
    },
    section3PerformanceObservations: {
      wentWell: hasEvidence
        ? `Logged ${todayMetric.learning_minutes} minutes of verified engineering/learning activity.`
        : 'No verified completion evidence recorded today.',
      needsImprovement:
        Number(todayMetric.implementation_minutes || 0) === 0
          ? 'No hands-on implementation minutes recorded today — prioritize shipping code.'
          : 'Maintain daily implementation momentum.',
      incompletePlannedTasks: outstandingTasks,
    },
    section4TomorrowsPriorities: [
      ...(recommendations[0] ? [recommendations[0].title] : []),
      ...outstandingTasks.slice(0, 2),
      'Review high-match FDE/AI Engineer opportunities in Career Radar.',
    ].slice(0, 3),
    section5StrategicObservation:
      Number(todayMetric.implementation_minutes || 0) > 0
        ? 'Consistent hands-on implementation builds the strongest signal for Forward Deployed Engineer interviews.'
        : 'Forward Deployed Engineers are evaluated on shipped systems; convert tomorrow’s learning block into a concrete build.',
  };
}

export async function getRecommendations(status?: string) {
  const profile = await getFullProfileContext();
  return repo.listRecommendations(profile.userId, status);
}

export async function setRecommendationStatus(
  id: string,
  status: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'dismissed',
) {
  const profile = await getFullProfileContext();
  return repo.updateRecommendationStatus(profile.userId, id, status);
}
