import { pool } from '../../lib/db/pool.js';

export async function notificationExists(dedupeKey: string): Promise<boolean> {
  const { rows } = await pool.query<{ exists: boolean }>(
    'SELECT EXISTS(SELECT 1 FROM notification_logs WHERE dedupe_key = $1) AS exists',
    [dedupeKey],
  );
  return Boolean(rows[0]?.exists);
}

export async function countEventAlertsToday(userId: string): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(
    `
    SELECT COUNT(*)::int AS count
    FROM notification_logs
    WHERE user_id = $1
      AND notification_type = 'event_alert'
      AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date
    `,
    [userId],
  );
  return rows[0]?.count ?? 0;
}

export async function createOrUpdateNotificationLog(input: {
  userId: string;
  dedupeKey: string;
  channel: 'email' | 'whatsapp' | 'telegram';
  notificationType: 'morning_report' | 'evening_report' | 'event_alert' | 'weekly_report';
  recipient: string;
  subject?: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'sent' | 'failed' | 'skipped_unconfigured';
  providerMessageId?: string;
  errorMessage?: string;
}) {
  const { rows } = await pool.query(
    `
    INSERT INTO notification_logs (
      user_id, dedupe_key, channel, notification_type, recipient, subject,
      payload, status, attempt_count, provider_message_id, error_message, sent_at
    )
    VALUES (
      $1, $2, $3, $4, $5, $6,
      $7::jsonb, $8, 1, $9, $10, CASE WHEN $8 = 'sent' THEN now() ELSE NULL END
    )
    ON CONFLICT (dedupe_key) DO UPDATE SET
      status = EXCLUDED.status,
      attempt_count = notification_logs.attempt_count + 1,
      provider_message_id = COALESCE(EXCLUDED.provider_message_id, notification_logs.provider_message_id),
      error_message = EXCLUDED.error_message,
      sent_at = CASE WHEN EXCLUDED.status = 'sent' THEN now() ELSE notification_logs.sent_at END
    RETURNING *
    `,
    [
      input.userId,
      input.dedupeKey,
      input.channel,
      input.notificationType,
      input.recipient,
      input.subject ?? null,
      JSON.stringify(input.payload),
      input.status,
      input.providerMessageId ?? null,
      input.errorMessage ?? null,
    ],
  );
  return rows[0];
}

export async function listNotificationLogs(userId: string, limit = 50) {
  const { rows } = await pool.query(
    `
    SELECT *
    FROM notification_logs
    WHERE user_id = $1
    ORDER BY created_at DESC
    LIMIT $2
    `,
    [userId, limit],
  );
  return rows;
}

export async function listFailedNotifications(userId: string) {
  const { rows } = await pool.query(
    `
    SELECT *
    FROM notification_logs
    WHERE user_id = $1 AND status = 'failed' AND attempt_count < 5
    ORDER BY created_at ASC
    `,
    [userId],
  );
  return rows;
}
