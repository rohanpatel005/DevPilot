import { Type } from '@google/genai';
import { env } from '../../config/env.js';
import { generateStructured, getAiQuotaStatus } from '../../lib/ai/structured.js';
import { logger } from '../../lib/logger.js';
import * as devIntelRepo from '../devintel/devintel.repo.js';
import * as opportunitiesRepo from '../opportunities/opportunities.repo.js';
import { getFullProfileContext } from '../profile/profile.service.js';
import * as repo from './performance.repo.js';
import { weeklyReportAiSchema, type WeeklyReportAi } from './performance.schemas.js';

export function getIstDateString(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export async function syncGitHubUserActivity(): Promise<{ syncedEvents: number; reason?: string }> {
  const profile = await getFullProfileContext();
  const username = profile.githubUsername || env.GITHUB_USERNAME;
  if (!username) {
    return { syncedEvents: 0, reason: 'GITHUB_USERNAME not configured' };
  }

  const sourceMap = await devIntelRepo.getSourceIdsByKey(['github-activity']);
  const sourceId = sourceMap.get('github-activity');
  if (!sourceId) return { syncedEvents: 0, reason: 'github-activity source missing' };

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'DevPilot-AI/1.0',
  };
  if (env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;

  const res = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/events?per_page=30`, {
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    await devIntelRepo.markSourceFetched(sourceId, `HTTP ${res.status}`);
    return { syncedEvents: 0, reason: `GitHub API returned ${res.status}` };
  }

  const events = (await res.json()) as Array<{
    id: string;
    type: string;
    repo?: { name: string };
    created_at: string;
    payload?: { commits?: Array<{ message: string }>; action?: string };
  }>;

  let syncedEvents = 0;
  for (const ev of events) {
    if (ev.type !== 'PushEvent' && ev.type !== 'PullRequestEvent') continue;
    const isPr = ev.type === 'PullRequestEvent';
    const commitCount = ev.payload?.commits?.length ?? 1;
    const inserted = await repo.insertActivityLog({
      userId: profile.userId,
      sourceId,
      externalEventId: `gh:${ev.id}`,
      activityType: isPr ? 'github_pr' : 'github_commit',
      title: isPr
        ? `PR ${ev.payload?.action ?? 'activity'} on ${ev.repo?.name ?? 'repo'}`
        : `Pushed ${commitCount} commit(s) to ${ev.repo?.name ?? 'repo'}`,
      isCompletedEvidence: true,
      durationMinutes: isPr ? 45 : Math.min(90, commitCount * 20),
      sourceUrl: ev.repo?.name ? `https://github.com/${ev.repo.name}` : null,
      occurredAt: ev.created_at,
    });
    if (inserted) syncedEvents += 1;
  }

  await devIntelRepo.markSourceFetched(sourceId, null);
  return { syncedEvents };
}

export async function runDailyPerformanceRollup() {
  const profile = await getFullProfileContext();
  const ghSync = await syncGitHubUserActivity().catch((err) => {
    logger.warn({ err }, 'GitHub activity sync failed during daily rollup');
    return { syncedEvents: 0, reason: String(err) };
  });

  const todayIst = getIstDateString();
  const metric = await repo.upsertDailyMetric(profile.userId, todayIst);
  const overdueTasks = await repo.listOverdueOrPostponedTasks(profile.userId);

  return {
    metricDate: todayIst,
    githubSynced: ghSync.syncedEvents,
    metric,
    overdueTaskCount: overdueTasks.length,
  };
}

export async function runWeeklyPerformanceAnalysis() {
  const profile = await getFullProfileContext();
  const daily = await repo.listDailyMetrics(profile.userId, 7);
  const tasks = await repo.listTasks(profile.userId);
  const skillGaps = await opportunitiesRepo.getSkillGapReport(profile.userId, 10);

  const totalMinutes = daily.reduce((sum, d) => sum + Number(d.learning_minutes || 0), 0);
  const implMinutes = daily.reduce((sum, d) => sum + Number(d.implementation_minutes || 0), 0);
  const consMinutes = daily.reduce((sum, d) => sum + Number(d.consumption_minutes || 0), 0);
  const tasksCompleted = daily.reduce((sum, d) => sum + Number(d.tasks_completed || 0), 0);
  const githubContributions = daily.reduce((sum, d) => sum + Number(d.github_contributions || 0), 0);
  const tasksPostponed = tasks.filter((t) => t.status === 'postponed').length;

  const totalLearningHours = Number((totalMinutes / 60).toFixed(2));
  const implementationRatio =
    totalMinutes > 0 ? Number(((implMinutes / totalMinutes) * 100).toFixed(1)) : 0;
  const consistencyScore =
    daily.length > 0
      ? Number(
          (
            daily.reduce((s, d) => s + Number(d.consistency_score || 0), 0) / Math.max(daily.length, 7)
          ).toFixed(1),
        )
      : 0;

  const now = new Date();
  const weekStart = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
  const weekStartDate = getIstDateString(weekStart);

  const unfinished = tasks
    .filter((t) => ['pending', 'in_progress', 'postponed'].includes(t.status))
    .slice(0, 6)
    .map((t) => `${t.title} (postponed ${t.postpone_count}x)`);

  const missingSkills = skillGaps
    .filter((s) => s.user_status !== 'current')
    .slice(0, 5)
    .map((s) => `${s.name} (${s.opportunity_mentions} job mentions)`);

  let reportAi: WeeklyReportAi;
  const quota = getAiQuotaStatus();

  if ((quota.geminiConfigured || quota.openaiConfigured) && quota.budgetRemaining > 0) {
    try {
      reportAi = await generateStructured<WeeklyReportAi>({
        systemInstruction: `You are DevPilot AI's Performance Analyst.
Evaluate ACTUAL evidence only. Never invent completed activities.
If evidence is sparse, state clearly that evidence is missing.
Keep next_week_priorities realistic within ${profile.weeklyCapacityHours} hours/week.`,
        contents: JSON.stringify({
          weeklyCapacityHours: profile.weeklyCapacityHours,
          metrics: {
            totalLearningHours,
            implementationMinutes: implMinutes,
            consumptionMinutes: consMinutes,
            implementationRatioPct: implementationRatio,
            tasksCompleted,
            tasksPostponed,
            githubContributions,
            consistencyScore,
          },
          unfinishedTasks: unfinished,
          topSkillGaps: missingSkills,
        }),
        responseJsonSchema: {
          type: Type.OBJECT,
          properties: {
            achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
            weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
            unfinished_activities: { type: Type.ARRAY, items: { type: Type.STRING } },
            skills_requiring_attention: { type: Type.ARRAY, items: { type: Type.STRING } },
            projects_requiring_progress: { type: Type.ARRAY, items: { type: Type.STRING } },
            next_week_priorities: { type: Type.ARRAY, items: { type: Type.STRING } },
            comparison_summary: { type: Type.STRING },
            consumption_vs_implementation_note: { type: Type.STRING },
          },
          required: [
            'achievements',
            'weaknesses',
            'unfinished_activities',
            'skills_requiring_attention',
            'projects_requiring_progress',
            'next_week_priorities',
            'comparison_summary',
            'consumption_vs_implementation_note',
          ],
        },
        zodSchema: weeklyReportAiSchema,
      });
    } catch (err) {
      logger.warn({ err }, 'Weekly AI analysis failed; using evidence-only summary');
      reportAi = buildDeterministicWeeklySummary({
        totalLearningHours,
        implementationRatio,
        tasksCompleted,
        tasksPostponed,
        githubContributions,
        unfinished,
        missingSkills,
      });
    }
  } else {
    reportAi = buildDeterministicWeeklySummary({
      totalLearningHours,
      implementationRatio,
      tasksCompleted,
      tasksPostponed,
      githubContributions,
      unfinished,
      missingSkills,
    });
  }

  const savedReport = await repo.saveWeeklyMetricsAndReport({
    userId: profile.userId,
    weekStartDate,
    totalLearningHours,
    implementationRatio,
    tasksCompleted,
    tasksPostponed,
    githubContributions,
    consistencyScore,
    achievements: reportAi.achievements,
    weaknesses: reportAi.weaknesses,
    unfinishedActivities: reportAi.unfinished_activities,
    skillsRequiringAttention: reportAi.skills_requiring_attention,
    projectsRequiringProgress: reportAi.projects_requiring_progress,
    nextWeekPriorities: reportAi.next_week_priorities,
    comparisonSummary: reportAi.comparison_summary,
    consumptionVsImplementationNote: reportAi.consumption_vs_implementation_note,
  });

  return { savedReport, totalLearningHours, implementationRatio, consistencyScore };
}

function buildDeterministicWeeklySummary(data: {
  totalLearningHours: number;
  implementationRatio: number;
  tasksCompleted: number;
  tasksPostponed: number;
  githubContributions: number;
  unfinished: string[];
  missingSkills: string[];
}): WeeklyReportAi {
  const hasEvidence =
    data.totalLearningHours > 0 || data.tasksCompleted > 0 || data.githubContributions > 0;

  return {
    achievements: hasEvidence
      ? [
          `Completed ${data.tasksCompleted} learning task(s) with verified evidence.`,
          `Recorded ${data.githubContributions} GitHub contribution event(s).`,
          `Logged ${data.totalLearningHours} total learning hours this week.`,
        ]
      : ['Insufficient completed activity evidence recorded this week.'],
    weaknesses: [
      ...(data.tasksPostponed > 0
        ? [`${data.tasksPostponed} task(s) were postponed.`]
        : ['No postponed tasks, but ensure implementation tasks are logged.']),
      ...(data.implementationRatio < 50
        ? ['Implementation ratio is below 50% — shift time from reading to building.']
        : []),
    ].slice(0, 3),
    unfinished_activities: data.unfinished,
    skills_requiring_attention: data.missingSkills,
    projects_requiring_progress: ['Build & ship a production-style AI Agent / RAG project for FDE portfolio.'],
    next_week_priorities: [
      'Complete at least 1 practical AI agent or MCP implementation task.',
      ...data.missingSkills.slice(0, 2).map((s) => `Practice ${s}`),
    ],
    comparison_summary: hasEvidence
      ? `Tracked ${data.totalLearningHours}h total with ${data.implementationRatio}% implementation ratio.`
      : 'No prior baseline evidence available yet.',
    consumption_vs_implementation_note:
      data.implementationRatio >= 50
        ? `Healthy build focus (${data.implementationRatio}% implementation).`
        : `Low build ratio (${data.implementationRatio}%). Prioritize hands-on coding over passive reading.`,
  };
}

export async function getTasks(status?: string) {
  const profile = await getFullProfileContext();
  return repo.listTasks(profile.userId, status);
}

export async function createUserTask(input: Parameters<typeof repo.createTask>[1]) {
  const profile = await getFullProfileContext();
  return repo.createTask(profile.userId, input);
}

export async function completeUserTask(taskId: string, actualMinutes?: number, evidenceUrl?: string) {
  const profile = await getFullProfileContext();
  const task = await repo.completeTask(profile.userId, taskId, actualMinutes, evidenceUrl);
  if (!task) return null;

  const sourceMap = await devIntelRepo.getSourceIdsByKey(['devpilot-tasks']);
  const sourceId = sourceMap.get('devpilot-tasks');
  if (sourceId) {
    await repo.insertActivityLog({
      userId: profile.userId,
      sourceId,
      externalEventId: `task:${task.id}:${Date.now()}`,
      activityType: task.task_type === 'gate_study' ? 'gate_study' : 'task_completed',
      title: `Completed: ${task.title}`,
      isCompletedEvidence: true,
      durationMinutes: actualMinutes ?? task.estimated_minutes,
      sourceUrl: evidenceUrl ?? null,
      occurredAt: new Date().toISOString(),
    });
    await repo.upsertDailyMetric(profile.userId, getIstDateString());
  }

  return task;
}

export async function postponeUserTask(taskId: string, newDueAt?: string) {
  const profile = await getFullProfileContext();
  return repo.postponeTask(profile.userId, taskId, newDueAt);
}

export async function logManualActivity(input: {
  activity_type: string;
  title: string;
  duration_minutes: number;
  source_url?: string;
  occurred_at?: string;
}) {
  const profile = await getFullProfileContext();
  const sourceMap = await devIntelRepo.getSourceIdsByKey(['devpilot-tasks']);
  const sourceId = sourceMap.get('devpilot-tasks');
  if (!sourceId) throw new Error('devpilot-tasks source missing');

  const log = await repo.insertActivityLog({
    userId: profile.userId,
    sourceId,
    externalEventId: `manual:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    activityType: input.activity_type,
    title: input.title,
    isCompletedEvidence: true,
    durationMinutes: input.duration_minutes,
    sourceUrl: input.source_url ?? null,
    occurredAt: input.occurred_at ?? new Date().toISOString(),
  });
  await repo.upsertDailyMetric(profile.userId, getIstDateString());
  return log;
}

export async function getPerformanceAnalytics() {
  const profile = await getFullProfileContext();
  const [dailyMetrics, recentActivities, weeklyReports, overdueTasks] = await Promise.all([
    repo.listDailyMetrics(profile.userId, 14),
    repo.listRecentActivities(profile.userId, 14),
    repo.listWeeklyReports(profile.userId, 8),
    repo.listOverdueOrPostponedTasks(profile.userId),
  ]);
  return { dailyMetrics, recentActivities, weeklyReports, overdueTasks };
}
