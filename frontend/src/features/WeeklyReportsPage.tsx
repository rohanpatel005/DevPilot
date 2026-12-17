import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, Card } from '../components/ui';

export function WeeklyReportsPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [running, setRunning] = useState(false);

  const load = async () => {
    const res = await api.getAnalytics();
    setReports(res.weeklyReports ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRun = async () => {
    setRunning(true);
    try {
      await api.runWeeklyAnalysis();
      await load();
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Weekly Performance Reports</h1>
          <p className="text-sm text-slate-400">Generated automatically every Sunday in Asia/Kolkata</p>
        </div>
        <Button onClick={handleRun} disabled={running}>
          <Play className="h-3.5 w-3.5" /> {running ? 'Analyzing...' : 'Generate Weekly Report'}
        </Button>
      </div>

      {reports.length === 0 ? (
        <Card><p className="text-sm text-slate-400">No weekly reports generated yet.</p></Card>
      ) : (
        reports.map((r) => (
          <Card
            key={r.id}
            title={`Week Starting ${String(r.week_start_date).slice(0, 10)}`}
            subtitle={r.comparison_summary}
            action={<Badge tone="violet">{r.total_learning_hours ?? 0}h · {r.implementation_ratio ?? 0}% build</Badge>}
          >
            <p className="mb-4 text-xs text-amber-300">{r.consumption_vs_implementation_note}</p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-emerald-400 mb-1.5">Top Achievements</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-300">
                  {(r.achievements ?? []).map((x: string, i: number) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-rose-400 mb-1.5">Weaknesses</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-300">
                  {(r.weaknesses ?? []).map((x: string, i: number) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-sky-400 mb-1.5">Next Week Priorities</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-300">
                  {(r.next_week_priorities ?? []).map((x: string, i: number) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-amber-400 mb-1.5">Skills Requiring Attention</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-300">
                  {(r.skills_requiring_attention ?? []).map((x: string, i: number) => <li key={i}>{x}</li>)}
                </ul>
              </div>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
