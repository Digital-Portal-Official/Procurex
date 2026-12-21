import { useEffect, useState } from 'react';
import { Activity as ActivityIcon, RefreshCw } from 'lucide-react';
import api from '../api';
import { useToast } from '../context/ToastContext';
import { PageHeader, EmptyState, LoadingState } from '../components/UI';
import { fmtDateTime } from '../utils';

export default function Activity() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/audit-logs/activity');
      setLogs(data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load activity');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Activity Feed"
        subtitle="Real-time chronological feed of recent procurement actions."
        actions={
          <button type="button" className="btn-secondary" onClick={load}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />

      {loading ? (
        <LoadingState label="Loading recent activity..." />
      ) : logs.length === 0 ? (
        <div className="card">
          <EmptyState icon={ActivityIcon} title="No activity yet" description="Actions taken across requisitions, orders, and receipts appear here." />
        </div>
      ) : (
        <div className="card divide-y divide-slate-100">
          {logs.map((log) => (
            <div key={log._id} className="flex items-start gap-4 px-5 py-4">
              <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">
                {(log.actorName || 'S').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-800">{log.summary || log.action}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{log.actorName}</span>
                  <span>·</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">{log.action}</span>
                  {log.entityLabel && (
                    <>
                      <span>·</span>
                      <span className="font-medium text-blue-700">{log.entityLabel}</span>
                    </>
                  )}
                </div>
              </div>
              <span className="shrink-0 text-xs text-slate-400">{fmtDateTime(log.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
