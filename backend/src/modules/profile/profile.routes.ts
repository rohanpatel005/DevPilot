import { Router } from 'express';
import {
  createLearningGoalSchema,
  updateLearningGoalSchema,
  updateProfileSchema,
  upsertUserSkillSchema,
} from './profile.schemas.js';
import * as service from './profile.service.js';

export const profileRouter = Router();

profileRouter.get('/', async (_req, res, next) => {
  try {
    const details = await service.getProfileDetails();
    if (!details) {
      res.status(404).json({ error: 'User profile not seeded yet' });
      return;
    }
    res.json(details);
  } catch (err) {
    next(err);
  }
});

profileRouter.patch('/', async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.parse(req.body);
    const updated = await service.updateProfile(parsed);
    res.json({ profile: updated });
  } catch (err) {
    next(err);
  }
});

profileRouter.post('/skills', async (req, res, next) => {
  try {
    const parsed = upsertUserSkillSchema.parse(req.body);
    const skill = await service.addOrUpdateSkill(parsed);
    res.status(201).json({ skill });
  } catch (err) {
    next(err);
  }
});

profileRouter.delete('/skills/:skillId', async (req, res, next) => {
  try {
    const removed = await service.removeSkill(req.params.skillId);
    res.json({ removed });
  } catch (err) {
    next(err);
  }
});

profileRouter.post('/goals', async (req, res, next) => {
  try {
    const parsed = createLearningGoalSchema.parse(req.body);
    const goal = await service.addLearningGoal(parsed);
    res.status(201).json({ goal });
  } catch (err) {
    next(err);
  }
});

profileRouter.patch('/goals/:goalId', async (req, res, next) => {
  try {
    const parsed = updateLearningGoalSchema.parse(req.body);
    const goal = await service.editLearningGoal(req.params.goalId, parsed);
    if (!goal) {
      res.status(404).json({ error: 'Learning goal not found' });
      return;
    }
    res.json({ goal });
  } catch (err) {
    next(err);
  }
});
