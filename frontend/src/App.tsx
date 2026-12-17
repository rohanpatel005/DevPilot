import { useState } from 'react';
import {
  Activity,
  Bell,
  Briefcase,
  Compass,
  Cpu,
  FileText,
  LayoutDashboard,
  Map,
  Radar,
  Settings,
} from 'lucide-react';
import { AutomationPage } from './features/AutomationPage';
import { DevIntelPage } from './features/DevIntelPage';
import { NotificationsPage } from './features/NotificationsPage';
import { OpportunitiesPage } from './features/OpportunitiesPage';
import { OverviewPage } from './features/OverviewPage';
import { PerformancePage } from './features/PerformancePage';
import { RoadmapPage } from './features/RoadmapPage';
import { SettingsPage } from './features/SettingsPage';
import { SkillGapsPage } from './features/SkillGapsPage';
import { WeeklyReportsPage } from './features/WeeklyReportsPage';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'devintel', label: 'Developer Intelligence', icon: Compass },
  { id: 'opportunities', label: 'Opportunity Radar', icon: Briefcase },
  { id: 'skillgaps', label: 'Skill Gap Analysis', icon: Radar },
  { id: 'roadmap', label: 'Learning Roadmap', icon: Map },
  { id: 'performance', label: 'Performance Analytics', icon: Activity },
  { id: 'weekly', label: 'Weekly Reports', icon: FileText },
  { id: 'notifications', label: 'Notification History', icon: Bell },
  { id: 'automation', label: 'Automation Health', icon: Cpu },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

type PageId = (typeof NAV_ITEMS)[number]['id'];

export function App() {
  const [page, setPage] = useState<PageId>('overview');

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <aside className="w-64 shrink-0 border-r border-slate-800/80 bg-slate-950 px-3 py-5 hidden md:flex flex-col justify-between">
        <div>
          <div className="px-3 mb-6">
            <div className="flex items-center gap-2">
              <div className="h-2.5 w-2.5 rounded-full bg-sky-400 shadow-[0_0_10px_#38bdf8]" />
              <span className="text-base font-bold tracking-tight text-white">DevPilot AI</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">Autonomous FDE Intelligence</p>
          </div>
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setPage(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                    active
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
        <div className="px-3 pt-4 border-t border-slate-800/80 text-[11px] text-slate-500">
          Schedules: 09:00 & 21:00 IST
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="flex items-center gap-2 overflow-x-auto border-b border-slate-800/80 bg-slate-950 px-4 py-2.5 md:hidden">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              onClick={() => setPage(item.id)}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${
                page === item.id ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </header>

        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
          {page === 'overview' && <OverviewPage />}
          {page === 'devintel' && <DevIntelPage />}
          {page === 'opportunities' && <OpportunitiesPage />}
          {page === 'skillgaps' && <SkillGapsPage />}
          {page === 'roadmap' && <RoadmapPage />}
          {page === 'performance' && <PerformancePage />}
          {page === 'weekly' && <WeeklyReportsPage />}
          {page === 'notifications' && <NotificationsPage />}
          {page === 'automation' && <AutomationPage />}
          {page === 'settings' && <SettingsPage />}
        </main>
      </div>
    </div>
  );
}
export default App;
