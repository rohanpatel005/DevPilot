import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, Card } from '../components/ui';

export function SettingsPage() {
  const [profile, setProfile] = useState<any>(null);
  const [skills, setSkills] = useState<any[]>([]);
  const [goals, setGoals] = useState<any[]>([]);
  const [savedMsg, setSavedMsg] = useState('');
  const [newSkill, setNewSkill] = useState('');

  const load = async () => {
    const res = await api.getProfile();
    setProfile(res.profile);
    setSkills(res.skills ?? []);
    setGoals(res.goals ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.updateProfile({
      career_objective: profile.career_objective,
      weekday_hours: Number(profile.weekday_hours),
      weekend_hours: Number(profile.weekend_hours),
      github_username: profile.github_username || null,
      notification_email: profile.notification_email || null,
      notification_whatsapp: profile.notification_whatsapp || null,
    });
    setSavedMsg('Profile saved');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  if (!profile) return <div className="text-sm text-slate-400">Loading profile...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">User Profile & System Settings</h1>
        <p className="text-sm text-slate-400">Personalizes every discovery, opportunity score, and recommendation</p>
      </div>

      <Card title="Career & Delivery Configuration">
        <form onSubmit={saveProfile} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="block text-xs text-slate-400 mb-1">Career Objective</label>
            <input
              value={profile.career_objective}
              onChange={(e) => setProfile({ ...profile, career_objective: e.target.value })}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Weekday Learning Hours</label>
            <input
              type="number"
              step="0.5"
              value={profile.weekday_hours}
              onChange={(e) => setProfile({ ...profile, weekday_hours: e.target.value })}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Weekend Learning Hours</label>
            <input
              type="number"
              step="0.5"
              value={profile.weekend_hours}
              onChange={(e) => setProfile({ ...profile, weekend_hours: e.target.value })}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">GitHub Username</label>
            <input
              value={profile.github_username ?? ''}
              onChange={(e) => setProfile({ ...profile, github_username: e.target.value })}
              placeholder="e.g. octocat"
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Report Recipient Email</label>
            <input
              value={profile.notification_email ?? ''}
              onChange={(e) => setProfile({ ...profile, notification_email: e.target.value })}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Report WhatsApp Number (E.164)</label>
            <input
              value={profile.notification_whatsapp ?? ''}
              onChange={(e) => setProfile({ ...profile, notification_whatsapp: e.target.value })}
              placeholder="+919876543210"
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100"
            />
          </div>
          <div className="md:col-span-2 flex items-center gap-3">
            <Button type="submit"><Save className="h-3.5 w-3.5" /> Save Profile</Button>
            {savedMsg && <span className="text-xs text-emerald-400">{savedMsg}</span>}
          </div>
        </form>
      </Card>

      <Card title="Technical Skills">
        <div className="mb-3 flex gap-2">
          <input
            value={newSkill}
            onChange={(e) => setNewSkill(e.target.value)}
            placeholder="Add skill (e.g. LangGraph, Kubernetes)..."
            className="flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-sm text-slate-100"
          />
          <Button
            onClick={async () => {
              if (!newSkill.trim()) return;
              await api.addSkill({ name: newSkill.trim(), status: 'current' });
              setNewSkill('');
              await load();
            }}
          >
            Add Skill
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {skills.map((s) => (
            <Badge key={s.id} tone={s.status === 'current' ? 'emerald' : 'sky'}>
              {s.name} ({s.status})
            </Badge>
          ))}
        </div>
      </Card>

      <Card title="Learning Objectives">
        <div className="flex flex-wrap gap-2">
          {goals.map((g) => (
            <Badge key={g.id} tone="violet">{g.title}</Badge>
          ))}
        </div>
      </Card>
    </div>
  );
}
