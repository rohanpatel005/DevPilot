import type { EveningReportPayload, MorningReportPayload } from '../intelligence/intelligence.schemas.js';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderMorningReportHtml(p: MorningReportPayload): string {
  const techList =
    p.section1TechDevelopments.length > 0
      ? p.section1TechDevelopments
          .map(
            (d) =>
              `<li style="margin-bottom:8px;"><strong>[${d.score}/100]</strong> <a href="${escapeHtml(d.url)}">${escapeHtml(d.title)}</a> — ${escapeHtml(d.whyItMatters)}</li>`,
          )
          .join('')
      : '<li>No new high-signal tech developments in the last 24h.</li>';

  const oppList =
    p.section2CareerOpportunities.length > 0
      ? p.section2CareerOpportunities
          .map(
            (o) =>
              `<li style="margin-bottom:8px;"><strong>[${o.matchScore}% Match]</strong> <a href="${escapeHtml(o.url)}">${escapeHtml(o.title)} at ${escapeHtml(o.company)}</a> (${escapeHtml(o.location)})${o.skillGaps.length ? ` — Gaps: ${escapeHtml(o.skillGaps.join(', '))}` : ''}</li>`,
          )
          .join('')
      : '<li>No new matching opportunities discovered yet.</li>';

  const skillList =
    p.section3SkillIntelligence.length > 0
      ? p.section3SkillIntelligence
          .map((s) => `<li><strong>${escapeHtml(s.skill)}</strong> (${s.mentions} job mentions, status: ${escapeHtml(s.userStatus)})</li>`)
          .join('')
      : '<li>No new skill gaps detected.</li>';

  const recList =
    p.section4ActionableRecommendations.length > 0
      ? p.section4ActionableRecommendations
          .map(
            (r) =>
              `<li style="margin-bottom:8px;"><strong>${escapeHtml(r.title)}</strong> (~${r.effortHours}h) — ${escapeHtml(r.whatToImplement)}</li>`,
          )
          .join('')
      : '<li>Review your active learning roadmap in the dashboard.</li>';

  const alertList = p.section5ImportantAlerts.map((a) => `<li>${escapeHtml(a)}</li>`).join('');

  return `
  <div style="font-family:Inter,Arial,sans-serif;max-width:680px;margin:0 auto;background:#0f172a;color:#e2e8f0;padding:24px;border-radius:12px;">
    <h1 style="color:#38bdf8;margin-top:0;">DevPilot AI — Morning Intelligence Brief</h1>
    <p style="color:#94a3b8;font-size:13px;">Generated: ${escapeHtml(p.generatedAtIst)} IST</p>
    <h2 style="color:#f8fafc;border-bottom:1px solid #334155;padding-bottom:6px;">Section 1: Important Tech Developments</h2>
    <ul>${techList}</ul>
    <h2 style="color:#f8fafc;border-bottom:1px solid #334155;padding-bottom:6px;">Section 2: Career Opportunities</h2>
    <ul>${oppList}</ul>
    <h2 style="color:#f8fafc;border-bottom:1px solid #334155;padding-bottom:6px;">Section 3: Skill Intelligence</h2>
    <ul>${skillList}</ul>
    <h2 style="color:#f8fafc;border-bottom:1px solid #334155;padding-bottom:6px;">Section 4: Actionable Recommendations</h2>
    <ul>${recList}</ul>
    <h2 style="color:#fbbf24;border-bottom:1px solid #334155;padding-bottom:6px;">Section 5: Important Alerts</h2>
    <ul>${alertList}</ul>
    <p style="margin-top:20px;"><a href="${escapeHtml(p.dashboardUrl)}" style="background:#0284c7;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;">Open DevPilot Dashboard</a></p>
  </div>`;
}

export function renderMorningReportWhatsApp(p: MorningReportPayload): string {
  const topTech = p.section1TechDevelopments[0];
  const topOpp = p.section2CareerOpportunities[0];
  const topRec = p.section4ActionableRecommendations[0];

  return [
    `*DevPilot AI — 9:00 AM Morning Brief* (${p.generatedAtIst} IST)`,
    '',
    `*1. Tech:* ${topTech ? `[${topTech.score}/100] ${topTech.title} (${topTech.url})` : 'No major new releases'}`,
    `*2. Career:* ${topOpp ? `[${topOpp.matchScore}%] ${topOpp.title} @ ${topOpp.company} (${topOpp.url})` : 'No new high-match roles'}`,
    `*3. Action Today:* ${topRec ? `${topRec.title} (~${topRec.effortHours}h)` : 'Review learning roadmap'}`,
    `*4. Alerts:* ${p.section5ImportantAlerts[0]}`,
    '',
    `Full Report: ${p.dashboardUrl}`,
  ].join('\n');
}

export function renderEveningReportHtml(p: EveningReportPayload): string {
  const completedList = p.section2ProgressEvaluation.completedTitles.length
    ? p.section2ProgressEvaluation.completedTitles.map((t) => `<li>${escapeHtml(t)}</li>`).join('')
    : `<li><em>${escapeHtml(p.section2ProgressEvaluation.evidenceNote)}</em></li>`;

  const prioritiesList = p.section4TomorrowsPriorities.map((t) => `<li>${escapeHtml(t)}</li>`).join('');

  return `
  <div style="font-family:Inter,Arial,sans-serif;max-width:680px;margin:0 auto;background:#0f172a;color:#e2e8f0;padding:24px;border-radius:12px;">
    <h1 style="color:#a78bfa;margin-top:0;">DevPilot AI — Evening Review & Priorities</h1>
    <p style="color:#94a3b8;font-size:13px;">Generated: ${escapeHtml(p.generatedAtIst)} IST</p>
    <h2 style="color:#f8fafc;border-bottom:1px solid #334155;padding-bottom:6px;">Section 1: Daily Intelligence</h2>
    <p>Discoveries today: <strong>${p.section1DailyIntelligence.discoveriesCount}</strong> | Opportunities today: <strong>${p.section1DailyIntelligence.opportunitiesCount}</strong></p>
    <p>Highlight: ${escapeHtml(p.section1DailyIntelligence.topHighlight)}</p>
    <h2 style="color:#f8fafc;border-bottom:1px solid #334155;padding-bottom:6px;">Section 2: Progress Evaluation (Evidence-Based)</h2>
    <p>Tasks Completed: <strong>${p.section2ProgressEvaluation.tasksCompletedToday}</strong> | GitHub Contributions: <strong>${p.section2ProgressEvaluation.githubContributionsToday}</strong> | Verified Minutes: <strong>${p.section2ProgressEvaluation.learningMinutesToday}</strong></p>
    <ul>${completedList}</ul>
    <h2 style="color:#f8fafc;border-bottom:1px solid #334155;padding-bottom:6px;">Section 3: Performance Observations</h2>
    <p><strong>Went well:</strong> ${escapeHtml(p.section3PerformanceObservations.wentWell)}</p>
    <p><strong>Needs improvement:</strong> ${escapeHtml(p.section3PerformanceObservations.needsImprovement)}</p>
    <h2 style="color:#f8fafc;border-bottom:1px solid #334155;padding-bottom:6px;">Section 4: Tomorrow's Priorities</h2>
    <ol>${prioritiesList}</ol>
    <h2 style="color:#34d399;border-bottom:1px solid #334155;padding-bottom:6px;">Section 5: Strategic FDE Observation</h2>
    <p>${escapeHtml(p.section5StrategicObservation)}</p>
    <p style="margin-top:20px;"><a href="${escapeHtml(p.dashboardUrl)}" style="background:#7c3aed;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px;display:inline-block;">Open DevPilot Dashboard</a></p>
  </div>`;
}

export function renderEveningReportWhatsApp(p: EveningReportPayload): string {
  return [
    `*DevPilot AI — 9:00 PM Evening Review* (${p.generatedAtIst} IST)`,
    '',
    `*Progress:* ${p.section2ProgressEvaluation.tasksCompletedToday} tasks, ${p.section2ProgressEvaluation.githubContributionsToday} GitHub events, ${p.section2ProgressEvaluation.learningMinutesToday} mins`,
    `*Observation:* ${p.section3PerformanceObservations.needsImprovement}`,
    `*Tomorrow's Top Priority:* ${p.section4TomorrowsPriorities[0] ?? 'Check dashboard'}`,
    `*FDE Note:* ${p.section5StrategicObservation}`,
    '',
    `Full Report: ${p.dashboardUrl}`,
  ].join('\n');
}
