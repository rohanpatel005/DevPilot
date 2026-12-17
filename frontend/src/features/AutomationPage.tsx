import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, Card } from '../components/ui';

export function AutomationPage() {
  const [status, setStatus] = useState<any>(null);

  const load = async () => {
    const res = await api.getSystemStatus();
    setStatus(res);
  };

  useEffect(() => {
    void load();
  }, []);

  const integrations = status?.integrations ?? {};

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Automation & Integration Health</h1>
          <p className="text-sm text-slate-400">Autonomous scheduler runs, AI quota, and external integration status</p>
        </div>
        <Button variant="secondary" onClick={load}><RefreshCw className="h-3.5 w-3.5" /> Refresh</Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card title="Database">
          <Badge tone={status?.db?.ok ? 'emerald' : 'rose'}>{status?.db?.ok ? 'Connected' : 'Down'}</Badge>
          <p className="mt-2 text-xs text-slate-400">Latency: {status?.db?.latencyMs ?? '-'} ms</p>
        </Card>
        <Card title="AI Providers & Budget">
          <div className="flex flex-wrap gap-2">
            <Badge tone={status?.ai?.geminiConfigured ? 'emerald' : 'amber'}>
              Gemini: {status?.ai?.geminiConfigured ? 'Configured' : 'Missing Key'}
            </Badge>
            <Badge tone={status?.ai?.openaiConfigured ? 'emerald' : 'slate'}>
              OpenAI: {status?.ai?.openaiConfigured ? 'Configured' : 'Optional'}
            </Badge>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Tokens today: {status?.ai?.tokensUsedToday ?? 0} / {status?.ai?.dailyBudget ?? 0}
          </p>
        </Card>
        <Card title="Channel Integrations">
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(integrations).map(([k, v]) => (
              <Badge key={k} tone={v ? 'emerald' : 'amber'}>
                {k}: {v ? 'Ready' : 'Not Configured'}
              </Badge>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Recent Automation Runs (Idempotent Ledger)">
        <div className="space-y-2">
          {(status?.recentRuns ?? []).map((r: any) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs">
              <div>
                <span className="font-semibold text-slate-100">{r.job_name}</span>
                <span className="ml-2 text-slate-400">key: {r.idempotency_key}</span>
                <span className="ml-2 text-slate-500">via {r.trigger_source}</span>
              </div>
              <Badge tone={r.status === 'completed' ? 'emerald' : r.status === 'running' ? 'sky' : 'rose'}>
                {r.status}
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
