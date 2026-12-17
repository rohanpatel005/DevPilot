import { describe, expect, it } from 'vitest';
import {
  renderEveningReportHtml,
  renderEveningReportWhatsApp,
  renderMorningReportHtml,
  renderMorningReportWhatsApp,
} from './notifications.templates.js';

describe('notification templates', () => {
  const morningPayload = {
    generatedAtIst: '17/12/2026, 9:00:00 am',
    dashboardUrl: 'https://devpilot-ai.vercel.app',
    section1TechDevelopments: [
      {
        title: 'LangGraph v0.3 Released',
        score: 91,
        category: 'agent_framework',
        url: 'https://github.com/langchain-ai/langgraph',
        whyItMatters: 'Adds durable checkpointing for multi-agent graphs.',
      },
    ],
    section2CareerOpportunities: [
      {
        title: 'Forward Deployed Engineer',
        company: 'Acme AI',
        matchScore: 86,
        location: 'Remote',
        url: 'https://example.com/jobs/fde',
        skillGaps: ['Kubernetes'],
      },
    ],
    section3SkillIntelligence: [{ skill: 'LangGraph', mentions: 5, userStatus: 'learning' }],
    section4ActionableRecommendations: [
      {
        title: 'Build a stateful FDE agent',
        effortHours: 3,
        whatToImplement: 'Create an MCP-enabled agent with PostgreSQL persistence.',
        priorityScore: 92,
      },
    ],
    section5ImportantAlerts: ['CRITICAL TECH (91/100): LangGraph v0.3 Released'],
  };

  it('renders Morning Report HTML with all 5 sections and clickable source links', () => {
    const html = renderMorningReportHtml(morningPayload);
    expect(html).toContain('Section 1: Important Tech Developments');
    expect(html).toContain('Section 2: Career Opportunities');
    expect(html).toContain('Section 3: Skill Intelligence');
    expect(html).toContain('Section 4: Actionable Recommendations');
    expect(html).toContain('Section 5: Important Alerts');
    expect(html).toContain('https://github.com/langchain-ai/langgraph');
    expect(html).toContain('https://example.com/jobs/fde');
  });

  it('renders Morning Report WhatsApp with highlights and dashboard link', () => {
    const msg = renderMorningReportWhatsApp(morningPayload);
    expect(msg).toContain('9:00 AM Morning Brief');
    expect(msg).toContain('LangGraph v0.3 Released');
    expect(msg).toContain('https://devpilot-ai.vercel.app');
  });

  it('renders Evening Report HTML and WhatsApp without fabricating completed tasks', () => {
    const eveningPayload = {
      generatedAtIst: '17/12/2026, 9:00:00 pm',
      dashboardUrl: 'https://devpilot-ai.vercel.app',
      section1DailyIntelligence: {
        discoveriesCount: 2,
        opportunitiesCount: 1,
        topHighlight: 'LangGraph v0.3 Released',
      },
      section2ProgressEvaluation: {
        hasEvidence: false,
        tasksCompletedToday: 0,
        githubContributionsToday: 0,
        learningMinutesToday: 0,
        completedTitles: [],
        outstandingTasks: ['Build MCP server'],
        evidenceNote: 'Insufficient completed activity evidence recorded today.',
      },
      section3PerformanceObservations: {
        wentWell: 'No verified completion evidence recorded today.',
        needsImprovement: 'No hands-on implementation minutes recorded today.',
        incompletePlannedTasks: ['Build MCP server'],
      },
      section4TomorrowsPriorities: ['Build MCP server'],
      section5StrategicObservation: 'Convert tomorrow’s learning block into a concrete build.',
    };

    const html = renderEveningReportHtml(eveningPayload);
    expect(html).toContain('Insufficient completed activity evidence recorded today.');
    expect(html).toContain('Section 5: Strategic FDE Observation');

    const wa = renderEveningReportWhatsApp(eveningPayload);
    expect(wa).toContain('9:00 PM Evening Review');
    expect(wa).toContain('0 tasks, 0 GitHub events');
  });
});
