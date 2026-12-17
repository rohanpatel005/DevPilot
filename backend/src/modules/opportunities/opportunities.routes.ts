import { Router } from 'express';
import { z } from 'zod';
import { runIdempotentJob } from '../../lib/scheduler/runner.js';
import { opportunityQuerySchema } from './opportunities.schemas.js';
import * as service from './opportunities.service.js';

export const opportunitiesRouter = Router();

opportunitiesRouter.get('/', async (req, res, next) => {
  try {
    const query = opportunityQuerySchema.parse(req.query);
    const opportunities = await service.getOpportunities(query);
    res.json({ opportunities });
  } catch (err) {
    next(err);
  }
});

opportunitiesRouter.get('/skill-gaps', async (_req, res, next) => {
  try {
    const skillGaps = await service.getSkillGaps();
    res.json({ skillGaps });
  } catch (err) {
    next(err);
  }
});

opportunitiesRouter.patch('/:id/status', async (req, res, next) => {
  try {
    const body = z
      .object({
        status: z.enum(['discovered', 'saved', 'preparing', 'applied_by_user', 'archived']),
      })
      .parse(req.body);
    const updated = await service.setOpportunityStatus(req.params.id, body.status);
    if (!updated) {
      res.status(404).json({ error: 'Opportunity not found' });
      return;
    }
    res.json({ opportunity: updated });
  } catch (err) {
    next(err);
  }
});

opportunitiesRouter.post('/run', async (_req, res, next) => {
  try {
    const result = await runIdempotentJob(
      'opportunities_radar',
      `manual:${Date.now()}`,
      'manual_api',
      () => service.runOpportunityRadar(),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});
