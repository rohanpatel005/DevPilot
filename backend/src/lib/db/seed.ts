import { fileURLToPath } from 'node:url';
import { pool, closePool } from './pool.js';
import { withTransaction } from './tx.js';
import { env } from '../../config/env.js';
import { logger } from '../logger.js';

export function slugifySkill(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const INITIAL_CURRENT_SKILLS = [
  { name: 'JavaScript', category: 'language' },
  { name: 'TypeScript', category: 'language' },
  { name: 'Node.js', category: 'backend' },
  { name: 'Express.js', category: 'backend' },
  { name: 'NestJS', category: 'backend' },
  { name: 'PostgreSQL', category: 'database' },
  { name: 'Python', category: 'language' },
  { name: 'Pandas', category: 'data' },
  { name: 'NumPy', category: 'data' },
  { name: 'Matplotlib', category: 'data' },
  { name: 'Seaborn', category: 'data' },
  { name: 'Docker', category: 'infrastructure' },
  { name: 'Git', category: 'tooling' },
  { name: 'GitHub', category: 'tooling' },
  { name: 'Prompt Engineering', category: 'ai_engineering' },
];

const INITIAL_LEARNING_OBJECTIVES = [
  { title: 'Large Language Models', category: 'ai_core', priority: 95 },
  { title: 'LLM Architecture', category: 'ai_core', priority: 85 },
  { title: 'RAG Systems', category: 'ai_engineering', priority: 95 },
  { title: 'AI Agents', category: 'ai_engineering', priority: 98 },
  { title: 'Agentic Workflows', category: 'ai_engineering', priority: 95 },
  { title: 'Function Calling', category: 'ai_engineering', priority: 90 },
  { title: 'MCP', category: 'ai_engineering', priority: 92 },
  { title: 'Vector Databases', category: 'database', priority: 88 },
  { title: 'Embeddings', category: 'ai_engineering', priority: 88 },
  { title: 'AI Application Development', category: 'ai_engineering', priority: 96 },
  { title: 'System Design', category: 'architecture', priority: 90 },
  { title: 'Distributed Systems', category: 'architecture', priority: 85 },
  { title: 'Cloud Infrastructure', category: 'infrastructure', priority: 82 },
  { title: 'Production AI Deployment', category: 'ai_engineering', priority: 95 },
];

const INITIAL_SOURCES = [
  {
    source_key: 'github-trending-ai',
    name: 'GitHub AI & Agent Repositories',
    source_type: 'github',
    base_url: 'https://api.github.com/search/repositories',
    poll_interval_minutes: 240,
  },
  {
    source_key: 'github-releases',
    name: 'GitHub Monitored Repository Releases',
    source_type: 'github',
    base_url: 'https://api.github.com/repos',
    poll_interval_minutes: 240,
  },
  {
    source_key: 'huggingface-papers',
    name: 'Hugging Face Daily Papers',
    source_type: 'huggingface',
    base_url: 'https://huggingface.co/api/daily_papers',
    poll_interval_minutes: 360,
  },
  {
    source_key: 'arxiv-ai',
    name: 'arXiv AI/CL/LG Research Feed',
    source_type: 'arxiv',
    base_url: 'https://export.arxiv.org/api/query',
    poll_interval_minutes: 360,
  },
  {
    source_key: 'hackernews-top',
    name: 'Hacker News AI & Engineering',
    source_type: 'hackernews',
    base_url: 'https://hacker-news.firebaseio.com/v0',
    poll_interval_minutes: 240,
  },
  {
    source_key: 'remotive-jobs',
    name: 'Remotive Software & AI Jobs API',
    source_type: 'jobs_api',
    base_url: 'https://remotive.com/api/remote-jobs',
    poll_interval_minutes: 360,
  },
  {
    source_key: 'arbeitnow-jobs',
    name: 'Arbeitnow Tech Jobs API',
    source_type: 'jobs_api',
    base_url: 'https://www.arbeitnow.com/api/job-board-api',
    poll_interval_minutes: 360,
  },
  {
    source_key: 'hn-who-is-hiring',
    name: 'HN Who Is Hiring / YC Startups',
    source_type: 'jobs_api',
    base_url: 'https://hn.algolia.com/api/v1',
    poll_interval_minutes: 360,
  },
  {
    source_key: 'github-activity',
    name: 'User GitHub Activity',
    source_type: 'github',
    base_url: 'https://api.github.com/users',
    poll_interval_minutes: 120,
  },
  {
    source_key: 'devpilot-tasks',
    name: 'DevPilot Internal Learning Tasks',
    source_type: 'manual',
    base_url: 'internal://tasks',
    poll_interval_minutes: 60,
  },
  {
    source_key: 'google-calendar',
    name: 'Google Calendar',
    source_type: 'calendar',
    base_url: 'https://www.googleapis.com/calendar/v3',
    poll_interval_minutes: 240,
  },
];

const INITIAL_MONITORED_REPOS = [
  { full_name: 'langchain-ai/langgraph', category: 'agent_framework', priority: 98 },
  { full_name: 'langchain-ai/langchain', category: 'agent_framework', priority: 95 },
  { full_name: 'run-llama/llama_index', category: 'rag_framework', priority: 92 },
  { full_name: 'modelcontextprotocol/servers', category: 'mcp_ecosystem', priority: 95 },
  { full_name: 'modelcontextprotocol/typescript-sdk', category: 'mcp_ecosystem', priority: 95 },
  { full_name: 'googleapis/js-genai', category: 'llm_sdk', priority: 92 },
  { full_name: 'openai/openai-node', category: 'llm_sdk', priority: 90 },
  { full_name: 'anthropics/anthropic-sdk-typescript', category: 'llm_sdk', priority: 90 },
  { full_name: 'n8n-io/n8n', category: 'automation', priority: 88 },
  { full_name: 'qdrant/qdrant', category: 'vector_database', priority: 85 },
];

export async function seedDatabase(): Promise<void> {
  await withTransaction(async (client) => {
    const email = env.ALERT_RECIPIENT_EMAIL || 'engineer@devpilot.local';
    const { rows: profileRows } = await client.query<{ id: string }>(
      `
      INSERT INTO user_profiles (
        email, full_name, career_objective, weekday_hours, weekend_hours,
        other_objectives, github_username, notification_email, notification_whatsapp, timezone
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10)
      ON CONFLICT (email) DO UPDATE SET
        updated_at = now()
      RETURNING id
      `,
      [
        email,
        'DevPilot Engineer',
        'Become a Forward Deployed Engineer (FDE).',
        2.5,
        4.0,
        JSON.stringify([
          'Improve technical communication.',
          'Improve English-speaking confidence.',
          'Build practical AI engineering projects.',
          'Prepare for FDE and AI engineering opportunities.',
        ]),
        env.GITHUB_USERNAME || null,
        env.ALERT_RECIPIENT_EMAIL || null,
        env.ALERT_RECIPIENT_WHATSAPP || null,
        env.TIMEZONE,
      ],
    );
    const userId = profileRows[0].id;

    // Seed current skills
    for (const s of INITIAL_CURRENT_SKILLS) {
      const slug = slugifySkill(s.name);
      const { rows: skillRows } = await client.query<{ id: string }>(
        `
        INSERT INTO skills (slug, name, category)
        VALUES ($1, $2, $3)
        ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
        RETURNING id
        `,
        [slug, s.name, s.category],
      );
      await client.query(
        `
        INSERT INTO user_skills (user_id, skill_id, proficiency, status, source_reference)
        VALUES ($1, $2, 'intermediate', 'current', 'initial_profile')
        ON CONFLICT (user_id, skill_id) DO NOTHING
        `,
        [userId, skillRows[0].id],
      );
    }

    // Seed learning objectives + target skills
    const existingGoals = await client.query<{ title: string }>(
      'SELECT title FROM learning_goals WHERE user_id = $1',
      [userId],
    );
    const existingGoalTitles = new Set(existingGoals.rows.map((r) => r.title));

    for (const goal of INITIAL_LEARNING_OBJECTIVES) {
      const slug = slugifySkill(goal.title);
      const { rows: skillRows } = await client.query<{ id: string }>(
        `
        INSERT INTO skills (slug, name, category)
        VALUES ($1, $2, $3)
        ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
        RETURNING id
        `,
        [slug, goal.title, goal.category],
      );
      const skillId = skillRows[0].id;

      await client.query(
        `
        INSERT INTO user_skills (user_id, skill_id, proficiency, status, source_reference)
        VALUES ($1, $2, 'beginner', 'learning', 'initial_learning_objectives')
        ON CONFLICT (user_id, skill_id) DO NOTHING
        `,
        [userId, skillId],
      );

      if (!existingGoalTitles.has(goal.title)) {
        await client.query(
          `
          INSERT INTO learning_goals (user_id, skill_id, title, category, priority, status)
          VALUES ($1, $2, $3, $4, $5, 'active')
          `,
          [userId, skillId, goal.title, goal.category, goal.priority],
        );
      }
    }

    // Seed source registry
    for (const src of INITIAL_SOURCES) {
      await client.query(
        `
        INSERT INTO source_registry (source_key, name, source_type, base_url, poll_interval_minutes)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (source_key) DO UPDATE SET
          name = EXCLUDED.name,
          base_url = EXCLUDED.base_url
        `,
        [src.source_key, src.name, src.source_type, src.base_url, src.poll_interval_minutes],
      );
    }

    // Seed monitored repositories
    for (const repo of INITIAL_MONITORED_REPOS) {
      await client.query(
        `
        INSERT INTO monitored_repositories (user_id, full_name, html_url, category, priority)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (user_id, full_name) DO NOTHING
        `,
        [userId, repo.full_name, `https://github.com/${repo.full_name}`, repo.category, repo.priority],
      );
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seedDatabase()
    .then(async () => {
      logger.info('Database seeded successfully');
      await closePool();
    })
    .catch(async (err) => {
      logger.error({ err }, 'Database seed failed');
      await closePool();
      process.exit(1);
    });
}
