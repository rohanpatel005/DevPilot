import { Router } from 'express';
import { z } from 'zod';
import { runIdempotentJob } from '../../lib/scheduler/runner.js';
import * as service from './intelligence.service.js';

export const intelligenceRouter = Router();

intelligenceRouter.get('/recommendations', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const recommendations = await service.getRecommendations(status);
    res.json({ recommendations });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.patch('/recommendations/:id/status', async (req, res, next) => {
  try {
    const body = z
      .object({
        status: z.enum(['pending', 'accepted', 'in_progress', 'completed', 'dismissed']),
      })
      .parse(req.body);
    const updated = await service.setRecommendationStatus(req.params.id, body.status);
    if (!updated) {
      res.status(404).json({ error: 'Recommendation not found' });
      return;
    }
    res.json({ recommendation: updated });
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.post('/synthesize', async (_req, res, next) => {
  try {
    const result = await runIdempotentJob(
      'central_synthesis',
      `manual:${Date.now()}`,
      'manual_api',
      () => service.runCentralSynthesis(),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});
