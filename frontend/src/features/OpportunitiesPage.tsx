import { useEffect, useState } from 'react';
import { ExternalLink, Play, Search } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, Card, ScorePill } from '../components/ui';

export function OpportunitiesPage() {
  const [opps, setOpps] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [minScore, setMinScore] = useState(0);
  const [running, setRunning] = useState(false);

  const load = async () => {
    const res = await api.getOpportunities(`?minScore=${minScore}&search=${encodeURIComponent(search)}&limit=50`);
    setOpps(res.opportunities ?? []);
  };

  useEffect(() => {
    void load();
  }, [minScore]);

  const handleRun = async () => {
    setRunning(true);
    try {
      await api.runOpportunities();
      await load();
    } finally {
      setRunning(false);
    }
  };

  const changeStatus = async (id: string, status: string) => {
    await api.updateOpportunityStatus(id, status);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Career Opportunity Radar</h1>
          <p className="text-sm text-slate-400">FDE, AI Engineer & Backend opportunities · Applications always require your explicit action</p>
        </div>
        <Button onClick={handleRun} disabled={running}>
          <Play className="h-3.5 w-3.5" /> {running ? 'Scanning...' : 'Scan Opportunities'}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void load()}
            placeholder="Search role, company, or stack..."
            className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
          />
        </div>
        <select
          value={minScore}
          onChange={(e) => setMinScore(Number(e.target.value))}
          className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-100"
        >
          <option value={0}>All Match Scores</option>
          <option value={65}>Pursue (65+)</option>
          <option value={80}>Strong Pursue (80+)</option>
        </select>
        <Button variant="secondary" onClick={() => void load()}>Filter</Button>
      </div>

      <div className="space-y-4">
        {opps.length === 0 ? (
          <Card><p className="text-sm text-slate-400">No opportunities stored yet. Click "Scan Opportunities" to fetch from permitted job APIs.</p></Card>
        ) : (
          opps.map((o) => (
            <Card key={o.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <a
                    href={o.original_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-base font-semibold text-emerald-300 hover:underline"
                  >
                    {o.title} <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <div className="mt-1 text-xs text-slate-400">
                    <span className="font-medium text-slate-200">{o.company_name}</span> · {o.location} · {o.experience_required || 'Not specified'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={o.recommendation === 'strong_pursue' ? 'emerald' : o.recommendation === 'pursue' ? 'sky' : 'amber'}>
                    {o.recommendation}
                  </Badge>
                  <ScorePill score={o.match_score} />
                </div>
              </div>

              <p className="mt-2 text-xs text-slate-300">{o.rationale}</p>

              {Array.isArray(o.skill_gaps) && o.skill_gaps.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-slate-400">Skill gaps:</span>
                  {o.skill_gaps.map((g: string) => (
                    <Badge key={g} tone="amber">{g}</Badge>
                  ))}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <span className="text-xs text-slate-500">Source: {o.source_name}</span>
                <select
                  value={o.status}
                  onChange={(e) => void changeStatus(o.id, e.target.value)}
                  className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200"
                >
                  <option value="discovered">Discovered</option>
                  <option value="saved">Saved</option>
                  <option value="preparing">Preparing</option>
                  <option value="applied_by_user">Applied (by me)</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
