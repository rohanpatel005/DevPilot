import { pool } from '../db/pool.js';
import { logger } from '../logger.js';

export type TriggerSource = 'n8n_cloud' | 'internal_cron' | 'manual_api';

export interface JobRunResult<T = Record<string, unknown>> {
  status: 'completed' | 'skipped_duplicate' | 'locked';
  runId?: string;
  summary?: T;
}

const STALE_LOCK_MINUTES = 15;

export async function runIdempotentJob<T extends Record<string, unknown>>(
  jobName: string,
  idempotencyKey: string,
  triggerSource: TriggerSource,
  fn: () => Promise<T>,
): Promise<JobRunResult<T>> {
  // 1. Try to acquire the run slot
  const inserted = await pool.query<{ id: string }>(
    `
    INSERT INTO automation_runs (job_name, idempotency_key, trigger_source, status, attempt_count)
    VALUES ($1, $2, $3, 'running', 1)
    ON CONFLICT (job_name, idempotency_key) DO NOTHING
    RETURNING id
    `,
    [jobName, idempotencyKey, triggerSource],
  );

  let runId = inserted.rows[0]?.id;

  if (!runId) {
    // Check existing run state
    const existing = await pool.query<{
      id: string;
      status: 'running' | 'completed' | 'failed';
      started_at: Date;
    }>(
      `
      SELECT id, status, started_at
      FROM automation_runs
      WHERE job_name = $1 AND idempotency_key = $2
      `,
      [jobName, idempotencyKey],
    );

    const row = existing.rows[0];
    if (!row) {
      return { status: 'locked' };
    }

    if (row.status === 'completed') {
      logger.info({ jobName, idempotencyKey }, 'Skipping already-completed idempotent job');
      return { status: 'skipped_duplicate', runId: row.id };
    }

    const ageMinutes = (Date.now() - new Date(row.started_at).getTime()) / 60_000;
    if (row.status === 'running' && ageMinutes < STALE_LOCK_MINUTES) {
      logger.warn({ jobName, idempotencyKey, ageMinutes }, 'Job is currently locked/running');
      return { status: 'locked', runId: row.id };
    }

    // Claim failed or stale run for retry
    const reclaimed = await pool.query<{ id: string }>(
      `
      UPDATE automation_runs
      SET status = 'running',
          trigger_source = $3,
          attempt_count = attempt_count + 1,
          started_at = now(),
          finished_at = NULL,
          error_message = NULL
      WHERE id = $1
        AND (status = 'failed' OR (status = 'running' AND started_at < now() - ($2 || ' minutes')::interval))
      RETURNING id
      `,
      [row.id, String(STALE_LOCK_MINUTES), triggerSource],
    );

    if (!reclaimed.rows[0]) {
      return { status: 'locked', runId: row.id };
    }
    runId = reclaimed.rows[0].id;
  }

  // 2. Execute job
  try {
    const summary = await fn();
    await pool.query(
      `
      UPDATE automation_runs
      SET status = 'completed',
          finished_at = now(),
          summary = $2::jsonb
      WHERE id = $1
      `,
      [runId, JSON.stringify(summary)],
    );
    logger.info({ jobName, idempotencyKey, runId, summary }, 'Automation job completed');
    return { status: 'completed', runId, summary };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    await pool.query(
      `
      UPDATE automation_runs
      SET status = 'failed',
          finished_at = now(),
          error_message = $2
      WHERE id = $1
      `,
      [runId, errorMessage],
    );
    logger.error({ err, jobName, idempotencyKey, runId }, 'Automation job failed');
    throw err;
  }
}

export async function listRecentRuns(limit = 50) {
  const { rows } = await pool.query(
    `
    SELECT id, job_name, idempotency_key, trigger_source, status, attempt_count,
           started_at, finished_at, summary, error_message
    FROM automation_runs
    ORDER BY started_at DESC
    LIMIT $1
    `,
    [limit],
  );
  return rows;
}
