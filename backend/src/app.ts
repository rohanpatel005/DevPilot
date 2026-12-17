import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { getAiQuotaStatus } from './lib/ai/structured.js';
import { checkDbHealth } from './lib/db/pool.js';
import { errorHandler } from './lib/http/errorHandler.js';
import { listRecentRuns } from './lib/scheduler/runner.js';
import { internalSchedulerRouter } from './lib/scheduler/internalRoutes.js';
import { devIntelRouter } from './modules/devintel/devintel.routes.js';
import * as devIntelService from './modules/devintel/devintel.service.js';
import { intelligenceRouter } from './modules/intelligence/intelligence.routes.js';
import * as intelligenceService from './modules/intelligence/intelligence.service.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { opportunitiesRouter } from './modules/opportunities/opportunities.routes.js';
import * as opportunitiesService from './modules/opportunities/opportunities.service.js';
import { performanceRouter } from './modules/performance/performance.routes.js';
import * as performanceService from './modules/performance/performance.service.js';
import { profileRouter } from './modules/profile/profile.routes.js';
import * as profileService from './modules/profile/profile.service.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.NODE_ENV === 'production' ? env.APP_BASE_URL : true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/health', async (_req, res) => {
    const db = await checkDbHealth();
    const status = db.ok ? 200 : 503;
    res.status(status).json({
      status: db.ok ? 'ok' : 'degraded',
      service: 'devpilot-backend',
      timezone: env.TIMEZONE,
      db,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/system/status', async (_req, res, next) => {
    try {
      const [db, recentRuns] = await Promise.all([checkDbHealth(), listRecentRuns(20)]);
      res.json({
        db,
        ai: getAiQuotaStatus(),
        integrations: {
          github: Boolean(env.GITHUB_TOKEN),
          email:
            env.EMAIL_PROVIDER === 'gmail'
              ? Boolean(env.GMAIL_CLIENT_ID && env.GMAIL_REFRESH_TOKEN && env.ALERT_RECIPIENT_EMAIL)
              : Boolean(env.SMTP_USER && env.SMTP_PASS && env.ALERT_RECIPIENT_EMAIL),
          whatsapp:
            env.WHATSAPP_PROVIDER === 'twilio'
              ? Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.ALERT_RECIPIENT_WHATSAPP)
              : Boolean(
                  env.WHATSAPP_CLOUD_ACCESS_TOKEN &&
                    env.WHATSAPP_PHONE_NUMBER_ID &&
                    env.ALERT_RECIPIENT_WHATSAPP,
                ),
          googleCalendar: Boolean(env.GOOGLE_CALENDAR_CLIENT_ID && env.GOOGLE_CALENDAR_REFRESH_TOKEN),
          notion: Boolean(env.NOTION_API_KEY),
          telegram: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
        },
        recentRuns,
      });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/v1/profile', profileRouter);
  app.use('/api/v1/devintel', devIntelRouter);
  app.use('/api/v1/opportunities', opportunitiesRouter);
  app.use('/api/v1/performance', performanceRouter);
  app.use('/api/v1/intelligence', intelligenceRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/internal/jobs', internalSchedulerRouter);

  app.get('/api/v1/overview', async (_req, res, next) => {
    try {
      const [profile, discoveries, opportunities, skillGaps, recommendations, analytics, recentRuns] =
        await Promise.all([
          profileService.getProfileDetails(),
          devIntelService.getDiscoveries({ minScore: 50, limit: 6 }),
          opportunitiesService.getOpportunities({ minScore: 50, limit: 6 }),
          opportunitiesService.getSkillGaps(),
          intelligenceService.getRecommendations(),
          performanceService.getPerformanceAnalytics(),
          listRecentRuns(10),
        ]);
      res.json({
        profile,
        discoveries,
        opportunities,
        skillGaps: skillGaps.slice(0, 8),
        recommendations: recommendations.slice(0, 6),
        analytics,
        recentRuns,
      });
    } catch (err) {
      next(err);
    }
  });

  app.use(errorHandler);
  return app;
}
