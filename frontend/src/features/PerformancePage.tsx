import { useEffect, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { Badge, Card } from '../components/ui';

export function PerformancePage() {
  const [analytics, setAnalytics] = useState<any>(null);

  useEffect(() => {
    void api.getAnalytics().then(setAnalytics);
  }, []);

  const daily = (analytics?.dailyMetrics ?? []).map((d: any) => ({
    date: String(d.metric_date).slice(0, 10),
    implementation: Number(d.implementation_minutes || 0),
    consumption: Number(d.consumption_minutes || 0),
    consistency: Number(d.consistency_score || 0),
  }));

  const activities = analytics?.recentActivities ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Performance Analytics</h1>
        <p className="text-sm text-slate-400">Implementation vs Consumption ratio · Measured strictly from verified completion evidence</p>
      </div>

      <Card title="14-Day Engineering & Learning Velocity (Minutes)">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={daily}>
              <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f1f5f9' }} />
              <Area type="monotone" dataKey="implementation" stroke="#10b981" fill="#10b98133" name="Implementation (min)" />
              <Area type="monotone" dataKey="consumption" stroke="#38bdf8" fill="#38bdf833" name="Consumption/Study (min)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Recent Verified Activity Evidence">
        <div className="space-y-2">
          {activities.length === 0 ? (
            <p className="text-sm text-slate-400">No verified activity logs yet. Complete tasks or connect GitHub username in Settings.</p>
          ) : (
            activities.slice(0, 15).map((a: any) => (
              <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs">
                <div>
                  <span className="font-medium text-slate-200">{a.title}</span>
                  <span className="ml-2 text-slate-500">({a.source_name})</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="sky">{a.activity_type}</Badge>
                  <span className="text-slate-400">{a.duration_minutes}m</span>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
