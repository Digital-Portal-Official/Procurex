import { useEffect, useState } from 'react';
import api from '../api';
import StatusBadge from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { fmt, fmtDate } from '../utils';

const emptyLine = () => ({ item: '', qty: 1, unitPrice: 0 });
const emptyForm = () => ({ title: '', department: '', items: [emptyLine()] });

export default function Requisitions() {
  const { user } = useAuth();
  const [list, setList] = useState([]);
  const [form, setForm] = useState(emptyForm());
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');

  const load = () => api.get('/requisitions').then((r) => setList(r.data));
  useEffect(() => {
    load();
  }, []);

  const total = form.items.reduce((s, i) => s + Number(i.qty) * Number(i.unitPrice), 0);

  const setLine = (idx, key, value) =>
    setForm((f) => ({
      ...f,
      items: f.items.map((l, i) => (i === idx ? { ...l, [key]: value } : l)),
    }));

  const removeLine = (idx) =>
    setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/requisitions', form);
      setForm(emptyForm());
      setShowForm(false);
      load();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create requisition');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Purchase Requisitions</h1>
          <p className="text-sm text-slate-500">Requests raised by departments for goods and services</p>
        </div>
        {user.role === 'requester' && (
          <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
            {showForm ? 'Close' : 'New requisition'}
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={submit} className="card space-y-5 p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium">Title</label>
              <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Department</label>
              <input className="input" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
            </div>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-12 gap-2 text-xs font-medium uppercase text-slate-500">
              <div className="col-span-5">Item</div>
              <div className="col-span-2">Qty</div>
              <div className="col-span-3">Unit price (PKR)</div>
              <div className="col-span-2 text-right">Line total</div>
            </div>
            {form.items.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 items-center gap-2">
                <input className="input col-span-5" value={line.item} onChange={(e) => setLine(idx, 'item', e.target.value)} required />
                <input className="input col-span-2" type="number" min="1" value={line.qty} onChange={(e) => setLine(idx, 'qty', e.target.value)} required />
                <input className="input col-span-3" type="number" min="0" value={line.unitPrice} onChange={(e) => setLine(idx, 'unitPrice', e.target.value)} required />
                <div className="col-span-1 text-right text-sm">{fmt(line.qty * line.unitPrice)}</div>
                <button type="button" onClick={() => removeLine(idx)} className="btn-ghost col-span-1 text-rose-600" disabled={form.items.length === 1}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="btn-ghost" onClick={() => setForm((f) => ({ ...f, items: [...f.items, emptyLine()] }))}>
              + Add item
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            <div className="text-sm text-slate-500">
              Approval levels: {total <= 50000 ? '1' : total <= 500000 ? '2' : '3'}
            </div>
            <div className="text-lg font-semibold">Total: {fmt(total)}</div>
          </div>

          {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
          <button type="submit" className="btn-primary">Submit requisition</button>
        </form>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-6 py-3">Title</th>
              <th className="px-6 py-3">Requester</th>
              <th className="px-6 py-3">Date</th>
              <th className="px-6 py-3">Total</th>
              <th className="px-6 py-3">Approval progress</th>
              <th className="px-6 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-slate-400">No requisitions yet</td>
              </tr>
            )}
            {list.map((r) => (
              <tr key={r._id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-6 py-4 font-medium">{r.title}</td>
                <td className="px-6 py-4">{r.requester?.name}</td>
                <td className="px-6 py-4">{fmtDate(r.createdAt)}</td>
                <td className="px-6 py-4">{fmt(r.total)}</td>
                <td className="px-6 py-4">
                  <div className="flex gap-1">
                    {r.approvals.map((a) => (
                      <span
                        key={a.level}
                        title={`Level ${a.level} (${a.role})`}
                        className={`h-2 w-8 rounded-full ${
                          a.status === 'approved' ? 'bg-emerald-500' : a.status === 'rejected' ? 'bg-rose-500' : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                </td>
                <td className="px-6 py-4"><StatusBadge status={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
