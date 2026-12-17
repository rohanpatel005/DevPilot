import { pool } from '../../lib/db/pool.js';
import type { ScoreTier } from './devintel.schemas.js';

export async function getSourceIdsByKey(keys: string[]): Promise<Map<string, string>> {
  const { rows } = await pool.query<{ id: string; source_key: string }>(
    'SELECT id, source_key FROM source_registry WHERE source_key = ANY($1::text[]) AND enabled = true',
    [keys],
  );
  return new Map(rows.map((r) => [r.source_key, r.id]));
}

export async function markSourceFetched(sourceId: string, error?: string | null): Promise<void> {
  await pool.query(
    `UPDATE source_registry SET last_fetched_at = now(), last_error = $2 WHERE id = $1`,
    [sourceId, error ?? null],
  );
}

export async function listActiveMonitoredRepos(userId: string) {
  const { rows } = await pool.query<{
    id: string;
    full_name: string;
    html_url: string;
    category: string;
    priority: number;
    last_release_tag: string | null;
    last_release_at: Date | null;
    stars_count: number;
  }>(
    `
    SELECT id, full_name, html_url, category, priority, last_release_tag, last_release_at, stars_count
    FROM monitored_repositories
    WHERE user_id = $1 AND is_active = true
    ORDER BY priority DESC
    `,
    [userId],
  );
  return rows;
}

export async function updateMonitoredRepoRelease(
  repoId: string,
  tag: string,
  publishedAt: string | null,
): Promise<void> {
  await pool.query(
    `
    UPDATE monitored_repositories
    SET last_release_tag = $2,
        last_release_at = COALESCE($3::timestamptz, now())
    WHERE id = $1
    `,
    [repoId, tag, publishedAt],
  );
}

export async function itemExists(sourceId: string, externalId: string): Promise<boolean> {
  const { rows } = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS(SELECT 1 FROM discovered_items WHERE source_id = $1 AND external_id = $2) AS exists`,
    [sourceId, externalId],
  );
  return Boolean(rows[0]?.exists);
}

export interface InsertDiscoveredItemInput {
  sourceId: string;
  userId: string;
  externalId: string;
  title: string;
  description: string;
  category: string;
  originalUrl: string;
  publishedAt: string | null;
  relevanceScore: number;
  scoreTier: ScoreTier;
  whyItMatters: string;
  technicalPrerequisites: string[];
  careerRelevance: string;
  suggestedImplementation: string;
  recommendedAction: string;
  verifiedFacts: string[];
  aiAnalysis: Record<string, unknown>;
}

export async function insertDiscoveredItem(input: InsertDiscoveredItemInput) {
  const { rows } = await pool.query(
    `
    INSERT INTO discovered_items (
      source_id, user_id, external_id, title, description, category, original_url,
      published_at, relevance_score, score_tier, why_it_matters, technical_prerequisites,
      career_relevance, suggested_implementation, recommended_action, verified_facts, ai_analysis
    )
    VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8::timestamptz, $9, $10, $11, $12::jsonb,
      $13, $14, $15, $16::jsonb, $17::jsonb
    )
    ON CONFLICT (source_id, external_id) DO NOTHING
    RETURNING *
    `,
    [
      input.sourceId,
      input.userId,
      input.externalId,
      input.title,
      input.description,
      input.category,
      input.originalUrl,
      input.publishedAt,
      input.relevanceScore,
      input.scoreTier,
      input.whyItMatters,
      JSON.stringify(input.technicalPrerequisites),
      input.careerRelevance,
      input.suggestedImplementation,
      input.recommendedAction,
      JSON.stringify(input.verifiedFacts),
      JSON.stringify(input.aiAnalysis),
    ],
  );
  return rows[0] ?? null;
}

export async function listDiscoveredItems(filters: {
  userId: string;
  minScore: number;
  tier?: string;
  category?: string;
  search?: string;
  limit: number;
}) {
  const conditions: string[] = ['di.user_id = $1', 'di.is_archived = false', 'di.relevance_score >= $2'];
  const params: unknown[] = [filters.userId, filters.minScore];
  let idx = 3;

  if (filters.tier) {
    conditions.push(`di.score_tier = $${idx}`);
    params.push(filters.tier);
    idx += 1;
  }
  if (filters.category) {
    conditions.push(`di.category = $${idx}`);
    params.push(filters.category);
    idx += 1;
  }
  if (filters.search) {
    conditions.push(`(di.title ILIKE $${idx} OR di.description ILIKE $${idx})`);
    params.push(`%${filters.search}%`);
    idx += 1;
  }

  params.push(filters.limit);
  const { rows } = await pool.query(
    `
    SELECT di.*, sr.source_key, sr.name AS source_name
    FROM discovered_items di
    JOIN source_registry sr ON sr.id = di.source_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY di.relevance_score DESC, di.published_at DESC NULLS LAST, di.created_at DESC
    LIMIT $${idx}
    `,
    params,
  );
  return rows;
}

export async function listRecentDiscoveriesSince(userId: string, sinceHours = 24, minScore = 70) {
  const { rows } = await pool.query(
    `
    SELECT di.*, sr.name AS source_name
    FROM discovered_items di
    JOIN source_registry sr ON sr.id = di.source_id
    WHERE di.user_id = $1
      AND di.created_at >= now() - ($2 || ' hours')::interval
      AND di.relevance_score >= $3
    ORDER BY di.relevance_score DESC, di.created_at DESC
    LIMIT 15
    `,
    [userId, String(sinceHours), minScore],
  );
  return rows;
}

export async function addMonitoredRepo(userId: string, fullName: string, category: string, priority = 85) {
  const { rows } = await pool.query(
    `
    INSERT INTO monitored_repositories (user_id, full_name, html_url, category, priority)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (user_id, full_name) DO UPDATE SET is_active = true, category = EXCLUDED.category, priority = EXCLUDED.priority
    RETURNING *
    `,
    [userId, fullName, `https://github.com/${fullName}`, category, priority],
  );
  return rows[0];
}
