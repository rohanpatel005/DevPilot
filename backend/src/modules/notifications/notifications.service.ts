import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import * as devIntelRepo from '../devintel/devintel.repo.js';
import {
  buildEveningReportPayload,
  buildMorningReportPayload,
} from '../intelligence/intelligence.service.js';
import * as oppRepo from '../opportunities/opportunities.repo.js';
import * as perfRepo from '../performance/performance.repo.js';
import { getIstDateString } from '../performance/performance.service.js';
import { getFullProfileContext } from '../profile/profile.service.js';
import { sendEmail, sendWhatsApp } from './notifications.channels.js';
import * as repo from './notifications.repo.js';
import {
  renderEveningReportHtml,
  renderEveningReportWhatsApp,
  renderMorningReportHtml,
  renderMorningReportWhatsApp,
} from './notifications.templates.js';

async function deliverWithTracking(params: {
  userId: string;
  dedupeKey: string;
  channel: 'email' | 'whatsapp';
  notificationType: 'morning_report' | 'evening_report' | 'event_alert' | 'weekly_report';
  recipient: string;
  subject?: string;
  htmlOrText: string;
  payload: Record<string, unknown>;
}) {
  if (await repo.notificationExists(params.dedupeKey)) {
    return { skippedDuplicate: true };
  }

  try {
    const res =
      params.channel === 'email'
        ? await sendEmail(params.recipient, params.subject ?? 'DevPilot AI Update', params.htmlOrText)
        : await sendWhatsApp(params.recipient, params.htmlOrText);

    const log = await repo.createOrUpdateNotificationLog({
      userId: params.userId,
      dedupeKey: params.dedupeKey,
      channel: params.channel,
      notificationType: params.notificationType,
      recipient: params.recipient || 'unconfigured',
      subject: params.subject,
      payload: params.payload,
      status: res.status,
      providerMessageId: res.providerMessageId,
      errorMessage: res.reason,
    });
    return { log, status: res.status, reason: res.reason };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ err, channel: params.channel, dedupeKey: params.dedupeKey }, 'Notification delivery failed');
    const log = await repo.createOrUpdateNotificationLog({
      userId: params.userId,
      dedupeKey: params.dedupeKey,
      channel: params.channel,
      notificationType: params.notificationType,
      recipient: params.recipient || 'unconfigured',
      subject: params.subject,
      payload: params.payload,
      status: 'failed',
      errorMessage: message,
    });
    return { log, status: 'failed', error: message };
  }
}

export async function sendMorningReport(dateBucket = getIstDateString()) {
  const profile = await getFullProfileContext();
  const report = await buildMorningReportPayload();
  const emailRecipient = profile.notificationEmail || env.ALERT_RECIPIENT_EMAIL;
  const waRecipient = profile.notificationWhatsapp || env.ALERT_RECIPIENT_WHATSAPP;

  const [emailRes, whatsappRes] = await Promise.all([
    deliverWithTracking({
      userId: profile.userId,
      dedupeKey: `morning:${dateBucket}:email`,
      channel: 'email',
      notificationType: 'morning_report',
      recipient: emailRecipient,
      subject: `DevPilot AI — 9:00 AM Morning Brief (${dateBucket})`,
      htmlOrText: renderMorningReportHtml(report),
      payload: report as unknown as Record<string, unknown>,
    }),
    deliverWithTracking({
      userId: profile.userId,
      dedupeKey: `morning:${dateBucket}:whatsapp`,
      channel: 'whatsapp',
      notificationType: 'morning_report',
      recipient: waRecipient,
      htmlOrText: renderMorningReportWhatsApp(report),
      payload: { text: renderMorningReportWhatsApp(report) },
    }),
  ]);

  return { dateBucket, email: emailRes, whatsapp: whatsappRes };
}

export async function sendEveningReport(dateBucket = getIstDateString()) {
  const profile = await getFullProfileContext();
  const report = await buildEveningReportPayload();
  const emailRecipient = profile.notificationEmail || env.ALERT_RECIPIENT_EMAIL;
  const waRecipient = profile.notificationWhatsapp || env.ALERT_RECIPIENT_WHATSAPP;

  const [emailRes, whatsappRes] = await Promise.all([
    deliverWithTracking({
      userId: profile.userId,
      dedupeKey: `evening:${dateBucket}:email`,
      channel: 'email',
      notificationType: 'evening_report',
      recipient: emailRecipient,
      subject: `DevPilot AI — 9:00 PM Evening Review (${dateBucket})`,
      htmlOrText: renderEveningReportHtml(report),
      payload: report as unknown as Record<string, unknown>,
    }),
    deliverWithTracking({
      userId: profile.userId,
      dedupeKey: `evening:${dateBucket}:whatsapp`,
      channel: 'whatsapp',
      notificationType: 'evening_report',
      recipient: waRecipient,
      htmlOrText: renderEveningReportWhatsApp(report),
      payload: { text: renderEveningReportWhatsApp(report) },
    }),
  ]);

  return { dateBucket, email: emailRes, whatsapp: whatsappRes };
}

export async function processProactiveEventAlerts() {
  const profile = await getFullProfileContext();
  const sentToday = await repo.countEventAlertsToday(profile.userId);
  if (sentToday >= env.MAX_EVENT_ALERTS_PER_DAY) {
    return { skipped: 'rate_limit_reached', sentToday };
  }

  let remaining = env.MAX_EVENT_ALERTS_PER_DAY - sentToday;
  const emailRecipient = profile.notificationEmail || env.ALERT_RECIPIENT_EMAIL;
  const waRecipient = profile.notificationWhatsapp || env.ALERT_RECIPIENT_WHATSAPP;
  const triggered: string[] = [];

  // 1. Critical DevIntel discoveries
  const criticalTech = await devIntelRepo.listRecentDiscoveriesSince(
    profile.userId,
    12,
    env.DEVINTEL_CRITICAL_SCORE_THRESHOLD,
  );
  for (const item of criticalTech) {
    if (remaining <= 0) break;
    const key = `alert:devintel:${item.id}:whatsapp`;
    if (await repo.notificationExists(key)) continue;

    const msg = `🚨 *DevPilot Critical Discovery (${item.relevance_score}/100)*\n${item.title}\nWhy: ${item.why_it_matters}\nSource: ${item.original_url}`;
    await deliverWithTracking({
      userId: profile.userId,
      dedupeKey: key,
      channel: 'whatsapp',
      notificationType: 'event_alert',
      recipient: waRecipient,
      htmlOrText: msg,
      payload: { discoveryId: item.id, score: item.relevance_score },
    });
    await deliverWithTracking({
      userId: profile.userId,
      dedupeKey: `alert:devintel:${item.id}:email`,
      channel: 'email',
      notificationType: 'event_alert',
      recipient: emailRecipient,
      subject: `[DevPilot Alert] Critical Tech Discovery: ${item.title}`,
      htmlOrText: `<p><strong>Score:</strong> ${item.relevance_score}/100</p><p>${item.why_it_matters}</p><p><a href="${item.original_url}">View Original Source</a></p>`,
      payload: { discoveryId: item.id },
    });
    triggered.push(`devintel:${item.id}`);
    remaining -= 1;
  }

  // 2. High-match FDE / AI opportunities
  const hotOpps = await oppRepo.listRecentHighMatchOpportunities(
    profile.userId,
    12,
    env.OPPORTUNITY_ALERT_SCORE_THRESHOLD,
  );
  for (const opp of hotOpps) {
    if (remaining <= 0) break;
    const key = `alert:opp:${opp.id}:whatsapp`;
    if (await repo.notificationExists(key)) continue;

    const msg = `🎯 *DevPilot High-Match Opportunity (${opp.match_score}%)*\n${opp.title} at ${opp.company_name} (${opp.location})\nLink: ${opp.original_url}`;
    await deliverWithTracking({
      userId: profile.userId,
      dedupeKey: key,
      channel: 'whatsapp',
      notificationType: 'event_alert',
      recipient: waRecipient,
      htmlOrText: msg,
      payload: { opportunityId: opp.id, score: opp.match_score },
    });
    triggered.push(`opp:${opp.id}`);
    remaining -= 1;
  }

  // 3. Overdue / repeatedly postponed learning tasks
  const overdueTasks = await perfRepo.listOverdueOrPostponedTasks(profile.userId);
  const todayBucket = getIstDateString();
  if (overdueTasks.length > 0 && remaining > 0) {
    const key = `alert:overdue:${todayBucket}:whatsapp`;
    if (!(await repo.notificationExists(key))) {
      const top = overdueTasks[0];
      const msg = `⏰ *DevPilot Task Alert*: "${top.title}" is overdue / postponed ${top.postpone_count}x. Open dashboard to reschedule or complete.`;
      await deliverWithTracking({
        userId: profile.userId,
        dedupeKey: key,
        channel: 'whatsapp',
        notificationType: 'event_alert',
        recipient: waRecipient,
        htmlOrText: msg,
        payload: { taskId: top.id },
      });
      triggered.push(`overdue:${top.id}`);
    }
  }

  return { triggeredCount: triggered.length, triggered };
}

export async function retryFailedDeliveries() {
  const profile = await getFullProfileContext();
  const failed = await repo.listFailedNotifications(profile.userId);
  let retried = 0;

  for (const row of failed) {
    try {
      if (row.channel === 'email') {
        const html = typeof row.payload?.html === 'string' ? row.payload.html : JSON.stringify(row.payload);
        const res = await sendEmail(row.recipient, row.subject ?? 'DevPilot AI Report', html);
        await repo.createOrUpdateNotificationLog({
          userId: profile.userId,
          dedupeKey: row.dedupe_key,
          channel: 'email',
          notificationType: row.notification_type,
          recipient: row.recipient,
          subject: row.subject ?? undefined,
          payload: row.payload,
          status: res.status,
          providerMessageId: res.providerMessageId,
          errorMessage: res.reason,
        });
      } else if (row.channel === 'whatsapp') {
        const text = typeof row.payload?.text === 'string' ? row.payload.text : JSON.stringify(row.payload);
        const res = await sendWhatsApp(row.recipient, text);
        await repo.createOrUpdateNotificationLog({
          userId: profile.userId,
          dedupeKey: row.dedupe_key,
          channel: 'whatsapp',
          notificationType: row.notification_type,
          recipient: row.recipient,
          payload: row.payload,
          status: res.status,
          providerMessageId: res.providerMessageId,
          errorMessage: res.reason,
        });
      }
      retried += 1;
    } catch (err) {
      logger.warn({ err, id: row.id }, 'Retry notification failed');
    }
  }

  return { retriedCount: retried };
}

export async function getNotificationsHistory(limit = 50) {
  const profile = await getFullProfileContext();
  return repo.listNotificationLogs(profile.userId, limit);
}
