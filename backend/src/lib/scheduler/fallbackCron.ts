import cron from 'node-cron';
import * as devIntelService from '../../modules/devintel/devintel.service.js';
import * as notificationsService from '../../modules/notifications/notifications.service.js';
import * as opportunitiesService from '../../modules/opportunities/opportunities.service.js';
import * as performanceService from '../../modules/performance/performance.service.js';
import { logger } from '../logger.js';
import { runIdempotentJob } from './runner.js';

const TZ = 'Asia/Kolkata';

export function startAutonomousScheduler(): void {
  // 9:00 AM IST Daily Morning Report
  cron.schedule(
    '0 9 * * *',
    () => {
      const bucket = performanceService.getIstDateString();
      void runIdempotentJob('morning_report', `morning_report:${bucket}`, 'internal_cron', async () => {
        await devIntelService.runDevIntelDiscovery();
        await opportunitiesService.runOpportunityRadar();
        return notificationsService.sendMorningReport(bucket);
      }).catch((err) => logger.error({ err }, 'Morning report cron failed'));
    },
    { timezone: TZ },
  );

  // 9:00 PM IST Daily Evening Report
  cron.schedule(
    '0 21 * * *',
    () => {
      const bucket = performanceService.getIstDateString();
      void runIdempotentJob('evening_report', `evening_report:${bucket}`, 'internal_cron', async () => {
        await performanceService.runDailyPerformanceRollup();
        return notificationsService.sendEveningReport(bucket);
      }).catch((err) => logger.error({ err }, 'Evening report cron failed'));
    },
    { timezone: TZ },
  );

  // Every 4 hours: DevIntel Discovery + Event Alerts
  cron.schedule(
    '0 */4 * * *',
    () => {
      const hourBucket = new Date().toISOString().slice(0, 13);
      void runIdempotentJob('devintel', `devintel:${hourBucket}`, 'internal_cron', async () => {
        const devintel = await devIntelService.runDevIntelDiscovery();
        const alerts = await notificationsService.processProactiveEventAlerts();
        return { devintel, alerts };
      }).catch((err) => logger.error({ err }, 'DevIntel cron failed'));
    },
    { timezone: TZ },
  );

  // Every 6 hours: Opportunity Radar + Event Alerts
  cron.schedule(
    '30 */6 * * *',
    () => {
      const hourBucket = new Date().toISOString().slice(0, 13);
      void runIdempotentJob('opportunities', `opportunities:${hourBucket}`, 'internal_cron', async () => {
        const opportunities = await opportunitiesService.runOpportunityRadar();
        const alerts = await notificationsService.processProactiveEventAlerts();
        return { opportunities, alerts };
      }).catch((err) => logger.error({ err }, 'Opportunity Radar cron failed'));
    },
    { timezone: TZ },
  );

  // 11:30 PM IST Daily Rollup (and Sunday Weekly Analysis)
  cron.schedule(
    '30 23 * * *',
    () => {
      const bucket = performanceService.getIstDateString();
      void runIdempotentJob('performance_rollup', `rollup:${bucket}`, 'internal_cron', async () => {
        const rollup = await performanceService.runDailyPerformanceRollup();
        const dayInIst = new Intl.DateTimeFormat('en-US', {
          timeZone: TZ,
          weekday: 'short',
        }).format(new Date());
        let weekly = null;
        if (dayInIst === 'Sun') {
          weekly = await performanceService.runWeeklyPerformanceAnalysis();
        }
        await notificationsService.retryFailedDeliveries();
        return { rollup, weekly };
      }).catch((err) => logger.error({ err }, 'Performance rollup cron failed'));
    },
    { timezone: TZ },
  );

  logger.info({ timezone: TZ }, 'Autonomous background scheduler started (9:00 AM & 9:00 PM IST + periodic jobs)');
}
