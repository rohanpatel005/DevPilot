import { z } from 'zod';

export const updateProfileSchema = z.object({
  full_name: z.string().min(1).max(120).optional(),
  career_objective: z.string().min(3).max(500).optional(),
  weekday_hours: z.number().min(0.25).max(16).optional(),
  weekend_hours: z.number().min(0.25).max(16).optional(),
  other_objectives: z.array(z.string().min(1).max(300)).optional(),
  preferred_locations: z.array(z.string().min(1).max(100)).optional(),
  github_username: z.string().max(100).nullable().optional(),
  notification_email: z.string().email().nullable().optional(),
  notification_whatsapp: z.string().max(30).nullable().optional(),
  timezone: z.string().min(2).max(60).optional(),
});

export const upsertUserSkillSchema = z.object({
  name: z.string().min(1).max(100),
  category: z.string().min(1).max(60).default('general'),
  proficiency: z.enum(['beginner', 'intermediate', 'advanced', 'expert']).default('intermediate'),
  status: z.enum(['current', 'learning', 'target']).default('current'),
});

export const createLearningGoalSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(1000).optional(),
  category: z.string().min(1).max(60).default('ai_engineering'),
  priority: z.number().int().min(1).max(100).default(80),
  status: z.enum(['active', 'in_progress', 'completed', 'paused']).default('active'),
  target_date: z.string().optional(),
});

export const updateLearningGoalSchema = createLearningGoalSchema.partial();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpsertUserSkillInput = z.infer<typeof upsertUserSkillSchema>;
export type CreateLearningGoalInput = z.infer<typeof createLearningGoalSchema>;
export type UpdateLearningGoalInput = z.infer<typeof updateLearningGoalSchema>;
