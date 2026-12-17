import { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Sparkles, Target, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, Card, ScorePill } from '../components/ui';

export function OverviewPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.getOverview();
      setData(res);
    } catch (e: any) {
      setError(e.message || 'Failed to load overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading) return <div className="text-sm text-slate-400">Loading DevPilot Intelligence Overview...</div>;
  if (error) {
    return (
      <Card title="Backend Connection Issue">
        <p className="text-sm text-rose-400">{error}</p>
        <p className="mt-2 text-xs text-slate-400">
          Ensure PostgreSQL is running, migrations & seed have been executed, and the backend is listening on port 4000.
        </p>
        <Button onClick={load} className="mt-3">Retry</Button>
      </Card>
    );
  }

  const profile = data?.profile?.profile;
  const discoveries = data?.discoveries ?? [];
  const opportunities = data?.opportunities ?? [];
  const skillGaps = data?.skillGaps ?? [];
  const recommendations = data?.recommendations ?? [];
  const dailyMetrics = data?.analytics?.dailyMetrics ?? [];
  const recentRuns = data?.recentRuns ?? [];

  const totalWeeklyMins = dailyMetrics.slice(-7).reduce((s: number, d: any) => s + Number(d.learning_minutes || 0), 0);
  const missingGaps = skillGaps.filter((s: any) => s.user_status !== 'current');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Intelligence Overview</h1>
          <p className="text-sm text-slate-400">
            Target: <span className="text-sky-400">{profile?.career_objective ?? 'Forward Deployed Engineer'}</span> · Capacity:{' '}
            {profile?.weekday_hours ?? 2.5}h weekday / {profile?.weekend_hours ?? 4}h weekend
          </p>
        </div>
        <Button variant="secondary" onClick={load}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-xs text-slate-400">High-Signal Discoveries</div>
          <div className="mt-1 text-2xl font-bold text-white">{discoveries.length}</div>
          <div className="mt-1 text-xs text-sky-400">Scored ≥ 50/100</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-400">Matched Opportunities</div>
          <div className="mt-1 text-2xl font-bold text-white">{opportunities.length}</div>
          <div className="mt-1 text-xs text-emerald-400">FDE & AI Engineering</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-400">Active Skill Gaps</div>
          <div className="mt-1 text-2xl font-bold text-white">{missingGaps.length}</div>
          <div className="mt-1 text-xs text-amber-400">Market-demanded skills</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-400">Verified Learning (7d)</div>
          <div className="mt-1 text-2xl font-bold text-white">{(totalWeeklyMins / 60).toFixed(1)}h</div>
          <div className="mt-1 text-xs text-violet-400">Evidence-based only</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Central Recommendations" subtitle="Cross-module synthesized priorities">
          <div className="space-y-3">
            {recommendations.length === 0 ? (
              <p className="text-sm text-slate-400">No recommendations synthesized yet. Run DevIntel & Opportunity Radar first.</p>
            ) : (
              recommendations.slice(0, 4).map((r: any) => (
                <div key={r.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 font-medium text-slate-100 text-sm">
                      <Sparkles className="h-4 w-4 text-violet-400 shrink-0" />
                      {r.title}
                    </div>
                    <ScorePill score={r.priority_score} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{r.why_this_matters}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone="violet">~{r.estimated_effort_hours}h</Badge>
                    <Badge tone="slate">{r.status}</Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card title="Latest Developer Intelligence" subtitle="Verified ecosystem discoveries">
          <div className="space-y-3">
            {discoveries.length === 0 ? (
              <p className="text-sm text-slate-400">No discoveries stored yet.</p>
            ) : (
              discoveries.slice(0, 4).map((d: any) => (
                <div key={d.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={d.original_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-sky-300 hover:underline"
                    >
                      {d.title} <ExternalLink className="h-3 w-3" />
                    </a>
                    <ScorePill score={d.relevance_score} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400 line-clamp-2">{d.why_it_matters}</p>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card title="Top Career Opportunities" subtitle="Never auto-applies — human authorization required">
          <div className="space-y-3">
            {opportunities.length === 0 ? (
              <p className="text-sm text-slate-400">No opportunities discovered yet.</p>
            ) : (
              opportunities.slice(0, 4).map((o: any) => (
                <div key={o.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <a
                        href={o.original_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-medium text-emerald-300 hover:underline"
                      >
                        {o.title} <ExternalLink className="h-3 w-3" />
                      </a>
                      <div className="text-xs text-slate-400">{o.company_name} · {o.location}</div>
                    </div>
                    <ScorePill score={o.match_score} />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card title="Automation Health" subtitle="Recent autonomous background runs">
          <div className="space-y-2">
            {recentRuns.length === 0 ? (
              <p className="text-sm text-slate-400">No automation runs recorded yet.</p>
            ) : (
              recentRuns.slice(0, 5).map((run: any) => (
                <div key={run.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs">
                  <div>
                    <span className="font-medium text-slate-200">{run.job_name}</span>
                    <span className="ml-2 text-slate-500">({run.trigger_source})</span>
                  </div>
                  <Badge tone={run.status === 'completed' ? 'emerald' : run.status === 'running' ? 'sky' : 'rose'}>
                    {run.status}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
