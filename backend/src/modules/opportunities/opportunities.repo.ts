import { pool } from '../../lib/db/pool.js';
import { slugifySkill } from '../../lib/db/seed.js';
import { withTransaction } from '../../lib/db/tx.js';
import type { ScoreBreakdown } from './opportunities.schemas.js';

function normalizeCompanyName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'unknown';
}

export async function opportunityExists(sourceId: string, externalId: string): Promise<boolean> {
  const { rows } = await pool.query<{ exists: boolean }>(
    'SELECT EXISTS(SELECT 1 FROM opportunities WHERE source_id = $1 AND external_id = $2) AS exists',
    [sourceId, externalId],
  );
  return Boolean(rows[0]?.exists);
}

export async function upsertCompanyAndOpportunity(input: {
  sourceId: string;
  userId: string;
  externalId: string;
  companyName: string;
  companyWebsite?: string;
  problemsSolved: string;
  aiCapabilities: string[];
  techStack: string[];
  title: string;
  roleType: string;
  location: string;
  isRemote: boolean;
  experienceRequired: string;
  originalUrl: string;
  description: string;
  postedAt: string | null;
  matchScore: number;
  scoreBreakdown: ScoreBreakdown;
  skillGaps: string[];
  recommendation: 'strong_pursue' | 'pursue' | 'stretch' | 'skip';
  rationale: string;
  requiredSkills: string[];
  preferredSkills: string[];
}) {
  return withTransaction(async (client) => {
    const normalizedName = normalizeCompanyName(input.companyName);
    const { rows: companyRows } = await client.query<{ id: string }>(
      `
      INSERT INTO companies (
        normalized_name, name, website_url, tech_stack, ai_capabilities, problems_solved, last_intel_at
      )
      VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, now())
      ON CONFLICT (normalized_name) DO UPDATE SET
        tech_stack = EXCLUDED.tech_stack,
        ai_capabilities = EXCLUDED.ai_capabilities,
        problems_solved = EXCLUDED.problems_solved,
        last_intel_at = now()
      RETURNING id
      `,
      [
        normalizedName,
        input.companyName,
        input.companyWebsite ?? null,
        JSON.stringify(input.techStack),
        JSON.stringify(input.aiCapabilities),
        input.problemsSolved,
      ],
    );
    const companyId = companyRows[0].id;

    const { rows: oppRows } = await client.query(
      `
      INSERT INTO opportunities (
        company_id, source_id, user_id, external_id, title, role_type, location, is_remote,
        experience_required, original_url, description, posted_at, match_score,
        score_breakdown, skill_gaps, recommendation, rationale
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12::timestamptz, $13,
        $14::jsonb, $15::jsonb, $16, $17
      )
      ON CONFLICT (source_id, external_id) DO NOTHING
      RETURNING *
      `,
      [
        companyId,
        input.sourceId,
        input.userId,
        input.externalId,
        input.title,
        input.roleType,
        input.location,
        input.isRemote,
        input.experienceRequired,
        input.originalUrl,
        input.description,
        input.postedAt,
        input.matchScore,
        JSON.stringify(input.scoreBreakdown),
        JSON.stringify(input.skillGaps),
        input.recommendation,
        input.rationale,
      ],
    );

    const opportunity = oppRows[0];
    if (!opportunity) return null;

    const linkSkills = async (names: string[], reqType: 'required' | 'preferred') => {
      for (const name of names) {
        const slug = slugifySkill(name);
        if (!slug) continue;
        const { rows: skillRows } = await client.query<{ id: string }>(
          `
          INSERT INTO skills (slug, name, category, demand_count)
          VALUES ($1, $2, 'market_demand', 1)
          ON CONFLICT (slug) DO UPDATE SET demand_count = skills.demand_count + 1
          RETURNING id
          `,
          [slug, name.trim()],
        );
        await client.query(
          `
          INSERT INTO opportunity_skills (opportunity_id, skill_id, requirement_type)
          VALUES ($1, $2, $3)
          ON CONFLICT (opportunity_id, skill_id) DO NOTHING
          `,
          [opportunity.id, skillRows[0].id, reqType],
        );
      }
    };

    await linkSkills(input.requiredSkills, 'required');
    await linkSkills(input.preferredSkills, 'preferred');

    return opportunity;
  });
}

export async function listOpportunities(filters: {
  userId: string;
  minScore: number;
  status?: string;
  remoteOnly?: boolean;
  search?: string;
  limit: number;
}) {
  const conditions: string[] = ['o.user_id = $1', 'o.match_score >= $2'];
  const params: unknown[] = [filters.userId, filters.minScore];
  let idx = 3;

  if (filters.status) {
    conditions.push(`o.status = $${idx}`);
    params.push(filters.status);
    idx += 1;
  }
  if (filters.remoteOnly) {
    conditions.push('o.is_remote = true');
  }
  if (filters.search) {
    conditions.push(`(o.title ILIKE $${idx} OR c.name ILIKE $${idx} OR o.description ILIKE $${idx})`);
    params.push(`%${filters.search}%`);
    idx += 1;
  }

  params.push(filters.limit);
  const { rows } = await pool.query(
    `
    SELECT o.*, c.name AS company_name, c.problems_solved AS company_problems_solved,
           c.ai_capabilities AS company_ai_capabilities, sr.name AS source_name
    FROM opportunities o
    JOIN companies c ON c.id = o.company_id
    JOIN source_registry sr ON sr.id = o.source_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY o.match_score DESC, o.posted_at DESC NULLS LAST, o.created_at DESC
    LIMIT $${idx}
    `,
    params,
  );
  return rows;
}

export async function updateOpportunityStatus(
  userId: string,
  opportunityId: string,
  status: 'discovered' | 'saved' | 'preparing' | 'applied_by_user' | 'archived',
) {
  const { rows } = await pool.query(
    `
    UPDATE opportunities
    SET status = $3
    WHERE user_id = $1 AND id = $2
    RETURNING *
    `,
    [userId, opportunityId, status],
  );
  return rows[0] ?? null;
}

export async function getSkillGapReport(userId: string, limit = 20) {
  const { rows } = await pool.query(
    `
    SELECT s.id, s.slug, s.name, s.category, s.demand_count,
           COALESCE(us.status, 'missing') AS user_status,
           us.proficiency,
           COUNT(os.opportunity_id)::int AS opportunity_mentions,
           COUNT(os.opportunity_id) FILTER (WHERE os.requirement_type = 'required')::int AS required_mentions
    FROM skills s
    LEFT JOIN user_skills us ON us.skill_id = s.id AND us.user_id = $1
    LEFT JOIN opportunity_skills os ON os.skill_id = s.id
    WHERE s.demand_count > 0 OR us.status IN ('learning', 'target')
    GROUP BY s.id, s.slug, s.name, s.category, s.demand_count, us.status, us.proficiency
    ORDER BY required_mentions DESC, s.demand_count DESC
    LIMIT $2
    `,
    [userId, limit],
  );
  return rows;
}

export async function listRecentHighMatchOpportunities(userId: string, sinceHours = 24, minScore = 65) {
  const { rows } = await pool.query(
    `
    SELECT o.*, c.name AS company_name
    FROM opportunities o
    JOIN companies c ON c.id = o.company_id
    WHERE o.user_id = $1
      AND o.created_at >= now() - ($2 || ' hours')::interval
      AND o.match_score >= $3
    ORDER BY o.match_score DESC, o.created_at DESC
    LIMIT 15
    `,
    [userId, String(sinceHours), minScore],
  );
  return rows;
}
