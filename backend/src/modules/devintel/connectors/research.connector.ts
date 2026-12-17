import { XMLParser } from 'fast-xml-parser';
import { logger } from '../../../lib/logger.js';
import type { RawDiscovery } from '../devintel.schemas.js';

const xmlParser = new XMLParser({ ignoreAttributes: false });

export async function fetchHuggingFacePapers(): Promise<RawDiscovery[]> {
  try {
    const res = await fetch('https://huggingface.co/api/daily_papers', {
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return [];

    const items = (await res.json()) as Array<{
      paper?: {
        id: string;
        title: string;
        summary?: string;
        publishedAt?: string;
        upvotes?: number;
      };
    }>;

    return items.slice(0, 10).flatMap((entry) => {
      const p = entry.paper;
      if (!p?.id || !p.title) return [];
      return [
        {
          sourceKey: 'huggingface-papers',
          externalId: `hf:${p.id}`,
          title: p.title,
          description: (p.summary ?? '').slice(0, 1500),
          category: 'ai_research',
          originalUrl: `https://huggingface.co/papers/${p.id}`,
          publishedAt: p.publishedAt ?? null,
          verifiedFacts: [
            `Paper ID: ${p.id}`,
            `Source: Hugging Face Daily Papers`,
            ...(typeof p.upvotes === 'number' ? [`Upvotes: ${p.upvotes}`] : []),
          ],
        },
      ];
    });
  } catch (err) {
    logger.warn({ err }, 'Hugging Face Daily Papers fetch failed');
    return [];
  }
}

export async function fetchArxivPapers(): Promise<RawDiscovery[]> {
  try {
    const query = encodeURIComponent(
      '(cat:cs.AI OR cat:cs.CL) AND (all:agent OR all:RAG OR all:"language model" OR all:MCP)',
    );
    const url = `https://export.arxiv.org/api/query?search_query=${query}&sortBy=submittedDate&sortOrder=descending&max_results=10`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return [];

    const xml = await res.text();
    const parsed = xmlParser.parse(xml) as {
      feed?: {
        entry?: Array<{
          id: string;
          title: string;
          summary: string;
          published: string;
        }> | {
          id: string;
          title: string;
          summary: string;
          published: string;
        };
      };
    };

    const rawEntries = parsed.feed?.entry;
    if (!rawEntries) return [];
    const entries = Array.isArray(rawEntries) ? rawEntries : [rawEntries];

    return entries.map((e) => {
      const cleanTitle = String(e.title ?? '').replace(/\s+/g, ' ').trim();
      const cleanSummary = String(e.summary ?? '').replace(/\s+/g, ' ').trim().slice(0, 1500);
      const id = String(e.id ?? '');
      return {
        sourceKey: 'arxiv-ai',
        externalId: `arxiv:${id.split('/').pop() ?? id}`,
        title: cleanTitle,
        description: cleanSummary,
        category: 'ai_research',
        originalUrl: id,
        publishedAt: e.published ?? null,
        verifiedFacts: [`arXiv URL: ${id}`, `Published: ${e.published ?? 'unknown'}`],
      };
    });
  } catch (err) {
    logger.warn({ err }, 'arXiv fetch failed');
    return [];
  }
}

const HN_AI_REGEX = /\b(ai|llm|agent|rag|mcp|gemini|openai|anthropic|langchain|llamaindex|vector|postgres|distributed|typescript|node\.js)\b/i;

export async function fetchHackerNewsEngineering(): Promise<RawDiscovery[]> {
  try {
    const topRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
      signal: AbortSignal.timeout(10_000),
    });
    if (!topRes.ok) return [];
    const ids = ((await topRes.json()) as number[]).slice(0, 35);

    const stories = await Promise.all(
      ids.map(async (id) => {
        try {
          const r = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
            signal: AbortSignal.timeout(6_000),
          });
          if (!r.ok) return null;
          return (await r.json()) as {
            id: number;
            title?: string;
            url?: string;
            score?: number;
            time?: number;
            descendants?: number;
          };
        } catch {
          return null;
        }
      }),
    );

    return stories
      .filter((s): s is NonNullable<typeof s> => Boolean(s?.title && s.url && HN_AI_REGEX.test(s.title)))
      .slice(0, 10)
      .map((s) => ({
        sourceKey: 'hackernews-top',
        externalId: `hn:${s.id}`,
        title: s.title!,
        description: `Hacker News engineering discussion (${s.score ?? 0} points, ${s.descendants ?? 0} comments).`,
        category: 'engineering_news',
        originalUrl: s.url!,
        publishedAt: s.time ? new Date(s.time * 1000).toISOString() : null,
        verifiedFacts: [
          `HN Discussion: https://news.ycombinator.com/item?id=${s.id}`,
          `Points: ${s.score ?? 0}`,
          `Comments: ${s.descendants ?? 0}`,
        ],
      }));
  } catch (err) {
    logger.warn({ err }, 'Hacker News fetch failed');
    return [];
  }
}
