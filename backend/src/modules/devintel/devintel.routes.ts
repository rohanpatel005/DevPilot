import { Router } from 'express';
import { z } from 'zod';
import { runIdempotentJob } from '../../lib/scheduler/runner.js';
import { devIntelQuerySchema } from './devintel.schemas.js';
import * as service from './devintel.service.js';

export const devIntelRouter = Router();

devIntelRouter.get('/discoveries', async (req, res, next) => {
  try {
    const query = devIntelQuerySchema.parse(req.query);
    const items = await service.getDiscoveries(query);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

devIntelRouter.get('/repositories', async (_req, res, next) => {
  try {
    const repositories = await service.getMonitoredRepositories();
    res.json({ repositories });
  } catch (err) {
    next(err);
  }
});

devIntelRouter.post('/repositories', async (req, res, next) => {
  try {
    const body = z
      .object({
        full_name: z.string().regex(/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/),
        category: z.string().default('agent_framework'),
        priority: z.number().int().min(1).max(100).default(85),
      })
      .parse(req.body);
    const repository = await service.trackRepository(body.full_name, body.category, body.priority);
    res.status(201).json({ repository });
  } catch (err) {
    next(err);
  }
});

devIntelRouter.post('/run', async (_req, res, next) => {
  try {
    const bucket = new Date().toISOString().slice(0, 13); // hourly bucket for manual/API runs
    const result = await runIdempotentJob(
      'devintel_ingest',
      `manual:${bucket}:${Date.now()}`,
      'manual_api',
      () => service.runDevIntelDiscovery(),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});
