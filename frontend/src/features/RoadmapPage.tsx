import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Plus, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, Card, ScorePill } from '../components/ui';

export function RoadmapPage() {
  const [recs, setRecs] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [taskType, setTaskType] = useState('implementation');
  const [mins, setMins] = useState(60);

  const load = async () => {
    const [r, t] = await Promise.all([api.getRecommendations(), api.getTasks()]);
    setRecs(r.recommendations ?? []);
    setTasks(t.tasks ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await api.createTask({ title: newTitle.trim(), task_type: taskType, estimated_minutes: mins });
    setNewTitle('');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Learning Roadmap & Actionable Backlog</h1>
          <p className="text-sm text-slate-400">Cross-module synthesized recommendations & evidence-tracked learning tasks</p>
        </div>
        <Button onClick={async () => { await api.runSynthesis(); await load(); }}>
          <Sparkles className="h-3.5 w-3.5" /> Synthesize Priorities
        </Button>
      </div>

      <Card title="Prioritized Central Recommendations">
        <div className="space-y-3">
          {recs.length === 0 ? (
            <p className="text-sm text-slate-400">No recommendations yet. Click "Synthesize Priorities".</p>
          ) : (
            recs.map((r) => (
              <div key={r.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="font-semibold text-slate-100">{r.title}</div>
                  <div className="flex items-center gap-2">
                    <Badge tone="violet">~{r.estimated_effort_hours}h</Badge>
                    <ScorePill score={r.priority_score} />
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-slate-300">{r.why_this_matters}</p>
                <p className="mt-1 text-xs text-sky-300">Build: {r.what_to_implement}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {(r.evidence_sources ?? []).map((ev: string, i: number) => (
                      <Badge key={i} tone="slate">{ev}</Badge>
                    ))}
                  </div>
                  <select
                    value={r.status}
                    onChange={async (e) => { await api.updateRecommendationStatus(r.id, e.target.value); await load(); }}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
                  >
                    <option value="pending">Pending</option>
                    <option value="accepted">Accepted</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="dismissed">Dismissed</option>
                  </select>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card title="Learning Tasks" subtitle="Completing a task logs verified progress evidence">
        <form onSubmit={addTask} className="mb-4 flex flex-wrap gap-2">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Add learning or implementation task..."
            className="flex-1 min-w-[220px] rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          />
          <select
            value={taskType}
            onChange={(e) => setTaskType(e.target.value)}
            className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          >
            <option value="implementation">Implementation</option>
            <option value="project">Project</option>
            <option value="study">Study</option>
            <option value="gate_study">GATE Study</option>
            <option value="interview_prep">Interview Prep</option>
            <option value="communication">Communication</option>
          </select>
          <input
            type="number"
            value={mins}
            onChange={(e) => setMins(Number(e.target.value))}
            min={10}
            max={600}
            className="w-24 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
          />
          <Button type="submit"><Plus className="h-3.5 w-3.5" /> Add Task</Button>
        </form>

        <div className="space-y-2">
          {tasks.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                  <span>{t.title}</span>
                  <Badge tone="slate">{t.task_type}</Badge>
                  {t.postpone_count > 0 && <Badge tone="amber">Postponed {t.postpone_count}x</Badge>}
                </div>
                <div className="text-xs text-slate-400">Est: {t.estimated_minutes} min · Status: {t.status}</div>
              </div>
              {t.status !== 'completed' && (
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    onClick={async () => { await api.completeTask(t.id, { actual_minutes: t.estimated_minutes }); await load(); }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Complete
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={async () => { await api.postponeTask(t.id); await load(); }}
                  >
                    <Clock className="h-3.5 w-3.5" /> Postpone
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
