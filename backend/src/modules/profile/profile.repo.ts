import { pool } from '../../lib/db/pool.js';
import { slugifySkill } from '../../lib/db/seed.js';
import type {
  CreateLearningGoalInput,
  UpdateLearningGoalInput,
  UpdateProfileInput,
  UpsertUserSkillInput,
} from './profile.schemas.js';

export interface UserProfileRow {
  id: string;
  email: string;
  full_name: string;
  career_objective: string;
  weekday_hours: string;
  weekend_hours: string;
  other_objectives: string[];
  preferred_locations: string[];
  github_username: string | null;
  notification_email: string | null;
  notification_whatsapp: string | null;
  timezone: string;
  created_at: Date;
  updated_at: Date;
}

export async function getPrimaryProfile(): Promise<UserProfileRow | null> {
  const { rows } = await pool.query<UserProfileRow>(
    'SELECT * FROM user_profiles ORDER BY created_at ASC LIMIT 1',
  );
  return rows[0] ?? null;
}

export async function updateProfileById(
  userId: string,
  input: UpdateProfileInput,
): Promise<UserProfileRow | null> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  const pushField = (col: string, val: unknown, isJson = false) => {
    if (val === undefined) return;
    fields.push(`${col} = $${idx}${isJson ? '::jsonb' : ''}`);
    values.push(isJson ? JSON.stringify(val) : val);
    idx += 1;
  };

  pushField('full_name', input.full_name);
  pushField('career_objective', input.career_objective);
  pushField('weekday_hours', input.weekday_hours);
  pushField('weekend_hours', input.weekend_hours);
  pushField('other_objectives', input.other_objectives, true);
  pushField('preferred_locations', input.preferred_locations, true);
  pushField('github_username', input.github_username);
  pushField('notification_email', input.notification_email);
  pushField('notification_whatsapp', input.notification_whatsapp);
  pushField('timezone', input.timezone);

  if (fields.length === 0) return getPrimaryProfile();

  values.push(userId);
  const { rows } = await pool.query<UserProfileRow>(
    `UPDATE user_profiles SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values,
  );
  return rows[0] ?? null;
}

export async function getUserSkills(userId: string) {
  const { rows } = await pool.query(
    `
    SELECT us.id, s.id AS skill_id, s.slug, s.name, s.category,
           us.proficiency, us.status, us.source_reference
    FROM user_skills us
    JOIN skills s ON s.id = us.skill_id
    WHERE us.user_id = $1
    ORDER BY us.status ASC, s.name ASC
    `,
    [userId],
  );
  return rows;
}

export async function upsertUserSkill(userId: string, input: UpsertUserSkillInput) {
  const slug = slugifySkill(input.name);
  const { rows: skillRows } = await pool.query<{ id: string }>(
    `
    INSERT INTO skills (slug, name, category)
    VALUES ($1, $2, $3)
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category
    RETURNING id
    `,
    [slug, input.name, input.category],
  );
  const skillId = skillRows[0].id;

  const { rows } = await pool.query(
    `
    INSERT INTO user_skills (user_id, skill_id, proficiency, status, source_reference)
    VALUES ($1, $2, $3, $4, 'dashboard')
    ON CONFLICT (user_id, skill_id) DO UPDATE SET
      proficiency = EXCLUDED.proficiency,
      status = EXCLUDED.status
    RETURNING *
    `,
    [userId, skillId, input.proficiency, input.status],
  );
  return rows[0];
}

export async function deleteUserSkill(userId: string, skillId: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    'DELETE FROM user_skills WHERE user_id = $1 AND skill_id = $2',
    [userId, skillId],
  );
  return (rowCount ?? 0) > 0;
}

export async function getLearningGoals(userId: string) {
  const { rows } = await pool.query(
    `
    SELECT lg.*, s.name AS skill_name, s.slug AS skill_slug
    FROM learning_goals lg
    LEFT JOIN skills s ON s.id = lg.skill_id
    WHERE lg.user_id = $1
    ORDER BY lg.priority DESC, lg.created_at ASC
    `,
    [userId],
  );
  return rows;
}

export async function createLearningGoal(userId: string, input: CreateLearningGoalInput) {
  const slug = slugifySkill(input.title);
  const { rows: skillRows } = await pool.query<{ id: string }>(
    `
    INSERT INTO skills (slug, name, category)
    VALUES ($1, $2, $3)
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
    RETURNING id
    `,
    [slug, input.title, input.category],
  );

  const { rows } = await pool.query(
    `
    INSERT INTO learning_goals (user_id, skill_id, title, description, category, priority, status, target_date)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *
    `,
    [
      userId,
      skillRows[0].id,
      input.title,
      input.description ?? null,
      input.category,
      input.priority,
      input.status,
      input.target_date ?? null,
    ],
  );
  return rows[0];
}

export async function updateLearningGoal(
  userId: string,
  goalId: string,
  input: UpdateLearningGoalInput,
) {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  for (const [key, val] of Object.entries(input)) {
    if (val === undefined) continue;
    fields.push(`${key} = $${idx}`);
    values.push(val);
    idx += 1;
  }

  if (fields.length === 0) return null;
  values.push(userId, goalId);

  const { rows } = await pool.query(
    `UPDATE learning_goals SET ${fields.join(', ')} WHERE user_id = $${idx} AND id = $${idx + 1} RETURNING *`,
    values,
  );
  return rows[0] ?? null;
}
