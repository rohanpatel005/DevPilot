import { Type } from '@google/genai';
import { generateStructured, getAiQuotaStatus } from '../../lib/ai/structured.js';
import { logger } from '../../lib/logger.js';
import { getFullProfileContext, type ProfileContext } from '../profile/profile.service.js';
import { fetchMonitoredRepoReleases, fetchTrendingAiRepos } from './connectors/github.connector.js';
import {
  fetchArxivPapers,
  fetchHackerNewsEngineering,
  fetchHackerNewsEngineering as _unused,
  fetchHuggingFacePapers,
} from './connectors/research.connector.js';
import * as repo from './devintel.repo.js';
import {
  classifyScoreTier,
  devIntelAiEvalSchema,
  type DevIntelAiEval,
  type RawDiscovery,
} from './devintel.schemas.js';

const PRIORITY_KEYWORDS = [
  'langgraph',
  'langchain',
  'llamaindex',
  'mcp',
  'model context protocol',
  'agent',
  'rag',
  'gemini',
  'openai',
  'anthropic',
  'vector',
  'n8n',
  'function calling',
  'distributed',
  'typescript',
  'postgres',
];

function deterministicFallbackEval(item: RawDiscovery, profile: ProfileContext): {
  evalResult: DevIntelAiEval;
  mode: string;
} {
  const text = `${item.title} ${item.description}`.toLowerCase();
  const matched = PRIORITY_KEYWORDS.filter((kw) => text.includes(kw));
  const baseScore = item.category === 'framework_release' ? 74 : 48;
  const relevance_score = Math.min(92, baseScore + matched.length * 8);

  return {
    mode: 'deterministic_no_ai_key',
    evalResult: {
      relevance_score,
      category: item.category,
      why_it_matters:
        matched.length > 0
          ? `Deterministic keyword match (${matched.join(', ')}) aligned with ${profile.careerObjective}`
          : 'General ecosystem update; configure GEMINI_API_KEY for deep semantic evaluation.',
      technical_prerequisites: matched.slice(0, 3),
      career_relevance: `Aligns with target role: ${profile.careerObjective}`,
      suggested_implementation: 'Review the original source and evaluate whether to prototype a small proof-of-concept.',
      recommended_action: relevance_score >= 70 ? 'Inspect source and schedule prototype' : 'Monitor only',
    },
  };
}

async function evaluateDiscovery(
  item: RawDiscovery,
  profile: ProfileContext,
): Promise<{ evalResult: DevIntelAiEval; aiMeta: Record<string, unknown> }> {
  const quota = getAiQuotaStatus();
  if ((!quota.geminiConfigured && !quota.openaiConfigured) || quota.budgetRemaining <= 0) {
    const fb = deterministicFallbackEval(item, profile);
    return { evalResult: fb.evalResult, aiMeta: { mode: fb.mode } };
  }

  try {
    const evalResult = await generateStructured<DevIntelAiEval>({
      systemInstruction: `You are DevPilot AI's Developer Intelligence Evaluator.
Evaluate technical discoveries strictly against the user's profile and career objective.
Distinguish verified facts from your analysis. Do not inflate scores for generic news.
Scoring rubric:
- 85-100: Critical discovery directly advancing FDE/AI agent engineering
- 70-84: High-value discovery aligned with learning objectives
- 50-69: Worth monitoring
- <50: Ignore`,
      contents: JSON.stringify({
        userProfile: {
          careerObjective: profile.careerObjective,
          currentSkills: profile.currentSkills,
          learningGoals: profile.learningGoals.map((g) => g.title),
          weeklyHours: profile.weeklyCapacityHours,
        },
        discovery: {
          title: item.title,
          description: item.description,
          category: item.category,
          originalUrl: item.originalUrl,
          verifiedFacts: item.verifiedFacts,
        },
      }),
      responseJsonSchema: {
        type: Type.OBJECT,
        properties: {
          relevance_score: { type: Type.INTEGER },
          category: { type: Type.STRING },
          why_it_matters: { type: Type.STRING },
          technical_prerequisites: { type: Type.ARRAY, items: { type: Type.STRING } },
          career_relevance: { type: Type.STRING },
          suggested_implementation: { type: Type.STRING },
          recommended_action: { type: Type.STRING },
        },
        required: [
          'relevance_score',
          'category',
          'why_it_matters',
          'technical_prerequisites',
          'career_relevance',
          'suggested_implementation',
          'recommended_action',
        ],
      },
      zodSchema: devIntelAiEvalSchema,
    });

    return { evalResult, aiMeta: { mode: 'llm_structured', evaluatedAt: new Date().toISOString() } };
  } catch (err) {
    logger.warn({ err, title: item.title }, 'AI evaluation failed; falling back to deterministic scorer');
    const fb = deterministicFallbackEval(item, profile);
    return { evalResult: fb.evalResult, aiMeta: { mode: 'deterministic_fallback', error: String(err) } };
  }
}

export async function runDevIntelDiscovery() {
  const profile = await getFullProfileContext();
  const sourceKeys = [
    'github-trending-ai',
    'github-releases',
    'huggingface-papers',
    'arxiv-ai',
    'hackernews-top',
  ];
  const sourceMap = await repo.getSourceIdsByKey(sourceKeys);
  const monitoredRepos = await repo.listActiveMonitoredRepos(profile.userId);

  const [trendingRepos, releaseResult, hfPapers, arxivPapers, hnStories] = await Promise.all([
    sourceMap.has('github-trending-ai') ? fetchTrendingAiRepos() : Promise.resolve([]),
    sourceMap.has('github-releases')
      ? fetchMonitoredRepoReleases(monitoredRepos)
      : Promise.resolve({ discoveries: [], repoUpdates: [] }),
    sourceMap.has('huggingface-papers') ? fetchHuggingFacePapers() : Promise.resolve([]),
    sourceMap.has('arxiv-ai') ? fetchArxivPapers() : Promise.resolve([]),
    sourceMap.has('hackernews-top') ? fetchHackerNewsEngineering() : Promise.resolve([]),
  ]);

  for (const upd of releaseResult.repoUpdates) {
    await repo.updateMonitoredRepoRelease(upd.id, upd.tag, upd.publishedAt);
  }

  for (const id of sourceMap.values()) {
    await repo.markSourceFetched(id, null);
  }

  const allRaw = [
    ...releaseResult.discoveries,
    ...trendingRepos,
    ...hfPapers,
    ...arxivPapers,
    ...hnStories,
  ];

  let insertedCount = 0;
  let skippedDuplicateCount = 0;
  const criticalItems: Array<{ id: string; title: string; score: number; url: string }> = [];

  for (const item of allRaw) {
    const sourceId = sourceMap.get(item.sourceKey);
    if (!sourceId) continue;

    const alreadyExists = await repo.itemExists(sourceId, item.externalId);
    if (alreadyExists) {
      skippedDuplicateCount += 1;
      continue;
    }

    const { evalResult, aiMeta } = await evaluateDiscovery(item, profile);
    const tier = classifyScoreTier(evalResult.relevance_score);

    const inserted = await repo.insertDiscoveredItem({
      sourceId,
      userId: profile.userId,
      externalId: item.externalId,
      title: item.title,
      description: item.description,
      category: evalResult.category,
      originalUrl: item.originalUrl,
      publishedAt: item.publishedAt,
      relevanceScore: evalResult.relevance_score,
      scoreTier: tier,
      whyItMatters: evalResult.why_it_matters,
      technicalPrerequisites: evalResult.technical_prerequisites,
      careerRelevance: evalResult.career_relevance,
      suggestedImplementation: evalResult.suggested_implementation,
      recommendedAction: evalResult.recommended_action,
      verifiedFacts: item.verifiedFacts,
      aiAnalysis: aiMeta,
    });

    if (inserted) {
      insertedCount += 1;
      if (evalResult.relevance_score >= 85) {
        criticalItems.push({
          id: inserted.id,
          title: inserted.title,
          score: inserted.relevance_score,
          url: inserted.original_url,
        });
      }
    }
  }

  return {
    fetchedTotal: allRaw.length,
    insertedCount,
    skippedDuplicateCount,
    criticalItems,
  };
}

export async function getDiscoveries(query: {
  minScore: number;
  tier?: string;
  category?: string;
  search?: string;
  limit: number;
}) {
  const profile = await getFullProfileContext();
  return repo.listDiscoveredItems({ userId: profile.userId, ...query });
}

export async function getMonitoredRepositories() {
  const profile = await getFullProfileContext();
  return repo.listActiveMonitoredRepos(profile.userId);
}

export async function trackRepository(fullName: string, category: string, priority: number) {
  const profile = await getFullProfileContext();
  return repo.addMonitoredRepo(profile.userId, fullName, category, priority);
}
