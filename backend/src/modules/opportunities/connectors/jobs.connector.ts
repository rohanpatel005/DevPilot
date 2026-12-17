import { logger } from '../../../lib/logger.js';
import type { RawOpportunity } from '../opportunities.schemas.js';

const RELEVANT_ROLE_REGEX =
  /\b(forward deployed|fde|ai engineer|llm|agent|rag|ml engineer|ai developer|backend engineer|node\.js|typescript|python|machine learning|generative ai)\b/i;

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchRemotiveJobs(): Promise<RawOpportunity[]> {
  try {
    const res = await fetch('https://remotive.com/api/remote-jobs?category=software-dev&limit=40', {
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      jobs?: Array<{
        id: number;
        url: string;
        title: string;
        company_name: string;
        candidate_required_location?: string;
        publication_date?: string;
        description?: string;
      }>;
    };

    return (data.jobs ?? [])
      .filter((j) => RELEVANT_ROLE_REGEX.test(`${j.title} ${j.description ?? ''}`))
      .slice(0, 12)
      .map((j) => ({
        sourceKey: 'remotive-jobs',
        externalId: `remotive:${j.id}`,
        companyName: j.company_name || 'Unknown Company',
        title: j.title,
        location: j.candidate_required_location || 'Remote',
        isRemote: true,
        originalUrl: j.url,
        description: stripHtml(j.description || '').slice(0, 2500),
        postedAt: j.publication_date ?? null,
      }));
  } catch (err) {
    logger.warn({ err }, 'Remotive jobs fetch failed');
    return [];
  }
}

export async function fetchArbeitnowJobs(): Promise<RawOpportunity[]> {
  try {
    const res = await fetch('https://www.arbeitnow.com/api/job-board-api', {
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      data?: Array<{
        slug: string;
        company_name: string;
        title: string;
        description: string;
        remote: boolean;
        url: string;
        location: string;
        created_at: number;
      }>;
    };

    return (data.data ?? [])
      .filter((j) => RELEVANT_ROLE_REGEX.test(`${j.title} ${j.description ?? ''}`))
      .slice(0, 12)
      .map((j) => ({
        sourceKey: 'arbeitnow-jobs',
        externalId: `arbeitnow:${j.slug}`,
        companyName: j.company_name || 'Unknown Company',
        title: j.title,
        location: j.location || (j.remote ? 'Remote' : 'Onsite'),
        isRemote: Boolean(j.remote),
        originalUrl: j.url,
        description: stripHtml(j.description || '').slice(0, 2500),
        postedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : null,
      }));
  } catch (err) {
    logger.warn({ err }, 'Arbeitnow jobs fetch failed');
    return [];
  }
}

export async function fetchHnHiringOpportunities(): Promise<RawOpportunity[]> {
  try {
    const q = encodeURIComponent('"Forward Deployed" OR "AI Engineer" OR "LangChain" OR "MCP"');
    const url = `https://hn.algolia.com/api/v1/search_by_date?tags=comment&query=${q}&hitsPerPage=15`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      hits?: Array<{
        objectID: string;
        comment_text?: string;
        created_at?: string;
        story_title?: string;
      }>;
    };

    return (data.hits ?? [])
      .filter((h) => h.comment_text && h.story_title && /hiring/i.test(h.story_title))
      .slice(0, 8)
      .map((h) => {
        const clean = stripHtml(h.comment_text || '');
        const firstLine = clean.split('|')[0]?.trim() || 'HN Startup';
        return {
          sourceKey: 'hn-who-is-hiring',
          externalId: `hn_job:${h.objectID}`,
          companyName: firstLine.slice(0, 80),
          title: 'AI / Forward Deployed / Backend Engineer (HN Who Is Hiring)',
          location: /remote/i.test(clean) ? 'Remote / Hybrid' : 'See posting',
          isRemote: /remote/i.test(clean),
          originalUrl: `https://news.ycombinator.com/item?id=${h.objectID}`,
          description: clean.slice(0, 2500),
          postedAt: h.created_at ?? null,
        };
      });
  } catch (err) {
    logger.warn({ err }, 'HN hiring fetch failed');
    return [];
  }
}
