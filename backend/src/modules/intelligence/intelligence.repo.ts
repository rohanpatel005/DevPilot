import { pool } from '../../lib/db/pool.js';
import type { SynthesizedRecommendation } from './intelligence.schemas.js';

export async function upsertRecommendation(userId: string, rec: SynthesizedRecommendation) {
  const { rows } = await pool.query(
    `
    INSERT INTO recommendations (
      user_id, dedupe_key, title, why_this_matters, career_requirement,
      what_to_learn, what_to_implement, estimated_effort_hours, expected_outcome,
      priority_score, evidence_sources
    )
    VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11::jsonb)
    ON CONFLICT (user_id, dedupe_key) DO UPDATE SET
      priority_score = GREATEST(recommendations.priority_score, EXCLUDED.priority_score),
      evidence_sources = EXCLUDED.evidence_sources,
      why_this_matters = EXCLUDED.why_this_matters
    RETURNING *
    `,
    [
      userId,
      rec.dedupe_key,
      rec.title,
      rec.why_this_matters,
      rec.career_requirement,
      JSON.stringify(rec.what_to_learn),
      rec.what_to_implement,
      rec.estimated_effort_hours,
      rec.expected_outcome,
      rec.priority_score,
      JSON.stringify(rec.evidence_sources),
    ],
  );
  return rows[0];
}

export async function listRecommendations(userId: string, status?: string) {
  const params: unknown[] = [userId];
  let where = 'WHERE user_id = $1';
  if (status) {
    where += ' AND status = $2';
    params.push(status);
  }
  const { rows } = await pool.query(
    `
    SELECT *
    FROM recommendations
    ${where}
    ORDER BY
      CASE status WHEN 'in_progress' THEN 1 WHEN 'accepted' THEN 2 WHEN 'pending' THEN 3 ELSE 4 END,
      priority_score DESC,
      created_at DESC
    `,
    params,
  );
  return rows;
}

export async function updateRecommendationStatus(
  userId: string,
  id: string,
  status: 'pending' | 'accepted' | 'in_progress' | 'completed' | 'dismissed',
) {
  const { rows } = await pool.query(
    `UPDATE recommendations SET status = $3 WHERE user_id = $1 AND id = $2 RETURNING *`,
    [userId, id, status],
  );
  return rows[0] ?? null;
}
