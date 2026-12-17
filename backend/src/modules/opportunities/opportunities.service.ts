import { Type } from '@google/genai';
import { generateStructured, getAiQuotaStatus } from '../../lib/ai/structured.js';
import { logger } from '../../lib/logger.js';
import * as devIntelRepo from '../devintel/devintel.repo.js';
import { getFullProfileContext, type ProfileContext } from '../profile/profile.service.js';
import {
  fetchArbeitnowJobs,
  fetchHnHiringOpportunities,
  fetchRemotiveJobs,
} from './connectors/jobs.connector.js';
import * as repo from './opportunities.repo.js';
import {
  classifyOpportunityRecommendation,
  computeWeightedOpportunityScore,
  opportunityAiAnalysisSchema,
  type OpportunityAiAnalysis,
  type RawOpportunity,
  type ScoreBreakdown,
} from './opportunities.schemas.js';

const KNOWN_TECH_SKILLS = [
  'JavaScript',
  'TypeScript',
  'Node.js',
  'Express.js',
  'NestJS',
  'PostgreSQL',
  'Python',
  'Docker',
  'Git',
  'LangChain',
  'LangGraph',
  'LlamaIndex',
  'RAG',
  'AI Agents',
  'MCP',
  'Vector Databases',
  'OpenAI',
  'Gemini',
  'Anthropic',
  'Kubernetes',
  'AWS',
  'GCP',
  'System Design',
  'Distributed Systems',
  'React',
];

function deterministicOpportunityAnalysis(
  job: RawOpportunity,
  profile: ProfileContext,
): OpportunityAiAnalysis {
  const text = `${job.title} ${job.description}`.toLowerCase();
  const extracted = KNOWN_TECH_SKILLS.filter((s) => text.includes(s.toLowerCase()));
  const roleType = /forward deployed|fde/i.test(job.title)
    ? 'forward_deployed_engineer'
    : /intern/i.test(job.title)
      ? 'ai_internship'
      : /ai|llm|agent|ml/i.test(job.title)
        ? 'ai_engineer'
        : 'backend_engineer';

  const isFdeOrAi = roleType === 'forward_deployed_engineer' || roleType === 'ai_engineer';
  return {
    role_type: roleType,
    required_skills: extracted.slice(0, 6),
    preferred_skills: extracted.slice(6, 10),
    experience_required: /senior|staff|lead/i.test(job.title) ? '3-5+ years' : '1-3 years / Early-Mid',
    career_alignment_score: isFdeOrAi ? 88 : 68,
    experience_compatibility_score: /senior|staff|principal/i.test(job.title) ? 55 : 80,
    learning_potential_score: isFdeOrAi ? 85 : 65,
    company_problems_solved: `Software / AI engineering at ${job.companyName} (configure GEMINI_API_KEY for deeper company intelligence).`,
    company_ai_capabilities: extracted.filter((s) =>
      ['RAG', 'AI Agents', 'LangChain', 'LangGraph', 'MCP', 'OpenAI', 'Gemini'].includes(s),
    ),
    rationale: `Deterministic skill & role match against ${profile.careerObjective}.`,
  };
}

async function analyzeOpportunity(
  job: RawOpportunity,
  profile: ProfileContext,
): Promise<OpportunityAiAnalysis> {
  const quota = getAiQuotaStatus();
  if ((!quota.geminiConfigured && !quota.openaiConfigured) || quota.budgetRemaining <= 0) {
    return deterministicOpportunityAnalysis(job, profile);
  }

  try {
    return await generateStructured<OpportunityAiAnalysis>({
      systemInstruction: `You are DevPilot AI's Career Opportunity Analyst.
Analyze the job posting against the user's profile (Forward Deployed Engineer target).
Extract required vs preferred skills accurately from the posting without inventing requirements.`,
      contents: JSON.stringify({
        userProfile: {
          careerObjective: profile.careerObjective,
          currentSkills: profile.currentSkills,
          learningSkills: profile.learningSkills,
        },
        job: {
          company: job.companyName,
          title: job.title,
          location: job.location,
          isRemote: job.isRemote,
          description: job.description,
        },
      }),
      responseJsonSchema: {
        type: Type.OBJECT,
        properties: {
          role_type: { type: Type.STRING },
          required_skills: { type: Type.ARRAY, items: { type: Type.STRING } },
          preferred_skills: { type: Type.ARRAY, items: { type: Type.STRING } },
          experience_required: { type: Type.STRING },
          career_alignment_score: { type: Type.INTEGER },
          experience_compatibility_score: { type: Type.INTEGER },
          learning_potential_score: { type: Type.INTEGER },
          company_problems_solved: { type: Type.STRING },
          company_ai_capabilities: { type: Type.ARRAY, items: { type: Type.STRING } },
          rationale: { type: Type.STRING },
        },
        required: [
          'role_type',
          'required_skills',
          'preferred_skills',
          'experience_required',
          'career_alignment_score',
          'experience_compatibility_score',
          'learning_potential_score',
          'company_problems_solved',
          'company_ai_capabilities',
          'rationale',
        ],
      },
      zodSchema: opportunityAiAnalysisSchema,
    });
  } catch (err) {
    logger.warn({ err, title: job.title }, 'AI opportunity analysis failed; using deterministic fallback');
    return deterministicOpportunityAnalysis(job, profile);
  }
}

function computeTechnicalMatchAndGaps(
  analysis: OpportunityAiAnalysis,
  profile: ProfileContext,
): { technicalSkillMatch: number; skillGaps: string[] } {
  const userSkillSet = new Set(profile.currentSkills.map((s) => s.toLowerCase()));
  const learningSet = new Set(profile.learningSkills.map((s) => s.toLowerCase()));

  const required = analysis.required_skills;
  if (required.length === 0) {
    return { technicalSkillMatch: 70, skillGaps: [] };
  }

  let matchedWeight = 0;
  const gaps: string[] = [];

  for (const skill of required) {
    const low = skill.toLowerCase();
    if (userSkillSet.has(low)) {
      matchedWeight += 1;
    } else if (learningSet.has(low)) {
      matchedWeight += 0.45;
      gaps.push(skill);
    } else {
      gaps.push(skill);
    }
  }

  // Preferred skills give a small bonus, never a hard rejection
  const preferredMatches = analysis.preferred_skills.filter((s) =>
    userSkillSet.has(s.toLowerCase()),
  ).length;
  const basePct = (matchedWeight / required.length) * 100;
  const bonus = Math.min(10, preferredMatches * 3);

  return {
    technicalSkillMatch: Math.min(100, Math.round(basePct + bonus)),
    skillGaps: gaps,
  };
}

export async function runOpportunityRadar() {
  const profile = await getFullProfileContext();
  const sourceKeys = ['remotive-jobs', 'arbeitnow-jobs', 'hn-who-is-hiring'];
  const sourceMap = await devIntelRepo.getSourceIdsByKey(sourceKeys);

  const [remotive, arbeitnow, hnJobs] = await Promise.all([
    sourceMap.has('remotive-jobs') ? fetchRemotiveJobs() : Promise.resolve([]),
    sourceMap.has('arbeitnow-jobs') ? fetchArbeitnowJobs() : Promise.resolve([]),
    sourceMap.has('hn-who-is-hiring') ? fetchHnHiringOpportunities() : Promise.resolve([]),
  ]);

  for (const id of sourceMap.values()) {
    await devIntelRepo.markSourceFetched(id, null);
  }

  const allRaw = [...remotive, ...arbeitnow, ...hnJobs];
  let insertedCount = 0;
  let skippedDuplicateCount = 0;
  const highMatchAlerts: Array<{ id: string; title: string; company: string; score: number; url: string }> = [];

  for (const job of allRaw) {
    const sourceId = sourceMap.get(job.sourceKey);
    if (!sourceId) continue;

    if (await repo.opportunityExists(sourceId, job.externalId)) {
      skippedDuplicateCount += 1;
      continue;
    }

    const analysis = await analyzeOpportunity(job, profile);
    const { technicalSkillMatch, skillGaps } = computeTechnicalMatchAndGaps(analysis, profile);

    const locationCompatibility = job.isRemote
      ? 100
      : profile.preferredLocations.some((loc) =>
            job.location.toLowerCase().includes(loc.toLowerCase()),
          )
        ? 85
        : 45;

    const breakdown: ScoreBreakdown = {
      technicalSkillMatch,
      careerAlignment: analysis.career_alignment_score,
      experienceCompatibility: analysis.experience_compatibility_score,
      learningPotential: analysis.learning_potential_score,
      locationCompatibility,
    };

    const matchScore = computeWeightedOpportunityScore(breakdown);
    const recommendation = classifyOpportunityRecommendation(matchScore);

    const inserted = await repo.upsertCompanyAndOpportunity({
      sourceId,
      userId: profile.userId,
      externalId: job.externalId,
      companyName: job.companyName,
      companyWebsite: job.companyWebsite,
      problemsSolved: analysis.company_problems_solved,
      aiCapabilities: analysis.company_ai_capabilities,
      techStack: [...analysis.required_skills, ...analysis.preferred_skills],
      title: job.title,
      roleType: analysis.role_type,
      location: job.location,
      isRemote: job.isRemote,
      experienceRequired: analysis.experience_required,
      originalUrl: job.originalUrl,
      description: job.description,
      postedAt: job.postedAt,
      matchScore,
      scoreBreakdown: breakdown,
      skillGaps,
      recommendation,
      rationale: analysis.rationale,
      requiredSkills: analysis.required_skills,
      preferredSkills: analysis.preferred_skills,
    });

    if (inserted) {
      insertedCount += 1;
      if (matchScore >= 80) {
        highMatchAlerts.push({
          id: inserted.id,
          title: inserted.title,
          company: job.companyName,
          score: matchScore,
          url: inserted.original_url,
        });
      }
    }
  }

  return {
    fetchedTotal: allRaw.length,
    insertedCount,
    skippedDuplicateCount,
    highMatchAlerts,
  };
}

export async function getOpportunities(query: {
  minScore: number;
  status?: string;
  remoteOnly?: boolean;
  search?: string;
  limit: number;
}) {
  const profile = await getFullProfileContext();
  return repo.listOpportunities({ userId: profile.userId, ...query });
}

export async function setOpportunityStatus(
  opportunityId: string,
  status: 'discovered' | 'saved' | 'preparing' | 'applied_by_user' | 'archived',
) {
  const profile = await getFullProfileContext();
  return repo.updateOpportunityStatus(profile.userId, opportunityId, status);
}

export async function getSkillGaps() {
  const profile = await getFullProfileContext();
  return repo.getSkillGapReport(profile.userId);
}
