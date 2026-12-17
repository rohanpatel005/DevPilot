import { Router } from 'express';
import * as service from './notifications.service.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(100, Number(req.query.limit ?? 50) || 50);
    const logs = await service.getNotificationsHistory(limit);
    res.json({ notifications: logs });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/trigger-morning', async (_req, res, next) => {
  try {
    const result = await service.sendMorningReport(`manual:${Date.now()}`);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/trigger-evening', async (_req, res, next) => {
  try {
    const result = await service.sendEveningReport(`manual:${Date.now()}`);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/retry', async (_req, res, next) => {
  try {
    const result = await service.retryFailedDeliveries();
    res.json(result);
  } catch (err) {
    next(err);
  }
});
