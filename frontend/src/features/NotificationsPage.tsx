import { useEffect, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { api } from '../lib/api';
import { Badge, Button, Card } from '../components/ui';

export function NotificationsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res = await api.getNotifications();
    setLogs(res.notifications ?? []);
  };

  useEffect(() => {
    void load();
  }, []);

  const trigger = async (fn: () => Promise<any>) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Notification History</h1>
          <p className="text-sm text-slate-400">9:00 AM & 9:00 PM IST Email + WhatsApp deliveries and event alerts</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => void trigger(api.triggerMorning)}>
            <Send className="h-3.5 w-3.5" /> Test 9AM Report
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void trigger(api.triggerEvening)}>
            <Send className="h-3.5 w-3.5" /> Test 9PM Report
          </Button>
          <Button disabled={busy} onClick={() => void trigger(api.retryNotifications)}>
            <RefreshCw className="h-3.5 w-3.5" /> Retry Failed
          </Button>
        </div>
      </div>

      <Card>
        <div className="space-y-2">
          {logs.length === 0 ? (
            <p className="text-sm text-slate-400">No notifications logged yet.</p>
          ) : (
            logs.map((n) => (
              <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-xs">
                <div>
                  <div className="font-medium text-slate-100">
                    {n.subject || n.notification_type} · <span className="text-sky-400">{n.channel}</span>
                  </div>
                  <div className="text-slate-400">
                    Recipient: {n.recipient} · Attempts: {n.attempt_count}
                    {n.error_message && <span className="ml-2 text-amber-400">({n.error_message})</span>}
                  </div>
                </div>
                <Badge tone={n.status === 'sent' ? 'emerald' : n.status === 'failed' ? 'rose' : 'amber'}>
                  {n.status}
                </Badge>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
