import { useEffect, useState } from 'react';
import { ExternalLink, Play, Search } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, Card, ScorePill } from '../components/ui';

export function DevIntelPage() {
  const [items, setItems] = useState<any[]>([]);
  const [repos, setRepos] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [minScore, setMinScore] = useState(50);
  const [running, setRunning] = useState(false);

  const load = async () => {
    const qs = `?minScore=${minScore}&search=${encodeURIComponent(search)}&limit=50`;
    const [discRes, repoRes] = await Promise.all([api.getDiscoveries(qs), api.getRepositories()]);
    setItems(discRes.items ?? []);
    setRepos(repoRes.repositories ?? []);
  };

  useEffect(() => {
    void load();
  }, [minScore]);

  const handleRun = async () => {
    setRunning(true);
    try {
      await api.runDevIntel();
      await load();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Developer Intelligence</h1>
          <p className="text-sm text-slate-400">GitHub Trending, Repo Releases, Hugging Face Papers, arXiv & Hacker News</p>
        </div>
        <Button onClick={handleRun} disabled={running}>
          <Play className="h-3.5 w-3.5" /> {running ? 'Scanning...' : 'Run Discovery Now'}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void load()}
            placeholder="Search discoveries (LangGraph, MCP, RAG...)"
            className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
          />
        </div>
        <select
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-100"
        >
          <option value={0}>All Scores (0+)</option>
          <option value={50}>Worth Monitoring (50+)</option>
          <option value={70}>High Value (70+)</option>
          <option value={85}>Critical Only (85+)</option>
        </select>
        <Button variant="secondary" onClick={() => void load()}>Filter</Button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {items.length === 0 ? (
          <Card><p className="text-sm text-slate-400">No discoveries match your filter. Click "Run Discovery Now" to fetch live ecosystem intelligence.</p></Card>
        ) : (
          items.map((item) => (
            <Card key={item.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <a
                    href={item.original_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-base font-semibold text-sky-300 hover:underline"
                  >
                    {item.title} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-400">
                    <Badge tone="slate">{item.category}</Badge>
                    <span>Source: {item.source_name}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={item.score_tier === 'critical' ? 'emerald' : item.score_tier === 'high_value' ? 'sky' : 'amber'}>
                    {item.score_tier}
                  </Badge>
                  <ScorePill score={item.relevance_score} />
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-300">{item.description}</p>
              <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs md:grid-cols-2">
                <div><span className="font-semibold text-slate-200">Why it matters:</span> {item.why_it_matters}</div>
                <div><span className="font-semibold text-slate-200">Career relevance:</span> {item.career_relevance}</div>
                <div><span className="font-semibold text-slate-200">Suggested build:</span> {item.suggested_implementation}</div>
                <div><span className="font-semibold text-slate-200">Action:</span> {item.recommended_action}</div>
              </div>
            </Card>
          ))
        )}
      </div>

      <Card title="Monitored GitHub Repositories" subtitle="Tracked for new releases">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {repos.map((r) => (
            <a
              key={r.id}
              href={r.html_url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs hover:border-sky-500/40"
            >
              <span className="font-medium text-slate-200">{r.full_name}</span>
              <Badge tone="slate">{r.last_release_tag || 'pending'}</Badge>
            </a>
          ))}
        </div>
      </Card>
    </div>
  );
}
