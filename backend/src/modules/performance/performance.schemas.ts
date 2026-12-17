import { z } from 'zod';

export const createTaskSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(1000).optional(),
  goal_id: z.string().uuid().optional(),
  discovered_item_id: z.string().uuid().optional(),
  task_type: z
    .enum(['study', 'implementation', 'project', 'interview_prep', 'gate_study', 'communication'])
    .default('implementation'),
  estimated_minutes: z.number().int().min(5).max(1200).default(60),
  priority: z.number().int().min(1).max(100).default(70),
  due_at: z.string().optional(),
});

export const completeTaskSchema = z.object({
  actual_minutes: z.number().int().min(1).max(1440).optional(),
  evidence_url: z.string().url().optional(),
});

export const logActivitySchema = z.object({
  activity_type: z.enum([
    'github_commit',
    'github_pr',
    'task_completed',
    'project_milestone',
    'gate_study',
    'learning_session',
    'opportunity_pursued',
  ]),
  title: z.string().min(2).max(200),
  duration_minutes: z.number().int().min(1).max(720).default(30),
  source_url: z.string().url().optional(),
  occurred_at: z.string().optional(),
});

export const weeklyReportAiSchema = z.object({
  achievements: z.array(z.string()).max(3),
  weaknesses: z.array(z.string()).max(3),
  unfinished_activities: z.array(z.string()),
  skills_requiring_attention: z.array(z.string()),
  projects_requiring_progress: z.array(z.string()),
  next_week_priorities: z.array(z.string()).max(5),
  comparison_summary: z.string(),
  consumption_vs_implementation_note: z.string(),
});

export type WeeklyReportAi = z.infer<typeof weeklyReportAiSchema>;
