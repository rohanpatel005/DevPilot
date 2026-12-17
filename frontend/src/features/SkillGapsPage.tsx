import { useEffect, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { Badge, Card } from '../components/ui';

export function SkillGapsPage() {
  const [skills, setSkills] = useState<any[]>([]);

  useEffect(() => {
    void api.getSkillGaps().then((r) => setSkills(r.skillGaps ?? []));
  }, []);

  const chartData = skills.slice(0, 12).map((s) => ({
    name: s.name,
    mentions: s.opportunity_mentions,
    required: s.required_mentions,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Skill Gap & Market Demand Analysis</h1>
        <p className="text-sm text-slate-400">Continuously aggregated from discovered FDE & AI engineering job descriptions</p>
      </div>

      <Card title="Top Demanded Skills in Discovered Jobs" subtitle="Total mentions vs required mentions">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} angle={-20} textAnchor="end" interval={0} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#f1f5f9' }} />
              <Bar dataKey="mentions" fill="#38bdf8" radius={[4, 4, 0, 0]} name="Total Mentions" />
              <Bar dataKey="required" fill="#a78bfa" radius={[4, 4, 0, 0]} name="Required Mentions" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Skill Gap Matrix">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs text-slate-400">
              <tr>
                <th className="py-2 pr-4">Skill</th>
                <th className="py-2 pr-4">Your Status</th>
                <th className="py-2 pr-4">Job Mentions</th>
                <th className="py-2">Required</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {skills.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-4 font-medium text-slate-200">{s.name}</td>
                  <td className="py-2.5 pr-4">
                    <Badge tone={s.user_status === 'current' ? 'emerald' : s.user_status === 'learning' ? 'sky' : 'rose'}>
                      {s.user_status}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-4 text-slate-300">{s.opportunity_mentions}</td>
                  <td className="py-2.5 text-slate-300">{s.required_mentions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
