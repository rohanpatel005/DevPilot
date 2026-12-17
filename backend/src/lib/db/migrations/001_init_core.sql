-- DevPilot AI — Core Normalized Schema (18 Tables)
-- Uses UUID primary keys, TIMESTAMPTZ, automatic updated_at triggers, FKs, and deduplication indexes.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. user_profiles
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT 'DevPilot User',
  career_objective TEXT NOT NULL,
  weekday_hours NUMERIC(4,2) NOT NULL DEFAULT 2.5,
  weekend_hours NUMERIC(4,2) NOT NULL DEFAULT 4.0,
  other_objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  preferred_locations JSONB NOT NULL DEFAULT '["Remote", "India", "Hybrid"]'::jsonb,
  github_username TEXT,
  notification_email TEXT,
  notification_whatsapp TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. skills
CREATE TABLE IF NOT EXISTS skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  demand_count INTEGER NOT NULL DEFAULT 0,
  trend_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. user_skills
CREATE TABLE IF NOT EXISTS user_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  proficiency TEXT NOT NULL DEFAULT 'intermediate' CHECK (proficiency IN ('beginner', 'intermediate', 'advanced', 'expert')),
  status TEXT NOT NULL DEFAULT 'current' CHECK (status IN ('current', 'learning', 'target')),
  source_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, skill_id)
);

-- 4. learning_goals
CREATE TABLE IF NOT EXISTS learning_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  skill_id UUID REFERENCES skills(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'ai_engineering',
  priority INTEGER NOT NULL DEFAULT 50 CHECK (priority >= 1 AND priority <= 100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'in_progress', 'completed', 'paused')),
  target_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_learning_goals_user_status ON learning_goals (user_id, status, priority DESC);

-- 16. source_registry (created before tables referencing it)
CREATE TABLE IF NOT EXISTS source_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('github', 'arxiv', 'huggingface', 'hackernews', 'rss', 'jobs_api', 'calendar', 'notion', 'manual')),
  base_url TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  poll_interval_minutes INTEGER NOT NULL DEFAULT 240,
  etag TEXT,
  last_cursor TEXT,
  last_fetched_at TIMESTAMPTZ,
  last_error TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. monitored_repositories
CREATE TABLE IF NOT EXISTS monitored_repositories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  html_url TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'agent_framework',
  priority INTEGER NOT NULL DEFAULT 80,
  last_release_tag TEXT,
  last_release_at TIMESTAMPTZ,
  stars_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, full_name)
);

-- 5. discovered_items
CREATE TABLE IF NOT EXISTS discovered_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES source_registry(id) ON DELETE CASCADE,
  user_id UUID REFERENCES user_profiles(id) ON DELETE CASCADE,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  original_url TEXT NOT NULL,
  published_at TIMESTAMPTZ,
  relevance_score INTEGER NOT NULL DEFAULT 0 CHECK (relevance_score >= 0 AND relevance_score <= 100),
  score_tier TEXT NOT NULL DEFAULT 'ignore' CHECK (score_tier IN ('critical', 'high_value', 'monitor', 'ignore')),
  why_it_matters TEXT NOT NULL DEFAULT '',
  technical_prerequisites JSONB NOT NULL DEFAULT '[]'::jsonb,
  career_relevance TEXT NOT NULL DEFAULT '',
  suggested_implementation TEXT NOT NULL DEFAULT '',
  recommended_action TEXT NOT NULL DEFAULT '',
  verified_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_analysis JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_bookmarked BOOLEAN NOT NULL DEFAULT false,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_id)
);
CREATE INDEX IF NOT EXISTS idx_discovered_items_score ON discovered_items (relevance_score DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_discovered_items_category ON discovered_items (category, created_at DESC);

-- 7. companies
CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  normalized_name TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  website_url TEXT,
  ats_provider TEXT,
  products_summary TEXT,
  tech_stack JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  problems_solved TEXT,
  last_intel_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. opportunities
CREATE TABLE IF NOT EXISTS opportunities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  source_id UUID NOT NULL REFERENCES source_registry(id) ON DELETE CASCADE,
  user_id UUID REFERENCES user_profiles(id) ON DELETE CASCADE,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  role_type TEXT NOT NULL DEFAULT 'ai_engineer',
  location TEXT NOT NULL DEFAULT 'Remote',
  is_remote BOOLEAN NOT NULL DEFAULT false,
  experience_required TEXT,
  original_url TEXT NOT NULL,
  description TEXT NOT NULL,
  posted_at TIMESTAMPTZ,
  match_score INTEGER NOT NULL DEFAULT 0 CHECK (match_score >= 0 AND match_score <= 100),
  score_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  skill_gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendation TEXT NOT NULL DEFAULT 'review' CHECK (recommendation IN ('strong_pursue', 'pursue', 'stretch', 'skip', 'review')),
  rationale TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'discovered' CHECK (status IN ('discovered', 'saved', 'preparing', 'applied_by_user', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_id)
);
CREATE INDEX IF NOT EXISTS idx_opportunities_score ON opportunities (match_score DESC, status, posted_at DESC);

-- 9. opportunity_skills
CREATE TABLE IF NOT EXISTS opportunity_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  skill_id UUID NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  requirement_type TEXT NOT NULL DEFAULT 'required' CHECK (requirement_type IN ('required', 'preferred')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (opportunity_id, skill_id)
);

-- 10. learning_tasks
CREATE TABLE IF NOT EXISTS learning_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES learning_goals(id) ON DELETE SET NULL,
  discovered_item_id UUID REFERENCES discovered_items(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  task_type TEXT NOT NULL DEFAULT 'implementation' CHECK (task_type IN ('study', 'implementation', 'project', 'interview_prep', 'gate_study', 'communication')),
  estimated_minutes INTEGER NOT NULL DEFAULT 60,
  actual_minutes INTEGER,
  priority INTEGER NOT NULL DEFAULT 50 CHECK (priority >= 1 AND priority <= 100),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'postponed', 'cancelled')),
  postpone_count INTEGER NOT NULL DEFAULT 0,
  due_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  evidence_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_learning_tasks_user_status ON learning_tasks (user_id, status, due_at);

-- 11. activity_logs
CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  source_id UUID NOT NULL REFERENCES source_registry(id) ON DELETE CASCADE,
  external_event_id TEXT NOT NULL,
  activity_type TEXT NOT NULL CHECK (activity_type IN ('github_commit', 'github_pr', 'task_completed', 'project_milestone', 'gate_study', 'learning_session', 'opportunity_pursued', 'calendar_scheduled')),
  title TEXT NOT NULL,
  is_completed_evidence BOOLEAN NOT NULL DEFAULT true,
  duration_minutes INTEGER NOT NULL DEFAULT 0,
  source_url TEXT,
  occurred_at TIMESTAMPTZ NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, source_id, external_event_id)
);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_occurred ON activity_logs (user_id, occurred_at DESC);

-- 12. daily_metrics
CREATE TABLE IF NOT EXISTS daily_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  metric_date DATE NOT NULL,
  tasks_completed INTEGER NOT NULL DEFAULT 0,
  implementations_completed INTEGER NOT NULL DEFAULT 0,
  github_contributions INTEGER NOT NULL DEFAULT 0,
  learning_minutes INTEGER NOT NULL DEFAULT 0,
  consumption_minutes INTEGER NOT NULL DEFAULT 0,
  implementation_minutes INTEGER NOT NULL DEFAULT 0,
  opportunities_discovered INTEGER NOT NULL DEFAULT 0,
  opportunities_pursued INTEGER NOT NULL DEFAULT 0,
  consistency_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, metric_date)
);

-- 13. weekly_metrics
CREATE TABLE IF NOT EXISTS weekly_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  week_start_date DATE NOT NULL,
  total_learning_hours NUMERIC(6,2) NOT NULL DEFAULT 0,
  implementation_ratio NUMERIC(5,2) NOT NULL DEFAULT 0,
  tasks_completed INTEGER NOT NULL DEFAULT 0,
  tasks_postponed INTEGER NOT NULL DEFAULT 0,
  github_contributions INTEGER NOT NULL DEFAULT 0,
  skill_gaps_closed INTEGER NOT NULL DEFAULT 0,
  consistency_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, week_start_date)
);

-- 14. weekly_reports
CREATE TABLE IF NOT EXISTS weekly_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  weekly_metric_id UUID REFERENCES weekly_metrics(id) ON DELETE SET NULL,
  week_start_date DATE NOT NULL,
  achievements JSONB NOT NULL DEFAULT '[]'::jsonb,
  weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
  unfinished_activities JSONB NOT NULL DEFAULT '[]'::jsonb,
  skills_requiring_attention JSONB NOT NULL DEFAULT '[]'::jsonb,
  projects_requiring_progress JSONB NOT NULL DEFAULT '[]'::jsonb,
  next_week_priorities JSONB NOT NULL DEFAULT '[]'::jsonb,
  comparison_summary TEXT NOT NULL DEFAULT '',
  consumption_vs_implementation_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, week_start_date)
);

-- 18. recommendations
CREATE TABLE IF NOT EXISTS recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  dedupe_key TEXT NOT NULL,
  title TEXT NOT NULL,
  why_this_matters TEXT NOT NULL,
  career_requirement TEXT NOT NULL,
  what_to_learn JSONB NOT NULL DEFAULT '[]'::jsonb,
  what_to_implement TEXT NOT NULL,
  estimated_effort_hours NUMERIC(5,2) NOT NULL DEFAULT 2.0,
  expected_outcome TEXT NOT NULL,
  priority_score INTEGER NOT NULL DEFAULT 50 CHECK (priority_score >= 1 AND priority_score <= 100),
  evidence_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'in_progress', 'completed', 'dismissed')),
  recommendation_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX IF NOT EXISTS idx_recommendations_user_status ON recommendations (user_id, status, priority_score DESC);

-- 15. notification_logs
CREATE TABLE IF NOT EXISTS notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  recommendation_id UUID REFERENCES recommendations(id) ON DELETE SET NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'whatsapp', 'telegram')),
  notification_type TEXT NOT NULL CHECK (notification_type IN ('morning_report', 'evening_report', 'event_alert', 'weekly_report')),
  recipient TEXT NOT NULL,
  subject TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'skipped_unconfigured')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  provider_message_id TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notification_logs_user_channel ON notification_logs (user_id, channel, created_at DESC);

-- 17. automation_runs
CREATE TABLE IF NOT EXISTS automation_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES source_registry(id) ON DELETE SET NULL,
  job_name TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  trigger_source TEXT NOT NULL DEFAULT 'internal_cron' CHECK (trigger_source IN ('n8n_cloud', 'internal_cron', 'manual_api')),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 1,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_name, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_automation_runs_job_status ON automation_runs (job_name, status, started_at DESC);

-- Attach updated_at triggers to all 18 tables
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'user_profiles', 'skills', 'user_skills', 'learning_goals', 'source_registry',
    'monitored_repositories', 'discovered_items', 'companies', 'opportunities',
    'opportunity_skills', 'learning_tasks', 'activity_logs', 'daily_metrics',
    'weekly_metrics', 'weekly_reports', 'recommendations', 'notification_logs',
    'automation_runs'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', tbl, tbl);
  END LOOP;
END;
$$;
