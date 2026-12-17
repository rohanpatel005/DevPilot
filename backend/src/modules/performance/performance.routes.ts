import { Router } from 'express';
import { z } from 'zod';
import { runIdempotentJob } from '../../lib/scheduler/runner.js';
import { completeTaskSchema, createTaskSchema, logActivitySchema } from './performance.schemas.js';
import * as service from './performance.service.js';

export const performanceRouter = Router();

performanceRouter.get('/analytics', async (_req, res, next) => {
  try {
    const data = await service.getPerformanceAnalytics();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

performanceRouter.get('/tasks', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const tasks = await service.getTasks(status);
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
});

performanceRouter.post('/tasks', async (req, res, next) => {
  try {
    const parsed = createTaskSchema.parse(req.body);
    const task = await service.createUserTask(parsed);
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
});

performanceRouter.post('/tasks/:id/complete', async (req, res, next) => {
  try {
    const parsed = completeTaskSchema.parse(req.body ?? {});
    const task = await service.completeUserTask(req.params.id, parsed.actual_minutes, parsed.evidence_url);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json({ task });
  } catch (err) {
    next(err);
  }
});

performanceRouter.post('/tasks/:id/postpone', async (req, res, next) => {
  try {
    const body = z.object({ due_at: z.string().optional() }).parse(req.body ?? {});
    const task = await service.postponeUserTask(req.params.id, body.due_at);
    if (!task) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json({ task });
  } catch (err) {
    next(err);
  }
});

performanceRouter.post('/activities', async (req, res, next) => {
  try {
    const parsed = logActivitySchema.parse(req.body);
    const activity = await service.logManualActivity(parsed);
    res.status(201).json({ activity });
  } catch (err) {
    next(err);
  }
});

performanceRouter.post('/run-rollup', async (_req, res, next) => {
  try {
    const result = await runIdempotentJob(
      'performance_rollup',
      `manual:${Date.now()}`,
      'manual_api',
      () => service.runDailyPerformanceRollup(),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

performanceRouter.post('/run-weekly', async (_req, res, next) => {
  try {
    const result = await runIdempotentJob(
      'weekly_analysis',
      `manual:${Date.now()}`,
      'manual_api',
      () => service.runWeeklyPerformanceAnalysis(),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});
