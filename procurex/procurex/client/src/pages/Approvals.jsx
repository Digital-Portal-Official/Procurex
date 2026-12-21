import { useEffect, useState } from 'react';
import api from '../api';
import { fmt, fmtDate } from '../utils';

export default function Approvals() {
  const [queue, setQueue] = useState([]);
  const [comments, setComments] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.get('/requisitions/queue').then((r) => setQueue(r.data));
  useEffect(() => {
    load();
  }, []);

  const decide = async (id, decision) => {
    setBusyId(id);
    setError('');
    try {
      await api.post(`/requisitions/${id}/decision`, { decision, comment: comments[id] || '' });
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Approvals</h1>
        <p className="text-sm text-slate-500">Requisitions waiting for your decision</p>
      </div>

      {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}

      {queue.length === 0 && <div className="card p-10 text-center text-slate-400">Nothing waiting for you</div>}

      {queue.map((r) => (
        <div key={r._id} className="card space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold">{r.title}</h2>
              <p className="text-sm text-slate-500">
                By {r.requester?.name} · {fmtDate(r.createdAt)} · Level {r.currentLevel} of {r.approvals.length}
              </p>
            </div>
            <div className="text-right">
              <div className="text-sm text-slate-500">Total</div>
              <div className="text-2xl font-bold">{fmt(r.total)}</div>
            </div>
          </div>

          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">Item</th>
                <th className="py-2">Qty</th>
                <th className="py-2">Unit</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((i, idx) => (
                <tr key={idx} className="border-t border-slate-100">
                  <td className="py-2">{i.item}</td>
                  <td className="py-2">{i.qty}</td>
                  <td className="py-2">{fmt(i.unitPrice)}</td>
                  <td className="py-2 text-right">{fmt(i.qty * i.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex flex-col gap-3 md:flex-row">
            <input
              className="input"
              placeholder="Comment (optional)"
              value={comments[r._id] || ''}
              onChange={(e) => setComments({ ...comments, [r._id]: e.target.value })}
            />
            <button disabled={busyId === r._id} onClick={() => decide(r._id, 'approve')} className="btn-primary whitespace-nowrap">
              Approve
            </button>
            <button
              disabled={busyId === r._id}
              onClick={() => decide(r._id, 'reject')}
              className="whitespace-nowrap rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
