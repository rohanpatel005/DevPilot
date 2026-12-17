import { env } from '../../../config/env.js';
import { logger } from '../../../lib/logger.js';
import type { RawDiscovery } from '../devintel.schemas.js';

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'DevPilot-AI/1.0',
  };
  if (env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }
  return headers;
}

export async function fetchTrendingAiRepos(): Promise<RawDiscovery[]> {
  const sinceDate = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const q = encodeURIComponent(`(ai-agents OR llm OR rag OR mcp OR langgraph) created:>${sinceDate}`);
  const url = `https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=10`;

  const res = await fetch(url, { headers: githubHeaders(), signal: AbortSignal.timeout(12_000) });
  if (!res.ok) {
    logger.warn({ status: res.status }, 'GitHub trending search failed');
    return [];
  }

  const data = (await res.json()) as {
    items?: Array<{
      id: number;
      full_name: string;
      description: string | null;
      html_url: string;
      stargazers_count: number;
      language: string | null;
      created_at: string;
      topics?: string[];
    }>;
  };

  return (data.items ?? []).map((repo) => ({
    sourceKey: 'github-trending-ai',
    externalId: `repo:${repo.id}`,
    title: `${repo.full_name} (${repo.stargazers_count}★)`,
    description: repo.description || 'No repository description provided.',
    category: 'github_repository',
    originalUrl: repo.html_url,
    publishedAt: repo.created_at,
    verifiedFacts: [
      `Repository: ${repo.full_name}`,
      `Stars: ${repo.stargazers_count}`,
      `Primary Language: ${repo.language ?? 'Unknown'}`,
      ...(repo.topics?.length ? [`Topics: ${repo.topics.slice(0, 6).join(', ')}`] : []),
    ],
  }));
}

export async function fetchMonitoredRepoReleases(
  repos: Array<{ id: string; full_name: string; last_release_tag: string | null }>,
): Promise<{
  discoveries: RawDiscovery[];
  repoUpdates: Array<{ id: string; tag: string; publishedAt: string | null }>;
}> {
  const discoveries: RawDiscovery[] = [];
  const repoUpdates: Array<{ id: string; tag: string; publishedAt: string | null }> = [];

  for (const repo of repos) {
    try {
      const res = await fetch(`https://api.github.com/repos/${repo.full_name}/releases/latest`, {
        headers: githubHeaders(),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) continue;

      const release = (await res.json()) as {
        id: number;
        tag_name: string;
        name: string | null;
        body: string | null;
        html_url: string;
        published_at: string | null;
      };

      if (release.tag_name && release.tag_name !== repo.last_release_tag) {
        repoUpdates.push({
          id: repo.id,
          tag: release.tag_name,
          publishedAt: release.published_at,
        });
        discoveries.push({
          sourceKey: 'github-releases',
          externalId: `release:${repo.full_name}:${release.tag_name}`,
          title: `${repo.full_name} released ${release.tag_name}`,
          description: (release.body || release.name || `New release ${release.tag_name}`).slice(0, 1200),
          category: 'framework_release',
          originalUrl: release.html_url,
          publishedAt: release.published_at,
          verifiedFacts: [
            `Repository: ${repo.full_name}`,
            `Release Tag: ${release.tag_name}`,
            ...(release.published_at ? [`Published: ${release.published_at}`] : []),
          ],
        });
      }
    } catch (err) {
      logger.warn({ err, repo: repo.full_name }, 'Failed to fetch repo release');
    }
  }

  return { discoveries, repoUpdates };
}
