import { Router } from 'express';
import { env } from '../../config/env.js';
import * as devIntelService from '../../modules/devintel/devintel.service.js';
import * as intelligenceService from '../../modules/intelligence/intelligence.service.js';
import * as notificationsService from '../../modules/notifications/notifications.service.js';
import * as opportunitiesService from '../../modules/opportunities/opportunities.service.js';
import * as performanceService from '../../modules/performance/performance.service.js';
import { runIdempotentJob } from './runner.js';

export const internalSchedulerRouter = Router();

internalSchedulerRouter.use((req, res, next) => {
  const token = req.header('x-internal-secret') || req.header('authorization')?.replace(/^Bearer\s+/i, '');
  const cronSecret = process.env.CRON_SECRET;
  const valid =
    Boolean(token) && (token === env.INTERNAL_API_SECRET || (Boolean(cronSecret) && token === cronSecret));
  if (!valid) {
    res.status(401).json({ error: 'Unauthorized internal automation trigger' });
    return;
  }
  next();
});

const jobHandlers: Record<string, () => Promise<Record<string, unknown>>> = {
  devintel: async () => {
    const devintel = await devIntelService.runDevIntelDiscovery();
    const alerts = await notificationsService.processProactiveEventAlerts();
    return { devintel, alerts };
  },
  opportunities: async () => {
    const opportunities = await opportunitiesService.runOpportunityRadar();
    const alerts = await notificationsService.processProactiveEventAlerts();
    return { opportunities, alerts };
  },
  performance_rollup: async () => {
    const rollup = await performanceService.runDailyPerformanceRollup();
    return { rollup };
  },
  weekly_analysis: async () => {
    const weekly = await performanceService.runWeeklyPerformanceAnalysis();
    return { weekly };
  },
  central_synthesis: async () => {
    return intelligenceService.runCentralSynthesis();
  },
  morning_report: async () => {
    await devIntelService.runDevIntelDiscovery();
    await opportunitiesService.runOpportunityRadar();
    const delivery = await notificationsService.sendMorningReport();
    return { delivery };
  },
  evening_report: async () => {
    await performanceService.runDailyPerformanceRollup();
    const delivery = await notificationsService.sendEveningReport();
    return { delivery };
  },
  event_alerts: async () => {
    return notificationsService.processProactiveEventAlerts();
  },
};

internalSchedulerRouter.post('/:jobName', async (req, res, next) => {
  try {
    const { jobName } = req.params;
    const handler = jobHandlers[jobName];
    if (!handler) {
      res.status(404).json({ error: `Unknown job: ${jobName}` });
      return;
    }

    const istDate = performanceService.getIstDateString();
    const idempotencyKey =
      req.header('x-idempotency-key') || `${jobName}:${istDate}:${new Date().getHours()}`;

    const result = await runIdempotentJob(jobName, idempotencyKey, 'n8n_cloud', handler);
    res.status(result.status === 'locked' ? 409 : 200).json(result);
  } catch (err) {
    next(err);
  }
});
