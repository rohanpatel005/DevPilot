import { pool } from '../../lib/db/pool.js';

export async function listTasks(userId: string, status?: string) {
  const params: unknown[] = [userId];
  let where = 'WHERE lt.user_id = $1';
  if (status) {
    where += ' AND lt.status = $2';
    params.push(status);
  }
  const { rows } = await pool.query(
    `
    SELECT lt.*, lg.title AS goal_title
    FROM learning_tasks lt
    LEFT JOIN learning_goals lg ON lg.id = lt.goal_id
    ${where}
    ORDER BY
      CASE lt.status WHEN 'in_progress' THEN 1 WHEN 'pending' THEN 2 WHEN 'postponed' THEN 3 ELSE 4 END,
      lt.priority DESC,
      lt.due_at ASC NULLS LAST
    `,
    params,
  );
  return rows;
}

export async function createTask(
  userId: string,
  input: {
    title: string;
    description?: string;
    goal_id?: string;
    discovered_item_id?: string;
    task_type: string;
    estimated_minutes: number;
    priority: number;
    due_at?: string;
  },
) {
  const { rows } = await pool.query(
    `
    INSERT INTO learning_tasks (
      user_id, goal_id, discovered_item_id, title, description, task_type, estimated_minutes, priority, due_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz)
    RETURNING *
    `,
    [
      userId,
      input.goal_id ?? null,
      input.discovered_item_id ?? null,
      input.title,
      input.description ?? null,
      input.task_type,
      input.estimated_minutes,
      input.priority,
      input.due_at ?? null,
    ],
  );
  return rows[0];
}

export async function completeTask(
  userId: string,
  taskId: string,
  actualMinutes?: number,
  evidenceUrl?: string,
) {
  const { rows } = await pool.query(
    `
    UPDATE learning_tasks
    SET status = 'completed',
        completed_at = now(),
        actual_minutes = COALESCE($3, estimated_minutes),
        evidence_url = COALESCE($4, evidence_url)
    WHERE user_id = $1 AND id = $2
    RETURNING *
    `,
    [userId, taskId, actualMinutes ?? null, evidenceUrl ?? null],
  );
  return rows[0] ?? null;
}

export async function postponeTask(userId: string, taskId: string, newDueAt?: string) {
  const { rows } = await pool.query(
    `
    UPDATE learning_tasks
    SET status = 'postponed',
        postpone_count = postpone_count + 1,
        due_at = COALESCE($3::timestamptz, due_at + interval '1 day', now() + interval '1 day')
    WHERE user_id = $1 AND id = $2
    RETURNING *
    `,
    [userId, taskId, newDueAt ?? null],
  );
  return rows[0] ?? null;
}

export async function insertActivityLog(input: {
  userId: string;
  sourceId: string;
  externalEventId: string;
  activityType: string;
  title: string;
  isCompletedEvidence: boolean;
  durationMinutes: number;
  sourceUrl?: string | null;
  occurredAt: string;
  metadata?: Record<string, unknown>;
}) {
  const { rows } = await pool.query(
    `
    INSERT INTO activity_logs (
      user_id, source_id, external_event_id, activity_type, title,
      is_completed_evidence, duration_minutes, source_url, occurred_at, metadata
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10::jsonb)
    ON CONFLICT (user_id, source_id, external_event_id) DO NOTHING
    RETURNING *
    `,
    [
      input.userId,
      input.sourceId,
      input.externalEventId,
      input.activityType,
      input.title,
      input.isCompletedEvidence,
      input.durationMinutes,
      input.sourceUrl ?? null,
      input.occurredAt,
      JSON.stringify(input.metadata ?? {}),
    ],
  );
  return rows[0] ?? null;
}

export async function listRecentActivities(userId: string, days = 14) {
  const { rows } = await pool.query(
    `
    SELECT al.*, sr.name AS source_name
    FROM activity_logs al
    JOIN source_registry sr ON sr.id = al.source_id
    WHERE al.user_id = $1
      AND al.occurred_at >= now() - ($2 || ' days')::interval
    ORDER BY al.occurred_at DESC
    `,
    [userId, String(days)],
  );
  return rows;
}

export async function upsertDailyMetric(userId: string, metricDate: string) {
  const { rows: agg } = await pool.query<{
    tasks_completed: number;
    implementations_completed: number;
    github_contributions: number;
    learning_minutes: number;
    consumption_minutes: number;
    implementation_minutes: number;
    opportunities_pursued: number;
  }>(
    `
    SELECT
      COUNT(*) FILTER (WHERE is_completed_evidence AND activity_type = 'task_completed')::int AS tasks_completed,
      COUNT(*) FILTER (WHERE is_completed_evidence AND activity_type IN ('project_milestone', 'github_pr'))::int AS implementations_completed,
      COUNT(*) FILTER (WHERE is_completed_evidence AND activity_type IN ('github_commit', 'github_pr'))::int AS github_contributions,
      COALESCE(SUM(duration_minutes) FILTER (WHERE is_completed_evidence), 0)::int AS learning_minutes,
      COALESCE(SUM(duration_minutes) FILTER (WHERE is_completed_evidence AND activity_type IN ('learning_session', 'gate_study')), 0)::int AS consumption_minutes,
      COALESCE(SUM(duration_minutes) FILTER (WHERE is_completed_evidence AND activity_type IN ('task_completed', 'project_milestone', 'github_commit', 'github_pr')), 0)::int AS implementation_minutes,
      COUNT(*) FILTER (WHERE is_completed_evidence AND activity_type = 'opportunity_pursued')::int AS opportunities_pursued
    FROM activity_logs
    WHERE user_id = $1
      AND (occurred_at AT TIME ZONE 'Asia/Kolkata')::date = $2::date
    `,
    [userId, metricDate],
  );

  const { rows: oppRows } = await pool.query<{ count: number }>(
    `
    SELECT COUNT(*)::int AS count
    FROM opportunities
    WHERE user_id = $1 AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = $2::date
    `,
    [userId, metricDate],
  );

  const a = agg[0];
  const oppsDiscovered = oppRows[0]?.count ?? 0;
  const consistencyScore = Math.min(
    100,
    Math.round((a.learning_minutes / 90) * 60 + a.tasks_completed * 20 + a.github_contributions * 10),
  );

  const { rows } = await pool.query(
    `
    INSERT INTO daily_metrics (
      user_id, metric_date, tasks_completed, implementations_completed, github_contributions,
      learning_minutes, consumption_minutes, implementation_minutes,
      opportunities_discovered, opportunities_pursued, consistency_score
    )
    VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    ON CONFLICT (user_id, metric_date) DO UPDATE SET
      tasks_completed = EXCLUDED.tasks_completed,
      implementations_completed = EXCLUDED.implementations_completed,
      github_contributions = EXCLUDED.github_contributions,
      learning_minutes = EXCLUDED.learning_minutes,
      consumption_minutes = EXCLUDED.consumption_minutes,
      implementation_minutes = EXCLUDED.implementation_minutes,
      opportunities_discovered = EXCLUDED.opportunities_discovered,
      opportunities_pursued = EXCLUDED.opportunities_pursued,
      consistency_score = EXCLUDED.consistency_score
    RETURNING *
    `,
    [
      userId,
      metricDate,
      a.tasks_completed,
      a.implementations_completed,
      a.github_contributions,
      a.learning_minutes,
      a.consumption_minutes,
      a.implementation_minutes,
      oppsDiscovered,
      a.opportunities_pursued,
      consistencyScore,
    ],
  );

  return rows[0];
}

export async function listDailyMetrics(userId: string, days = 14) {
  const { rows } = await pool.query(
    `
    SELECT *
    FROM daily_metrics
    WHERE user_id = $1
      AND metric_date >= CURRENT_DATE - ($2 || ' days')::interval
    ORDER BY metric_date ASC
    `,
    [userId, String(days)],
  );
  return rows;
}

export async function listWeeklyReports(userId: string, limit = 8) {
  const { rows } = await pool.query(
    `
    SELECT wr.*, wm.total_learning_hours, wm.implementation_ratio, wm.tasks_completed,
           wm.tasks_postponed, wm.github_contributions, wm.consistency_score
    FROM weekly_reports wr
    LEFT JOIN weekly_metrics wm ON wm.id = wr.weekly_metric_id
    WHERE wr.user_id = $1
    ORDER BY wr.week_start_date DESC
    LIMIT $2
    `,
    [userId, limit],
  );
  return rows;
}

export async function listOverdueOrPostponedTasks(userId: string) {
  const { rows } = await pool.query(
    `
    SELECT *
    FROM learning_tasks
    WHERE user_id = $1
      AND status IN ('pending', 'in_progress', 'postponed')
      AND (due_at < now() OR postpone_count >= 2)
    ORDER BY postpone_count DESC, due_at ASC NULLS LAST
    `,
    [userId],
  );
  return rows;
}

export async function saveWeeklyMetricsAndReport(input: {
  userId: string;
  weekStartDate: string;
  totalLearningHours: number;
  implementationRatio: number;
  tasksCompleted: number;
  tasksPostponed: number;
  githubContributions: number;
  consistencyScore: number;
  achievements: string[];
  weaknesses: string[];
  unfinishedActivities: string[];
  skillsRequiringAttention: string[];
  projectsRequiringProgress: string[];
  nextWeekPriorities: string[];
  comparisonSummary: string;
  consumptionVsImplementationNote: string;
}) {
  const { rows: wmRows } = await pool.query<{ id: string }>(
    `
    INSERT INTO weekly_metrics (
      user_id, week_start_date, total_learning_hours, implementation_ratio,
      tasks_completed, tasks_postponed, github_contributions, consistency_score
    )
    VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8)
    ON CONFLICT (user_id, week_start_date) DO UPDATE SET
      total_learning_hours = EXCLUDED.total_learning_hours,
      implementation_ratio = EXCLUDED.implementation_ratio,
      tasks_completed = EXCLUDED.tasks_completed,
      tasks_postponed = EXCLUDED.tasks_postponed,
      github_contributions = EXCLUDED.github_contributions,
      consistency_score = EXCLUDED.consistency_score
    RETURNING id
    `,
    [
      input.userId,
      input.weekStartDate,
      input.totalLearningHours,
      input.implementationRatio,
      input.tasksCompleted,
      input.tasksPostponed,
      input.githubContributions,
      input.consistencyScore,
    ],
  );

  const { rows: wrRows } = await pool.query(
    `
    INSERT INTO weekly_reports (
      user_id, weekly_metric_id, week_start_date, achievements, weaknesses,
      unfinished_activities, skills_requiring_attention, projects_requiring_progress,
      next_week_priorities, comparison_summary, consumption_vs_implementation_note
    )
    VALUES ($1, $2, $3::date, $4::jsonb, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10, $11)
    ON CONFLICT (user_id, week_start_date) DO UPDATE SET
      achievements = EXCLUDED.achievements,
      weaknesses = EXCLUDED.weaknesses,
      unfinished_activities = EXCLUDED.unfinished_activities,
      skills_requiring_attention = EXCLUDED.skills_requiring_attention,
      projects_requiring_progress = EXCLUDED.projects_requiring_progress,
      next_week_priorities = EXCLUDED.next_week_priorities,
      comparison_summary = EXCLUDED.comparison_summary,
      consumption_vs_implementation_note = EXCLUDED.consumption_vs_implementation_note
    RETURNING *
    `,
    [
      input.userId,
      wmRows[0].id,
      input.weekStartDate,
      JSON.stringify(input.achievements),
      JSON.stringify(input.weaknesses),
      JSON.stringify(input.unfinishedActivities),
      JSON.stringify(input.skillsRequiringAttention),
      JSON.stringify(input.projectsRequiringProgress),
      JSON.stringify(input.nextWeekPriorities),
      input.comparisonSummary,
      input.consumptionVsImplementationNote,
    ],
  );

  return wrRows[0];
}
